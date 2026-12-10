// Starts the Next.js standalone server for `PLAYWRIGHT_AUTO_START=1`.
// `next build` leaves `.next/static` and `public` outside the standalone folder, so copy them first;
// otherwise pages are served without JS/CSS/images and hydration-dependent tests fail.
import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const standalone = resolve('.next', 'standalone');
const server = resolve(standalone, 'server.js');
if (!existsSync(server)) {
  console.error(`Missing ${server}; run "pnpm build" first.`);
  process.exit(1);
}
cpSync(resolve('.next', 'static'), resolve(standalone, '.next', 'static'), {
  recursive: true,
  force: true,
});
if (existsSync('public'))
  cpSync('public', resolve(standalone, 'public'), { recursive: true, force: true });
await import(pathToFileURL(server).href);
