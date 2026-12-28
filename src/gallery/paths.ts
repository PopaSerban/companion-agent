import { HttpError } from '../http/errors.ts';

/** Each user's files live under one folder, /u_{user id}. */
export const rootFolder = (userId: string) => `u_${userId}`;

// Paths become part of an ImageKit search, where a quote could end the path and widen the search.
const SAFE_NAME = /^[\p{L}\p{N} ._-]+$/u;

/**
 * Turns a path from a request into a full path that is always inside the user's own folder.
 * The web app sends paths with or without the user's folder in front.
 */
export function pathInside(userId: string, path: string): string {
  const root = rootFolder(userId);
  const names = path.split('/').filter(Boolean);
  if (names.some((name) => name === '.' || name === '..' || !SAFE_NAME.test(name))) {
    throw new HttpError(400, 'invalid_path', 'A folder name can have letters, numbers, spaces, ".", "_" and "-".');
  }
  if (names[0] === root) names.shift();
  return `/${[root, ...names].join('/')}`;
}

export const isInside = (userId: string, path: string) => path.startsWith(`/${rootFolder(userId)}/`);

/** "My Cats!" becomes "my_cats", so that a name is safe in a URL. */
export function toFolderName(name: string): string {
  const folderName = name.toLowerCase().replace(/[^a-z0-9-]+/g, '_').replace(/^_+|_+$/g, '');
  if (!folderName) throw new HttpError(400, 'invalid_name', 'Use at least one letter or number in the name.');
  return folderName;
}
