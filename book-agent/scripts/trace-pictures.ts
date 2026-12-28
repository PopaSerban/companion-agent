/**
 * Traces the animals of Fluent Emoji (MIT License) into src/puzzles/pictures.json, for connect-the-dots puzzles.
 * Run it again only to change the choice of pictures: node scripts/trace-pictures.ts
 */
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

/** The name in the picture set, and the name printed in the solution where it differs. */
const PICTURES: Record<string, string> = {
  'baby-chick': 'Chick', badger: '', bat: '', bear: '', beaver: '', beetle: '', bird: '', bison: '', blackbird: '', blowfish: 'Pufferfish',
  boar: '', bug: 'Caterpillar', butterfly: '', camel: '', cat: '', chicken: 'Hen', cow: '', crab: '', cricket: '',
  deer: '', dodo: '', dog: '', dolphin: '', donkey: '', dove: '', duck: '', eagle: '', elephant: '', ewe: 'Sheep',
  fish: '', flamingo: '', fox: '', frog: '', giraffe: '', goat: '', goose: '', gorilla: '', hamster: '',
  'hatching-chick': 'Hatching chick', hedgehog: '', hippopotamus: '', honeybee: '', horse: '', kangaroo: '', koala: '',
  'lady-beetle': 'Ladybug', leopard: '', lion: '', lizard: '', llama: '', mammoth: '', monkey: '', moose: '', mouse: '',
  orangutan: '', otter: '', owl: '', ox: '', panda: '', parrot: '', peacock: '', penguin: '', pig: '',
  'polar-bear': 'Polar bear', poodle: '', rabbit: '', raccoon: '', ram: '', rhinoceros: '', rooster: '',
  sauropod: 'Long-necked dinosaur', seal: '', shark: '', skunk: '', snail: '', snake: '',
  'spiral-shell': 'Seashell', squid: '', swan: '', 't-rex': 'Tyrannosaurus', tiger: '', 'tropical-fish': 'Tropical fish', 
  turtle: '', 'two-hump-camel': 'Camel with two humps', 'water-buffalo': 'Water buffalo', whale: '', wolf: '', worm: '', zebra: '',
};

const SIZE = 800;
const MARGIN = 20;
/** Units of the finished pictures, whose longest side is this long. */
const UNITS = 1000;
/** How far a simplified line may be from the traced one, in pixels. */
const TOLERANCE = 1.2;

type Point = { x: number; y: number };
type Mask = Uint8Array;

const icons = JSON.parse(
  await readFile(new URL('../node_modules/@iconify-json/fluent-emoji-high-contrast/icons.json', import.meta.url), 'utf8'),
) as { icons: Record<string, { body: string }> };

const pictures = [];
for (const [icon, name] of Object.entries(PICTURES)) {
  const black = await draw(icons.icons[icon]!.body);
  const outside = components(black.map((value) => 1 - value) as Mask).find((component) => component.has(0))!;
  const silhouettes = components(black.map((_, index) => (outside.has(index) ? 0 : 1)) as Mask);
  const animal = largest(silhouettes);
  const outline = trace(animal);
  // Thin loose parts, such as a flamingo's leg, are printed. A picture in several large parts would look broken.
  const loose = silhouettes.filter((part) => part !== animal && part.size > 40);
  const inner = [
    ...components(black).filter((part) => isInside(part, animal) && !touches(part, animal)).map((part) => ({ part, filled: true })),
    ...components(black.map((value, index) => (value || !animal.has(index) ? 0 : 1)) as Mask)
      .filter((part) => part.size < animal.size * 0.12 && !hugsOutline(trace(part), outline))
      .map((part) => ({ part, filled: false })),
    ...loose.map((part) => ({ part, filled: true })),
  ].filter(({ part }) => part.size > 40);

  const box = bounds([...outline, ...inner.flatMap(({ part }) => trace(part))]);
  const scale = UNITS / Math.max(box.width, box.height);
  const flatten = (points: Point[]) => simplify(points).flatMap(({ x, y }) => [
    Math.round((x - box.x) * scale + (UNITS - box.width * scale) / 2), Math.round((y - box.y) * scale + (UNITS - box.height * scale) / 2),
  ]);
  pictures.push({
    name: name || icon[0]!.toUpperCase() + icon.slice(1),
    outline: flatten(outline),
    details: inner.map(({ part, filled }) => ({ filled, points: flatten(trace(part)) })).filter(({ points }) => points.length >= 6),
  });
}
await writeFile(new URL('../src/puzzles/pictures.json', import.meta.url), `[\n${pictures.map((picture) => JSON.stringify(picture)).join(',\n')}\n]\n`);
console.log(`Traced ${pictures.length} pictures`);

async function draw(body: string): Promise<Mask> {
  const inner = SIZE - MARGIN * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${inner}" height="${inner}" color="#000">${body}</svg>`;
  const { data } = await sharp(Buffer.from(svg))
    .flatten({ background: '#fff' })
    .extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, background: '#fff' })
    .grayscale().raw().toBuffer({ resolveWithObject: true });
  return Uint8Array.from(data, (value) => (value < 128 ? 1 : 0));
}

/** Groups of set pixels that touch each other. */
function components(mask: Mask): Set<number>[] {
  const seen = new Uint8Array(mask.length);
  const found: Set<number>[] = [];
  mask.forEach((value, start) => {
    if (!value || seen[start]) return;
    const component = new Set<number>();
    const open = [start];
    seen[start] = 1;
    while (open.length > 0) {
      const index = open.pop()!;
      component.add(index);
      for (const next of neighbors(index)) {
        if (mask[next] && !seen[next]) {
          seen[next] = 1;
          open.push(next);
        }
      }
    }
    found.push(component);
  });
  return found;
}

function neighbors(index: number): number[] {
  const x = index % SIZE;
  return [...(x > 0 ? [index - 1] : []), ...(x < SIZE - 1 ? [index + 1] : []), index - SIZE, index + SIZE]
    .filter((next) => next >= 0 && next < SIZE * SIZE);
}

/** Walks along the pixel edges with the part on the right-hand side, starting at its top left corner. */
function trace(part: ReadonlySet<number>): Point[] {
  const start = Math.min(...sample(part));
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && part.has(y * SIZE + x);
  const first = { x: start % SIZE, y: Math.floor(start / SIZE) };
  const points: Point[] = [];
  let [x, y, dx, dy] = [first.x, first.y, 1, 0];
  do {
    points.push({ x, y });
    x += dx;
    y += dy;
    // The two pixels ahead of this corner decide where the edge turns.
    const left = at(x + (dx + dy - 1) / 2, y + (dy - dx - 1) / 2);
    const right = at(x + (dx - dy - 1) / 2, y + (dy + dx - 1) / 2);
    if (left) [dx, dy] = [dy, -dx];
    else if (!right) [dx, dy] = [-dy, dx];
  } while (x !== first.x || y !== first.y);
  return points;
}

/** Math.min cannot take hundreds of thousands of values at once. */
function sample(part: ReadonlySet<number>): number[] {
  let min = Infinity;
  for (const index of part) min = Math.min(min, index);
  return [min];
}

function largest(parts: Set<number>[]): Set<number> {
  return parts.reduce((best, part) => (part.size > best.size ? part : best));
}

function isInside(part: ReadonlySet<number>, animal: ReadonlySet<number>): boolean {
  return animal.has(part.values().next().value!);
}

function touches(part: ReadonlySet<number>, animal: ReadonlySet<number>): boolean {
  for (const index of part) if (neighbors(index).some((next) => !animal.has(next))) return true;
  return false;
}

/** Whether much of a white area runs along the outline and would give it away. */
function hugsOutline(points: Point[], outline: Point[]): boolean {
  const some = points.filter((_, index) => index % 8 === 0);
  const edge = outline.filter((_, index) => index % 8 === 0);
  const near = some.filter((point) => edge.some((other) => Math.hypot(point.x - other.x, point.y - other.y) < SIZE * 0.085));
  return near.length > some.length * 0.4;
}

function bounds(points: Point[]) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [x, y] = [xs.reduce((a, b) => Math.min(a, b)), ys.reduce((a, b) => Math.min(a, b))];
  return { x, y, width: xs.reduce((a, b) => Math.max(a, b)) - x, height: ys.reduce((a, b) => Math.max(a, b)) - y };
}

/** Leaves out points that are almost on the line between their neighbors (Ramer, Douglas and Peucker). */
function simplify(points: Point[]): Point[] {
  const half = Math.floor(points.length / 2);
  return [...reduce(points.slice(0, half + 1)).slice(0, -1), ...reduce([...points.slice(half), points[0]!]).slice(0, -1)];
}

function reduce(points: Point[]): Point[] {
  const [from, to] = [points[0]!, points.at(-1)!];
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  let [worst, distance] = [0, 0];
  points.forEach((point, index) => {
    const away = Math.abs((to.x - from.x) * (from.y - point.y) - (from.x - point.x) * (to.y - from.y)) / length;
    if (away > distance) [worst, distance] = [index, away];
  });
  if (distance <= TOLERANCE) return [from, to];
  return [...reduce(points.slice(0, worst + 1)).slice(0, -1), ...reduce(points.slice(worst))];
}
