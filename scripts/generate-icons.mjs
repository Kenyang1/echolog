// Generates every app-icon asset from the voted source image + SVG marks.
//   node scripts/generate-icons.mjs
// Input:  assets/images/icon-source.png   (1024×1024 full-bleed, the winner)
//         assets/images/src/echo-mark.svg        (splash/brand mark)
//         assets/images/src/echo-monochrome.svg  (Android themed-icon layer)
// Output: icon.png, android-icon-foreground.png, android-icon-background.png,
//         android-icon-monochrome.png, splash-icon.png, favicon.png

import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const images = path.resolve('assets/images');
const src = (f) => path.join(images, 'src', f);
const out = (f) => path.join(images, f);
const SOURCE = out('icon-source.png');
const STAGE = '#17132B';

if (!existsSync(SOURCE)) {
  console.error(`missing ${SOURCE} — save the voted icon there first.`);
  process.exit(1);
}

// Main icon: 1024 full bleed (iOS + store + expo icon field).
await sharp(SOURCE).resize(1024, 1024).png().toFile(out('icon.png'));

// Android adaptive foreground: content scaled into the ~66% safe zone on a
// transparent 1024 canvas (launchers mask the outer third).
const fg = await sharp(SOURCE).resize(683, 683).png().toBuffer();
await sharp({
  create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite([{ input: fg, gravity: 'center' }])
  .png()
  .toFile(out('android-icon-foreground.png'));

// Adaptive background: solid stage violet.
await sharp({
  create: { width: 1024, height: 1024, channels: 4, background: STAGE },
})
  .png()
  .toFile(out('android-icon-background.png'));

// Themed-icon monochrome layer + splash mark + favicon from the SVG sources.
await sharp(src('echo-monochrome.svg'), { density: 300 })
  .resize(1024, 1024)
  .png()
  .toFile(out('android-icon-monochrome.png'));

await sharp(src('echo-mark.svg'), { density: 300 })
  .resize(512, 512)
  .png()
  .toFile(out('splash-icon.png'));

await sharp(SOURCE).resize(64, 64).png().toFile(out('favicon.png'));

console.log('icon assets generated ✓');
