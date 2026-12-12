import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import png2icons from 'png2icons'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const assetsDir = path.join(rootDir, 'assets')
const buildDir = path.join(rootDir, 'build')

/**
 * Creates an SVG squircle alpha mask (macOS Big Sur / Sequoia proportions)
 * so the app icon has crisp transparent corners across all desktop platforms.
 */
function createSquircleMaskSvg(size) {
  const pad = Math.round(size * 0.04)
  const inner = size - pad * 2
  const radius = Math.round(inner * 0.225)
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <rect x="${pad}" y="${pad}" width="${inner}" height="${inner}" rx="${radius}" ry="${radius}" fill="white"/>
    </svg>`
  )
}

async function run() {
  await fs.mkdir(assetsDir, { recursive: true })
  await fs.mkdir(buildDir, { recursive: true })

  const sourceJpg = path.join(assetsDir, 'icon-source.jpg')
  const sourceSvg = path.join(assetsDir, 'icon.svg')

  let baseBuffer
  try {
    await fs.access(sourceJpg)
    // Crop tightly around the squircle inside the 1024x1024 generated artwork (~14.5% outer dark margin)
    const meta = await sharp(sourceJpg).metadata()
    const w = meta.width || 1024
    const h = meta.height || 1024
    const cropMargin = Math.round(Math.min(w, h) * 0.145)
    const cropSize = Math.min(w, h) - cropMargin * 2

    const cropped = await sharp(sourceJpg)
      .extract({
        left: Math.round((w - cropSize) / 2),
        top: Math.round((h - cropSize) / 2),
        width: cropSize,
        height: cropSize
      })
      .resize(1024, 1024, { kernel: sharp.kernel.lanczos3 })
      .ensureAlpha()
      .toBuffer()

    // Inset slightly into a 1024x1024 canvas and apply squircle alpha mask
    const resizedInner = await sharp(cropped)
      .resize(942, 942, { kernel: sharp.kernel.lanczos3 })
      .toBuffer()

    baseBuffer = await sharp({
      create: {
        width: 1024,
        height: 1024,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      }
    })
      .composite([
        { input: resizedInner, left: 41, top: 41 },
        { input: createSquircleMaskSvg(1024), blend: 'dest-in' }
      ])
      .png({ compressionLevel: 9 })
      .toBuffer()
  } catch {
    baseBuffer = await sharp(sourceSvg, { density: 300 })
      .resize(1024, 1024)
      .png({ compressionLevel: 9 })
      .toBuffer()
  }

  // Write PNGs (512 and 1024, plus Linux icon sizes)
  const png512 = await sharp(baseBuffer).resize(512, 512).png().toBuffer()
  const png256 = await sharp(baseBuffer).resize(256, 256).png().toBuffer()

  await fs.writeFile(path.join(assetsDir, 'icon.png'), png512)
  await fs.writeFile(path.join(assetsDir, 'icon-1024.png'), baseBuffer)
  await fs.writeFile(path.join(buildDir, 'icon.png'), png512)

  // Generate Windows .ico
  const icoBuffer = png2icons.createICO(baseBuffer, png2icons.BICUBIC2, 0, true)
  if (!icoBuffer) throw new Error('Failed to generate icon.ico')
  await fs.writeFile(path.join(assetsDir, 'icon.ico'), icoBuffer)
  await fs.writeFile(path.join(buildDir, 'icon.ico'), icoBuffer)

  // Generate macOS .icns
  const icnsBuffer = png2icons.createICNS(baseBuffer, png2icons.BICUBIC2, 0)
  if (!icnsBuffer) throw new Error('Failed to generate icon.icns')
  await fs.writeFile(path.join(assetsDir, 'icon.icns'), icnsBuffer)
  await fs.writeFile(path.join(buildDir, 'icon.icns'), icnsBuffer)

  // Also write 256x256 PNG for tray/window icon usage
  await fs.writeFile(path.join(assetsDir, 'icon-256.png'), png256)

  console.log('Generated assets/icon.png, assets/icon.ico, assets/icon.icns, and build/* icons.')
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
