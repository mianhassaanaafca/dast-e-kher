// Builds the public website into dist. Run: npm run web:build
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');
const site = (process.env.EXPO_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '');
if (!site.startsWith('https://')) throw new Error('Set EXPO_PUBLIC_SITE_URL in .env to your website address, starting with https://');

// RELEASE=1 makes app.config.ts refuse to publish sample data.
execSync('npx expo export --platform web --output-dir dist', { stdio: 'inherit', env: { ...process.env, RELEASE: '1' } });
const database = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL).origin;
for (const file of ['dist/index.html', 'dist/vercel.json']) {
  writeFileSync(file, readFileSync(file, 'utf8').replaceAll('%SITE_URL%', site).replaceAll('%SUPABASE_URL%', database).replaceAll('%SUPABASE_LIVE%', database.replace('https:', 'wss:')));
}

// Browsers and WhatsApp keep pictures by address for a long time, so a changed picture gets a new address.
for (const file of ['dist/index.html', 'dist/manifest.json']) {
  writeFileSync(file, readFileSync(file, 'utf8').replace(/\/(favicon\.ico|share\.png|icon-[\w]+\.png)(?=")/g, (path, name) => `${path}?v=${createHash('sha256').update(readFileSync(`dist/${name}`)).digest('hex').slice(0, 8)}`));
}
// Web hosts skip any folder named node_modules, and Expo puts the icon fonts in one. Rename it.
if (existsSync('dist/assets/node_modules')) {
  // Copy then delete: Windows refuses a rename while the dev server watches the folder.
  cpSync('dist/assets/node_modules', 'dist/assets/vendor', { recursive: true });
  rmSync('dist/assets/node_modules', { recursive: true, force: true, maxRetries: 5 });
  for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !/\.(js|css|html|json)$/.test(file.name)) continue;
    const path = join(file.parentPath, file.name);
    const text = readFileSync(path, 'utf8');
    if (text.includes('assets/node_modules/')) writeFileSync(path, text.replaceAll('assets/node_modules/', 'assets/vendor/'));
  }
}
console.log(`Website ready in dist for ${site}`);
