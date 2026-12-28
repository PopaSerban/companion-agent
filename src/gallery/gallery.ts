import type { SupabaseClient } from '@supabase/supabase-js';
import { HttpError } from '../http/errors.ts';
import type { FileStorage, StoredFile, UploadedFile } from './fileStorage.ts';
import { isInside, pathInside, rootFolder, toFolderName } from './paths.ts';

export type FolderTree = { [name: string]: FolderTree };

/** One user's images and folders. Every path and file is checked to be that user's own. */
export class Gallery {
  private readonly storage: FileStorage;
  private readonly supabase: SupabaseClient;
  private readonly userId: string;

  constructor(storage: FileStorage, supabase: SupabaseClient, userId: string) {
    this.storage = storage;
    this.supabase = supabase;
    this.userId = userId;
  }

  get root(): string {
    return rootFolder(this.userId);
  }

  listFiles(folder: string): Promise<StoredFile[]> {
    return this.storage.listFiles(pathInside(this.userId, folder));
  }

  async listFilesByFolder(): Promise<Record<string, StoredFile[]>> {
    const files = await this.storage.listAllFiles(`/${this.root}`);
    const byFolder: Record<string, StoredFile[]> = {};
    for (const file of files) {
      const folder = file.filePath.slice(0, file.filePath.lastIndexOf('/'));
      (byFolder[folder] ??= []).push(file);
    }
    return byFolder;
  }

  /** Read from the storage each time, because a saved copy misses folders that image generation adds. */
  async folderTree(): Promise<FolderTree> {
    const tree = emptyFolder();
    for (const path of await this.storage.listAllFolders(`/${this.root}`)) {
      let level = tree;
      for (const name of path.split('/').slice(2)) level = level[name] ??= emptyFolder();
    }
    return tree;
  }

  async subfolders(folder: string): Promise<string[]> {
    const parent = pathInside(this.userId, folder);
    const paths = await this.storage.listAllFolders(parent);
    return paths.map((path) => path.slice(parent.length + 1)).filter((name) => name && !name.includes('/'));
  }

  async createFolder(parent: string, name: string): Promise<string> {
    const target = `${pathInside(this.userId, parent)}/${toFolderName(name)}`;
    const existing = new Set(await this.storage.listAllFolders(`/${this.root}`));

    let current = `/${this.root}`;
    for (const step of target.split('/').slice(2)) {
      const next = `${current}/${step}`;
      if (!existing.has(next)) await this.storage.createFolder(current, step);
      current = next;
    }
    return target;
  }

  async deleteFolder(folder: string): Promise<void> {
    const path = pathInside(this.userId, folder);
    if (path === `/${this.root}`) throw new HttpError(400, 'invalid_path', 'Choose a folder to delete.');
    await this.storage.deleteFolder(path);
  }

  /** Saves exactly these bytes, so a print picture keeps its quality and its 300 DPI. */
  saveFile(folder: string, name: string, format: string, data: Buffer): Promise<UploadedFile> {
    const extension = format === 'jpeg' ? 'jpg' : format;
    const fileName = `${toFolderName(name.replace(/\.(png|jpe?g|webp)$/i, ''))}.${extension}`;
    return this.storage.upload(pathInside(this.userId, folder), fileName, data, ['edited']);
  }

  async moveFile(fileId: string, folder: string): Promise<void> {
    const file = await this.ownFile(fileId);
    await this.storage.moveFile(file.filePath, pathInside(this.userId, folder));
  }

  async deleteFile(folder: string, name: string): Promise<StoredFile> {
    const file = (await this.listFiles(folder)).find((candidate) => candidate.name === name);
    if (!file) throw fileNotFound();
    await this.storage.deleteFile(file.fileId);
    return file;
  }

  async addTags(fileId: string, tags: string[]): Promise<StoredFile> {
    const file = await this.ownFile(fileId);
    const updated = await this.storage.setTags(fileId, [...new Set([...file.tags, ...tags])]);

    const known = await this.tags();
    const all = [...new Set([...known, ...tags])];
    if (all.length > known.length) {
      const { error } = await this.supabase.from('users').update({ tags: all }).eq('id', this.userId);
      if (error) throw error;
    }
    return updated;
  }

  async removeTags(fileId: string, tags: string[]): Promise<StoredFile> {
    const file = await this.ownFile(fileId);
    return this.storage.setTags(fileId, file.tags.filter((tag) => !tags.includes(tag)));
  }

  /** The tags this user can pick from. */
  async tags(): Promise<string[]> {
    const { data, error } = await this.supabase.from('users').select('tags').eq('id', this.userId).maybeSingle();
    if (error) throw error;
    return data?.tags ?? [];
  }

  /** A file ID says nothing about its owner. Someone else's file gives the same answer as a missing one. */
  private async ownFile(fileId: string): Promise<StoredFile> {
    const file = await this.storage.findFile(fileId);
    if (!file || !isInside(this.userId, file.filePath)) throw fileNotFound();
    return file;
  }
}

/** Has no built-in properties, so a folder may safely be called "constructor". */
const emptyFolder = (): FolderTree => Object.create(null);

const fileNotFound = () => new HttpError(404, 'file_not_found', 'File not found');
