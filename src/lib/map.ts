// The sums behind the map. The whole world is a square from 0 to 1; at zoom z it is 256 * 2^z points wide.
export type View = { x: number; y: number; zoom: number };
export type Tile = { key: string; url: string; left: number; top: number };

export const TILE = 256;
const [MIN_ZOOM, MAX_ZOOM] = [5, 15]; // positions are kept to about 1 km, so closer than 15 would promise too much
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function toView(lat: number, lng: number, zoom: number): View {
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI), zoom };
}

export function toPosition({ x, y }: View): { lat: number; lng: number } {
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, lng: x * 360 - 180 };
}

const northWest = toView(37.3, 60.5, 0);
const southEast = toView(23.5, 77.5, 0);

/** Moves the map by this many points on the screen, and never away from Pakistan. */
export function drag(view: View, dx: number, dy: number): View {
  const wide = TILE * 2 ** view.zoom;
  return { ...view, x: clamp(view.x - dx / wide, northWest.x, southEast.x), y: clamp(view.y - dy / wide, northWest.y, southEast.y) };
}

export const zoomBy = (view: View, steps: number): View => ({ ...view, zoom: clamp(view.zoom + steps, MIN_ZOOM, MAX_ZOOM) });

/** The map pictures that cover a screen of this size, and where each one goes. */
export function tiles({ x, y, zoom }: View, width: number, height: number): Tile[] {
  const wide = TILE * 2 ** zoom;
  const left = Math.round(x * wide - width / 2);
  const top = Math.round(y * wide - height / 2);
  const out: Tile[] = [];
  for (let ty = Math.floor(top / TILE); ty * TILE < top + height; ty++) {
    for (let tx = Math.floor(left / TILE); tx * TILE < left + width; tx++) {
      const key = `${zoom}/${tx}/${ty}`;
      out.push({ key, url: `https://tile.openstreetmap.org/${key}.png`, left: tx * TILE - left, top: ty * TILE - top });
    }
  }
  return out;
}
