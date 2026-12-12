import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import png2icons from 'png2icons'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const assetsDir = path.join(rootDir, 'assets')
const buildDir = path.join(rootDir, 'build')

async function run() {
  await fs.mkdir(assetsDir, { recursive: true })
  await fs.mkdir(buildDir, { recursive: true })

  const sourceSvg = path.join(assetsDir, 'icon.svg')
  const baseBuffer = await sharp(sourceSvg, { density: 400 })
    .resize(1024, 1024)
    .png({ compressionLevel: 9 })
    .toBuffer()

  const png512 = await sharp(baseBuffer).resize(512, 512).png().toBuffer()
  const png256 = await sharp(baseBuffer).resize(256, 256).png().toBuffer()

  await fs.writeFile(path.join(assetsDir, 'icon.png'), png512)
  await fs.writeFile(path.join(assetsDir, 'icon-1024.png'), baseBuffer)
  await fs.writeFile(path.join(assetsDir, 'icon-256.png'), png256)
  await fs.writeFile(path.join(buildDir, 'icon.png'), png512)

  const icoBuffer = png2icons.createICO(baseBuffer, png2icons.BICUBIC2, 0, true)
  if (!icoBuffer) throw new Error('Failed to generate icon.ico')
  await fs.writeFile(path.join(assetsDir, 'icon.ico'), icoBuffer)
  await fs.writeFile(path.join(buildDir, 'icon.ico'), icoBuffer)

  const icnsBuffer = png2icons.createICNS(baseBuffer, png2icons.BICUBIC2, 0)
  if (!icnsBuffer) throw new Error('Failed to generate icon.icns')
  await fs.writeFile(path.join(assetsDir, 'icon.icns'), icnsBuffer)
  await fs.writeFile(path.join(buildDir, 'icon.icns'), icnsBuffer)

  console.log('Generated minimal SVG-backed assets/icon.png, .ico, .icns, and build/* icons.')
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
