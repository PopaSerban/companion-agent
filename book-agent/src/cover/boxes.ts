import {
  BARCODE_AREA, BLEED, COVER_SAFE_MARGIN, inches, MIN_PAGES_FOR_SPINE_TEXT, SPINE_TEXT_CLEARANCE, spineWidth, TRIM_SIZES,
  type PaperName, type Rectangle, type Size,
} from '../kdp/rules.ts';
import type { CoverSize } from './content.ts';

const SIZES: Record<CoverSize, Size> = { '5x8': { width: 5, height: 8 }, ...TRIM_SIZES };

/** The parts of the sheet in points, from its top left corner. */
export type CoverBoxes = {
  sheet: Rectangle; spine: Rectangle;
  /** The front with the bleed on its three cut sides. */
  frontArt: Rectangle;
  safeBack: Rectangle; safeFront: Rectangle;
  /** Undefined while the spine is too thin for text. */
  safeSpine: Rectangle | undefined;
  /** KDP prints its barcode here. */
  barcode: Rectangle;
};

export function coverBoxes(trim: CoverSize, pages: number, paper: PaperName): CoverBoxes {
  const [bleed, margin] = [inches(BLEED), inches(COVER_SAFE_MARGIN)];
  const [width, height] = [inches(SIZES[trim].width), inches(SIZES[trim].height)];
  const back = { x: bleed, y: bleed, width, height };
  const spine = { ...back, x: back.x + width, width: inches(spineWidth(pages, paper)) };
  const front = { ...back, x: spine.x + spine.width };
  const sheet = { x: 0, y: 0, width: front.x + width + bleed, height: height + bleed * 2 };
  const safeBack = shrink(back, margin, margin);
  const barcode = { width: inches(BARCODE_AREA.width), height: inches(BARCODE_AREA.height) };
  return {
    sheet, spine, safeBack,
    frontArt: { x: front.x, y: 0, width: width + bleed, height: sheet.height },
    safeFront: shrink(front, margin, margin),
    safeSpine: pages < MIN_PAGES_FOR_SPINE_TEXT ? undefined : shrink(spine, inches(SPINE_TEXT_CLEARANCE), margin),
    barcode: { ...barcode, x: safeBack.x + safeBack.width - barcode.width, y: safeBack.y + safeBack.height - barcode.height },
  };
}

function shrink({ x, y, width, height }: Rectangle, sides: number, ends: number): Rectangle {
  return { x: x + sides, y: y + ends, width: width - sides * 2, height: height - ends * 2 };
}
