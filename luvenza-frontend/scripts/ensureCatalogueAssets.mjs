import { copyFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep the deployed public paths used by the accepted 16-product catalogue
// present in Vercel's static output, even if a platform build omits public files.
const requiredImages = [
  'ruby-satin.jpg',
  'oat-dress.jpg',
  'sand-trousers.jpg',
  'ivory-blouse.jpg',
  'terracotta-tee.jpg',
  'ribbon-blouse.jpg',
  'embroidered-kurta.jpg',
  'olive-kurta.jpg',
  'red-kurti.jpg',
  'festive-kurta.jpg',
  'lace-blouse.jpg',
  'blush-blouse.jpg',
  'cotton-tee.jpg',
  'evening-gown.jpg',
  'blue-coord.jpg',
  'matching-set.jpg'
];

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(frontendRoot, 'public/images/catalogue');
const outputDir = path.join(frontendRoot, 'dist/images/catalogue');
await mkdir(outputDir, { recursive: true });

for (const filename of requiredImages) {
  const source = path.join(sourceDir, filename);
  const destination = path.join(outputDir, filename);
  const sourceStat = await stat(source).catch(() => null);
  if (!sourceStat?.isFile() || sourceStat.size === 0) {
    throw new Error(`Required catalogue image is missing or empty: ${filename}`);
  }
  await copyFile(source, destination);
}

console.log(`Verified ${requiredImages.length} catalogue images in dist/images/catalogue.`);
