const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const imageDirectory = path.resolve(__dirname, '..', 'frontend', 'images');
const heroDirectory = path.resolve(__dirname, '..', 'frontend', 'images', 'hero');
const logoPath = path.join(imageDirectory, 'logo', 'logo.png');
const logoSize = 92;
const ogDirectory = path.join(imageDirectory, 'og');
const ogImagePath = path.join(ogDirectory, 'og-default.jpg');
const ogImageMaxBytes = 200_000;
const widths = [800, 1600];
const maxBytes = 200_000;
const qualities = [82, 74, 66, 58, 50, 42, 34, 26];
const compressedHeroWidth = 640;
const compressedHeroMaxBytes = 35_000;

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

async function optimizeCompressedHero() {
  const outputPath = path.join(heroDirectory, 'hero-800.webp');
  const output = await sharp(path.join(heroDirectory, 'hero.jpg'))
    .resize({ width: compressedHeroWidth, withoutEnlargement: true })
    .webp({ quality: 72, effort: 6, smartSubsample: true })
    .toBuffer();

  if (output.length >= compressedHeroMaxBytes) {
    throw new Error(`Could not reduce hero-800.webp below ${compressedHeroMaxBytes} bytes at quality 72.`);
  }

  await fs.writeFile(outputPath, output);
  console.log(`hero-800.webp: ${output.length} bytes (${compressedHeroWidth}px, quality 72)`);
}

async function optimizeLogo() {
  const logo = sharp(logoPath).resize({
    width: logoSize,
    height: logoSize,
    fit: 'contain',
    background: { r: 255, g: 255, b: 255, alpha: 0 }
  });
  const outputs = [
    {
      filename: 'logo-small.webp',
      data: await logo.clone().webp({ quality: 82, effort: 6 }).toBuffer()
    },
    {
      filename: 'logo-small.png',
      data: await logo.clone().png({ compressionLevel: 9 }).toBuffer()
    }
  ];

  await Promise.all(outputs.map(({ filename, data }) =>
    fs.writeFile(path.join(imageDirectory, 'logo', filename), data)));
  for (const { filename, data } of outputs) {
    console.log(`${filename}: ${data.length} bytes (${logoSize}x${logoSize})`);
  }
}

async function optimizeOgDefault() {
  await fs.mkdir(ogDirectory, { recursive: true });

  for (const quality of [82, 76, 70, 64, 58, 52, 46, 40, 34, 28]) {
    const output = await sharp(path.join(heroDirectory, 'hero.jpg'))
      .resize({ width: 1200, height: 630, fit: 'cover', position: 'attention' })
      .jpeg({ quality, mozjpeg: true, progressive: true })
      .toBuffer();

    if (output.length < ogImageMaxBytes) {
      await fs.writeFile(ogImagePath, output);
      console.log(`og-default.jpg: ${output.length} bytes (1200x630, quality ${quality})`);
      return;
    }
  }

  throw new Error(`Could not reduce og-default.jpg below ${ogImageMaxBytes} bytes.`);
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
      if (filename === 'hero.jpg' && width === 800) continue;
      await optimizeImage(filename, width);
    }
  }

  await optimizeCompressedHero();
  await optimizeLogo();
  await optimizeOgDefault();
}

main().catch((error) => {
  console.error('Hero image optimization failed:', error);
  process.exitCode = 1;
});
