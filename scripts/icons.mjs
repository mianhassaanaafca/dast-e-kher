// Makes every app icon from the logo, store/logo.webp. Run: npm run icons
// Small icons use only the picture; the writing in the logo cannot be read at that size.
import sharp from 'sharp';

const { data, info } = await sharp('store/logo.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const k = W / 1254; // the positions below were measured on the logo at 1254 pixels
const at = (n) => Math.round(n * k);

/** A part of the logo with its white made see-through. `keep` leaves out pixels that belong to something else. */
function cut(x0, y0, x1, y1, keep = () => true, one = false) {
  const w = at(x1) - at(x0), h = at(y1) - at(y0), out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = ((y + at(y0)) * W + x + at(x0)) * 3, to = (y * w + x) * 4;
    const rgb = [data[from], data[from + 1], data[from + 2]];
    const solid = Math.min(1, Math.max(0, (255 - Math.min(...rgb)) / 255 - 0.1) / 0.55); // the card behind the logo is almost white
    if (!solid || !keep((x + at(x0)) / k, (y + at(y0)) / k)) continue;
    rgb.forEach((c, i) => (out[to + i] = one ? 255 : Math.max(0, Math.round((c - 255 * (1 - solid)) / solid))));
    out[to + 3] = Math.round(solid * 255);
  }
  return { image: () => sharp(out, { raw: { width: w, height: h, channels: 4 } }), out, w, h };
}
const PICTURE = [190, 65, 1045, 772];
const notText = (x, y) => y < 764 || (x > 540 && x < 760); // the name starts just below the picture
const picture = cut(...PICTURE, notText);
const oneColour = cut(...PICTURE, notText, true);
const full = cut(90, 65, 1175, 1160, (x, y) => (x > 180 && x < 1085) || (y > 400 && y < 1050)); // without the card's corners

// Middle of the picture, and how far it reaches from there, so that round icons cut nothing off.
let reach = 0;
for (let y = 0; y < picture.h; y++) for (let x = 0; x < picture.w; x++) if (picture.out[(y * picture.w + x) * 4 + 3] > 40) reach = Math.max(reach, Math.hypot(x - picture.w / 2, y - picture.h / 2));

/** The picture on a square. `radius` is the share of the square its furthest point may reach from the middle. */
async function square(size, radius, background, part = picture, round = 0) {
  const scale = (radius * size) / reach;
  const art = await part.image().resize(Math.round(part.w * scale)).png().toBuffer();
  const base = round
    ? sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * round}" fill="${background}"/></svg>`))
    : sharp({ create: { width: size, height: size, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } });
  return base.composite([{ input: art }]).png();
}
const save = async (file, ...args) => (await square(...args)).toFile(file);
const flat = async (file, ...args) => sharp(await (await square(...args)).toBuffer()).flatten({ background: '#FFFFFF' }).png().toFile(file); // Apple refuses transparency

const sharePicture = await full.image().resize({ height: 590 }).png().toBuffer();
await Promise.all([
  flat('assets/icon.png', 1024, 0.44, '#FFFFFF'),
  save('assets/favicon.png', 48, 0.49, '#FFFFFF', picture, 0.18),
  save('desktop/icon.png', 1024, 0.44, '#FFFFFF', picture, 0.2),
  flat('store/play-icon-512.png', 512, 0.44, '#FFFFFF'),
  ...[180, 192, 512].map((size) => flat(`public/icon-${size}.png`, size, 0.44, '#FFFFFF')),
  flat('public/icon-maskable.png', 512, 0.39, '#FFFFFF'),
  save('assets/splash-icon.png', 1024, 0.46),
  save('assets/android-icon-foreground.png', 1024, 0.315),
  save('assets/android-icon-monochrome.png', 1024, 0.315, undefined, oneColour),
  full.image().resize(640).png({ palette: true, quality: 90 }).toFile('assets/logo.png'),
  sharp({ create: { width: 1200, height: 630, channels: 3, background: '#FFFFFF' } }).composite([{ input: sharePicture }]).png({ palette: true }).toFile('public/share.png'), // WhatsApp link picture
]);
