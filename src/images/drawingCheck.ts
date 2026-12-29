import sharp, { type Sharp } from 'sharp';

// Forty good drawings from the models we use stayed below 5% gray and 1.2% solid black.
const MAX_GRAY_SHARE = 0.12;
const MAX_SOLID_SHARE = 0.04;
const SOLID_GRID = 64;
const INK_BELOW = 128;
const EDGE_DOTS = 2;
/** Fewer dark dots than this along an edge are dirt. */
const MIN_CUT_DOTS = 10;

async function readGray(image: Sharp) {
  const { data, info } = await image.greyscale().toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  return { dots: data, width: info.width, height: info.height };
}

/** What makes a drawing hard to color or print. The same rules as in the book agent. Throws when the page is empty. */
export async function findProblems(drawing: Buffer, { mayTouchEdges = false } = {}): Promise<string[]> {
  const { dots, width, height } = await readGray(sharp(drawing).flatten({ background: 'white' }));
  const edges = { left: 0, right: 0, top: 0, bottom: 0 };
  let [ink, gray] = [0, 0];
  dots.forEach((dot, index) => {
    if (dot > 60 && dot < 200) gray++;
    if (dot >= INK_BELOW) return;
    ink++;
    const column = index % width;
    const row = Math.floor(index / width);
    if (column < EDGE_DOTS) edges.left++;
    if (column >= width - EDGE_DOTS) edges.right++;
    if (row < EDGE_DOTS) edges.top++;
    if (row >= height - EDGE_DOTS) edges.bottom++;
  });
  if (ink === 0) throw new Error('The drawing is empty');

  // Lines turn gray when the picture is made this small. Only large areas stay black.
  const small = await readGray(sharp(dots, { raw: { width, height, channels: 1 } }).resize(SOLID_GRID, SOLID_GRID, { fit: 'fill' }));
  const solid = small.dots.filter((dot) => dot < 20).length;
  return [
    ...(!mayTouchEdges && Math.max(...Object.values(edges)) >= MIN_CUT_DOTS ? ['it runs off its edge'] : []),
    ...(gray / dots.length > MAX_GRAY_SHARE ? ['it has gray shading'] : []),
    ...(solid / small.dots.length > MAX_SOLID_SHARE ? ['it has large black areas'] : []),
  ];
}
