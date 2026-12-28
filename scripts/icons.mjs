// Draws every app icon from one shape: a map pin holding a wrapped gift. Run: npm run icons
import sharp from 'sharp';

const pin = (body, gift, ribbon) => `
  <path d="M512 172c-150 0-268 116-268 262 0 176 190 318 246 402a26 26 0 0 0 44 0c56-84 246-226 246-402 0-146-118-262-268-262z" fill="${body}"/>
  <g fill="none" stroke="${ribbon}" stroke-width="30" stroke-linecap="round"><path d="M512 352c-22-62-96-70-92-22 3 30 60 28 92 22zM512 352c22-62 96-70 92-22-3 30-60 28-92 22z"/></g>
  <rect x="378" y="356" width="268" height="66" rx="16" fill="${gift}"/>
  <rect x="396" y="434" width="232" height="140" rx="16" fill="${gift}"/>
  <path d="M492 356h40v66h-40zM492 434h40v140h-40z" fill="${ribbon}"/>`;
const svg = (inner, scale = 1, background = '') =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${background}<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${inner}</g></svg>`);

const colour = pin('#FFFFFF', '#F6B420', '#A3154A');
// One colour only: the gift is cut out of the pin.
const mono = `<mask id="m"><rect width="1024" height="1024" fill="#000"/>${pin('#fff', '#000', '#fff')}</mask><rect width="1024" height="1024" fill="#fff" mask="url(#m)"/>`;
const full = svg(colour, 1.12, '<rect width="1024" height="1024" fill="#A3154A"/>');

await Promise.all([
  sharp(full).flatten({ background: '#A3154A' }).png().toFile('assets/icon.png'), // Apple refuses transparency
  sharp(full).resize(48).png().toFile('assets/favicon.png'),
  sharp(full).resize(512).png().toFile('store/play-icon-512.png'),
  sharp(full).png().toFile('desktop/icon.png'),
  ...[180, 192, 512].map((size) => sharp(full).resize(size).flatten({ background: '#A3154A' }).png().toFile(`public/icon-${size}.png`)),
  sharp(svg(colour, 0.8, '<rect width="1024" height="1024" fill="#A3154A"/>')).resize(512).png().toFile('public/icon-maskable.png'),
  sharp(full).resize(630).extend({ left: 285, right: 285, background: '#A3154A' }).png().toFile('public/share.png'), // WhatsApp link picture
  sharp(svg(colour, 1.3)).png().toFile('assets/splash-icon.png'),
  sharp(svg(colour, 0.8)).png().toFile('assets/android-icon-foreground.png'),
  sharp(svg(mono, 0.8)).png().toFile('assets/android-icon-monochrome.png'),
]);
