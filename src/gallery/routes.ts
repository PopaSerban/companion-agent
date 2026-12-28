import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { userOf } from '../auth/requireUser.ts';
import { HttpError } from '../http/errors.ts';
import { inspectPicture, readPictures } from '../images/uploads.ts';
import type { FileStorage } from './fileStorage.ts';
import { Gallery } from './gallery.ts';

const text = z.string().trim().min(1).max(500);
// The ID becomes part of an ImageKit address, so it may not contain "/" or "..".
const fileId = z.string().regex(/^[\w-]+$/);

const ListImages = z.object({ path: text.optional() });
/** Without a folder, a picture goes into the user's own main folder. */
const SaveImage = z.object({ name: text, folder: z.string().trim().max(500).default('') });
const MoveImage = z.object({ fileId, destinationPath: text });
const ChangeTags = z.object({ fileId, tags: z.array(z.string().trim().min(1).max(50)).min(1).max(20) });
const NewProject = z.object({ projectName: text });
const NewSubfolder = z.object({ projectPath: text, subfolderName: text });
// Older versions of the web app send "folder" instead of "path", and "name" instead of "fileName".
const FolderPath = z
  .object({ path: text.optional(), folder: text.optional() })
  .transform(({ path, folder }, context) => path ?? folder ?? missing(context, 'path'));
const FileName = z
  .object({ fileName: text.optional(), name: text.optional() })
  .transform(({ fileName, name }, context) => fileName ?? name ?? missing(context, 'fileName'));

/** The smallest limit that ImageKit has for a picture. */
const MOST_MB = 20;

function missing(context: z.RefinementCtx, field: string): never {
  context.addIssue({ code: 'custom', path: [field], message: 'Required' });
  return z.NEVER;
}

export function galleryRoutes(storage: FileStorage, supabase: SupabaseClient): Router {
  const galleryOf = (req: Request) => new Gallery(storage, supabase, userOf(req).id);
  const router = Router();

  router.get('/api/images', async (req, res) => {
    const { path } = ListImages.parse(req.query);
    res.json(path ? await galleryOf(req).listFiles(path) : await galleryOf(req).listFilesByFolder());
  });

  router.post('/api/images', readPictures('picture', { files: 1, mb: MOST_MB }), async (req, res) => {
    const { name, folder } = SaveImage.parse(req.body);
    const [picture] = req.files as Express.Multer.File[];
    if (!picture) throw new HttpError(400, 'no_picture', 'Add a picture.');
    const { format } = await inspectPicture(picture.buffer);
    res.status(201).json(await galleryOf(req).saveFile(folder, name, format, picture.buffer));
  });

  router.post('/api/images/move', async (req, res) => {
    const { fileId, destinationPath } = MoveImage.parse(req.body);
    await galleryOf(req).moveFile(fileId, destinationPath);
    res.json({ message: 'Image moved successfully.' });
  });

  router.post('/api/images/tags', async (req, res) => {
    const { fileId, tags } = ChangeTags.parse(req.body);
    res.json(await galleryOf(req).addTags(fileId, tags));
  });

  router.delete('/api/images/tags', async (req, res) => {
    const { fileId, tags } = ChangeTags.parse(req.body);
    res.json(await galleryOf(req).removeTags(fileId, tags));
  });

  router.get('/api/projects', async (req, res) => {
    const gallery = galleryOf(req);
    const [tree, tags] = await Promise.all([gallery.folderTree(), gallery.tags()]);
    res.json({ root: gallery.root, tree, tags });
  });

  router.post('/api/projects', async (req, res) => {
    const { projectName } = NewProject.parse(req.body);
    const path = await galleryOf(req).createFolder('', projectName);
    res.status(201).json({ message: 'Project created successfully.', path });
  });

  router.post('/api/projects/subfolder', async (req, res) => {
    const { projectPath, subfolderName } = NewSubfolder.parse(req.body);
    const path = await galleryOf(req).createFolder(projectPath, subfolderName);
    res.status(201).json({ message: 'Subfolder created successfully.', path });
  });

  router.get('/api/storage/folders', async (req, res) => {
    const gallery = galleryOf(req);
    const [batch, coverPhotos, aPlusContent] = await Promise.all(
      ['batch', 'cover-photos', 'a-plus-content'].map((folder) => gallery.subfolders(folder)),
    );
    res.json({ root: gallery.root, batch, coverPhotos, aPlusContent });
  });

  router.post('/api/storage/subfolders', async (req, res) => {
    const subPath = FolderPath.parse(req.body);
    const gallery = galleryOf(req);
    res.json({ root: gallery.root, subPath, subfolders: await gallery.subfolders(subPath) });
  });

  router.post('/api/storage/files', async (req, res) => {
    const subPath = FolderPath.parse(req.body);
    const gallery = galleryOf(req);
    const files = (await gallery.listFiles(subPath)).map(({ url }) => ({ filePath: url }));
    res.json({ root: gallery.root, subPath, files });
  });

  router.post('/api/storage/delete-folder', async (req, res) => {
    const subPath = FolderPath.parse(req.body);
    const gallery = galleryOf(req);
    await gallery.deleteFolder(subPath);
    res.json({ root: gallery.root, subPath, deleted: true });
  });

  router.post('/api/storage/delete-file', async (req, res) => {
    const subPath = FolderPath.parse(req.body);
    const fileName = FileName.parse(req.body);
    const gallery = galleryOf(req);
    const { fileId, filePath } = await gallery.deleteFile(subPath, fileName);
    res.json({ root: gallery.root, subPath, fileName, deleted: true, fileId, filePath });
  });

  return router;
}
