import { aPlusOrder, type APlusRequest } from './aPlusContent.ts';
import { coverOrder, toPrintCover, type CoverRequest } from './covers.ts';
import { checkBackground, editOrder, type EditRequest } from './edits.ts';
import type { PictureRecipe } from './singlePicture.ts';

export const IMAGE_EDIT = 'image_edit';
export const BOOK_COVER = 'book_cover';
export const A_PLUS_CONTENT = 'a_plus_content';

export const editRecipe: PictureRecipe<EditRequest> = {
  order: editOrder,
  finish: checkBackground,
  fileName: ({ outputFormat }) => `edited.${outputFormat === 'jpeg' ? 'jpg' : outputFormat}`,
  folder: () => [],
  tags: ['edited'],
};

export const coverRecipe: PictureRecipe<CoverRequest> = {
  order: coverOrder,
  finish: (picture, { coverDimension }) => toPrintCover(picture, coverDimension),
  fileName: ({ coverDimension }) => `cover_${coverDimension}.jpg`,
  folder: ({ folderName }) => (folderName ? [folderName] : []),
  tags: ['cover'],
};

export const aPlusRecipe: PictureRecipe<APlusRequest> = {
  order: aPlusOrder,
  fileName: () => 'a_plus_content.png',
  folder: ({ folderName }) => (folderName ? ['a-plus-content', folderName] : []),
  tags: ['a+'],
};
