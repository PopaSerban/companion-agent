import { aPlusOrder, type APlusRequest } from './aPlusContent.ts';
import { backgroundOrder, type BackgroundRequest } from './backgrounds.ts';
import { editOrder, type EditRequest } from './edits.ts';
import type { PictureRecipe } from './singlePicture.ts';

export const IMAGE_EDIT = 'image_edit';
export const BACKGROUND_REMOVAL = 'background_removal';
export const A_PLUS_CONTENT = 'a_plus_content';

export const editRecipe: PictureRecipe<EditRequest> = {
  order: editOrder,
  fileName: ({ outputFormat }) => `edited.${outputFormat === 'jpeg' ? 'jpg' : outputFormat}`,
  folder: () => [],
  tags: ['edited'],
};

export const backgroundRecipe: PictureRecipe<BackgroundRequest> = {
  order: backgroundOrder,
  fileName: () => 'no_background.png',
  folder: () => [],
  tags: ['edited'],
};

export const aPlusRecipe: PictureRecipe<APlusRequest> = {
  order: aPlusOrder,
  fileName: () => 'a_plus_content.png',
  folder: ({ folderName }) => (folderName ? ['a-plus-content', folderName] : []),
  tags: ['a+'],
};
