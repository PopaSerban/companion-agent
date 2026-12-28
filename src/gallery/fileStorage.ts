import ImageKit from 'imagekit';
import type { ListFileResponse } from 'imagekit/dist/libs/interfaces/index.js';

export type StoredFile = {
  fileId: string;
  name: string;
  filePath: string;
  url: string;
  thumbnail: string;
  tags: string[];
  createdAt: string;
};

export type UploadedFile = { fileId: string; url: string; thumbnailUrl: string };

/** What the gallery needs from a file store. Tests use one that lives in memory. */
export interface FileStorage {
  /** Files directly in the folder. */
  listFiles(folder: string): Promise<StoredFile[]>;
  /** Files in the folder and in every folder below it. */
  listAllFiles(folder: string): Promise<StoredFile[]>;
  /** Full paths of every folder below this one. */
  listAllFolders(folder: string): Promise<string[]>;
  createFolder(parent: string, name: string): Promise<void>;
  deleteFolder(path: string): Promise<void>;
  findFile(fileId: string): Promise<StoredFile | null>;
  moveFile(path: string, toFolder: string): Promise<void>;
  setTags(fileId: string, tags: string[]): Promise<StoredFile>;
  deleteFile(fileId: string): Promise<void>;
  /** Creates the folder when it is missing, and never replaces a file with the same name. */
  upload(folder: string, name: string, data: Buffer, tags: string[]): Promise<UploadedFile>;
}

const PAGE_SIZE = 1000; // The most ImageKit returns at once.

type ListedFile = Omit<StoredFile, 'tags'> & { tags?: string[] | null };

const toStoredFile = ({ fileId, name, filePath, url, thumbnail, tags, createdAt }: ListedFile): StoredFile => ({
  fileId, name, filePath, url, thumbnail, tags: tags ?? [], createdAt,
});

const isMissing = (error: unknown) =>
  (error as { $ResponseMetadata?: { statusCode?: number } } | null)?.$ResponseMetadata?.statusCode === 404;

/** ImageKit rejects with a plain object, which has no stack and prints as "[object Object]". */
function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(`ImageKit: ${(error as { message?: string })?.message ?? 'unknown error'}`);
}

export class ImageKitStorage implements FileStorage {
  private readonly client: ImageKit;

  constructor(settings: { publicKey: string; privateKey: string; urlEndpoint: string }) {
    this.client = new ImageKit(settings);
  }

  listFiles(folder: string) {
    return this.searchFiles({ path: folder, searchQuery: 'type = "file"' });
  }

  async listAllFiles(folder: string) {
    const files = await this.searchFiles({ searchQuery: `type = "file" AND path : "${folder}/"` });
    return files.filter(({ filePath }) => filePath.startsWith(`${folder}/`));
  }

  async listAllFolders(folder: string) {
    const found = await this.search({ searchQuery: `type = "folder" AND path : "${folder}/"` });
    const paths = found.flatMap((item) => (item.type === 'folder' ? [item.folderPath] : []));
    return paths.filter((path) => path.startsWith(`${folder}/`));
  }

  async createFolder(parent: string, name: string) {
    await this.call(this.client.createFolder({ parentFolderPath: parent, folderName: name }));
  }

  async deleteFolder(path: string) {
    await this.call(this.client.deleteFolder(path));
  }

  async findFile(fileId: string) {
    try {
      return toStoredFile(await this.client.getFileDetails(fileId));
    } catch (error) {
      if (isMissing(error)) return null;
      throw toError(error);
    }
  }

  async moveFile(path: string, toFolder: string) {
    await this.call(this.client.moveFile({ sourceFilePath: path, destinationPath: toFolder }));
  }

  async setTags(fileId: string, tags: string[]) {
    return toStoredFile(await this.call(this.client.updateFileDetails(fileId, { tags })));
  }

  async deleteFile(fileId: string) {
    await this.call(this.client.deleteFile(fileId));
  }

  async upload(folder: string, name: string, data: Buffer, tags: string[]) {
    const file = this.client.upload({ file: data, fileName: name, folder, useUniqueFileName: true, tags });
    const { fileId, url, thumbnailUrl } = await this.call(file);
    return { fileId, url, thumbnailUrl };
  }

  private async searchFiles(query: { path?: string; searchQuery: string }) {
    const found = await this.search(query);
    return found.flatMap((item) => (item.type === 'folder' ? [] : [toStoredFile(item)]));
  }

  private async search(query: { path?: string; searchQuery: string }) {
    const all: ListFileResponse = [];
    for (;;) {
      const page = await this.call(this.client.listFiles({ ...query, limit: PAGE_SIZE, skip: all.length }));
      all.push(...page);
      if (page.length < PAGE_SIZE) return all;
    }
  }

  private call<T>(request: Promise<T>): Promise<T> {
    return request.catch((error: unknown) => {
      throw toError(error);
    });
  }
}
