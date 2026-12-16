const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const heroDirectory = path.resolve(__dirname, '..', '🌐 Frontend', 'images', 'hero');
const widths = [800, 1600];
const maxBytes = 200_000;
const qualities = [82, 74, 66, 58, 50, 42, 34, 26];

async function optimizeImage(filename, width) {
  const inputPath = path.join(heroDirectory, filename);
  const outputPath = path.join(
    heroDirectory,
    `${path.basename(filename, path.extname(filename))}-${width}.webp`,
  );

  for (const quality of qualities) {
    const output = await sharp(inputPath)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality, effort: 6 })
      .toBuffer();

    if (output.length < maxBytes) {
      await fs.writeFile(outputPath, output);
      console.log(`${path.basename(outputPath)}: ${output.length} bytes (quality ${quality})`);
      return;
    }
  }

  throw new Error(`Could not reduce ${filename} at ${width}px below ${maxBytes} bytes.`);
}

async function main() {
  const files = (await fs.readdir(heroDirectory))
    .filter((filename) => /\.jpe?g$/i.test(filename))
    .sort();

  if (!files.length) {
    throw new Error(`No JPEG hero images found in ${heroDirectory}.`);
  }

  for (const filename of files) {
    for (const width of widths) {
      await optimizeImage(filename, width);
    }
  }
}

main().catch((error) => {
  console.error('Hero image optimization failed:', error);
  process.exitCode = 1;
});
