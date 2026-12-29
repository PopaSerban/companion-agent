/** Cover templates without any PDF code, so a page can show a cover while somebody changes it. */
export { COVER_COLORS, type CoverColorName } from './cover/colors.ts';
export {
  COVER_MOTIFS, COVER_TEMPLATES, type CoverBadge, type CoverColors, type CoverContent, type CoverLayout, type CoverMotif, type CoverPart,
  type CoverPicture, type CoverPuzzle, type CoverSize, type CoverTemplate,
} from './cover/content.ts';
export { layOutCover } from './cover/layout.ts';
export type { BoxMark, Mark, MeasureText, PathMark, PictureMark, TextMark } from './cover/marks.ts';
