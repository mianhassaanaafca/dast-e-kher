// The sums behind the map. The whole world is a square from 0 to 1; at zoom z it is 256 * 2^z points wide.
export type View = { x: number; y: number; zoom: number };
export type Tile = { key: string; url: string; left: number; top: number };

export const TILE = 256;
const [MIN_ZOOM, MAX_ZOOM] = [2, 15]; // positions are kept to about 1 km, so closer than 15 would promise too much
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function toView(lat: number, lng: number, zoom: number): View {
  lat = clamp(lat, -85, 85); // the square ends there
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI), zoom };
}

export function toPosition({ x, y }: View): { lat: number; lng: number } {
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, lng: x * 360 - 180 };
}

/** Moves the map by this many points on the screen. East and west it goes round the world; north and south it stops at the edge. */
export function drag(view: View, dx: number, dy: number): View {
  const wide = TILE * 2 ** view.zoom;
  const x = view.x - dx / wide;
  return { ...view, x: x - Math.floor(x), y: clamp(view.y - dy / wide, 0.001, 0.999) };
}

export const zoomBy = (view: View, steps: number): View => ({ ...view, zoom: clamp(view.zoom + steps, MIN_ZOOM, MAX_ZOOM) });

/** The map pictures that cover a screen of this size, and where each one goes. */
export function tiles({ x, y, zoom }: View, width: number, height: number): Tile[] {
  const count = 2 ** zoom;
  const wide = TILE * count;
  const left = Math.round(x * wide - width / 2);
  const top = Math.round(y * wide - height / 2);
  const out: Tile[] = [];
  for (let ty = Math.floor(top / TILE); ty * TILE < top + height; ty++) {
    if (ty < 0 || ty >= count) continue; // nothing north or south of the world
    for (let tx = Math.floor(left / TILE); tx * TILE < left + width; tx++) {
      const key = `${zoom}/${tx}/${ty}`;
      out.push({ key, url: `https://tile.openstreetmap.org/${zoom}/${((tx % count) + count) % count}/${ty}.png`, left: tx * TILE - left, top: ty * TILE - top });
    }
  }
  return out;
}
