// 生成 Android 启动图标与启动页（无第三方依赖，手写 PNG 编码）
import { deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RES = resolve(fileURLToPath(new URL('../android/app/src/main/res/', import.meta.url)))

const BG = [245, 241, 232, 255]
const INK = [32, 36, 31, 255]
const OLIVE = [126, 137, 104, 255]
const SAND = [223, 224, 205, 255]

function crc32(buf) {
  let c
  const table = crc32.table || (crc32.table = [])
  if (!table.length) {
    for (let n = 0; n < 256; n += 1) {
      c = n
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      table[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i += 1) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

class Canvas {
  constructor(size, background) {
    this.size = size
    this.data = Buffer.alloc(size * size * 4)
    if (background) {
      for (let i = 0; i < size * size; i += 1) {
        this.data[i * 4] = background[0]
        this.data[i * 4 + 1] = background[1]
        this.data[i * 4 + 2] = background[2]
        this.data[i * 4 + 3] = background[3]
      }
    }
  }

  set(x, y, [r, g, b, a]) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return
    const i = (y * this.size + x) * 4
    const srcA = a / 255
    const dstA = this.data[i + 3] / 255
    const outA = srcA + dstA * (1 - srcA)
    if (outA <= 0) return
    this.data[i] = Math.round((r * srcA + this.data[i] * dstA * (1 - srcA)) / outA)
    this.data[i + 1] = Math.round((g * srcA + this.data[i + 1] * dstA * (1 - srcA)) / outA)
    this.data[i + 2] = Math.round((b * srcA + this.data[i + 2] * dstA * (1 - srcA)) / outA)
    this.data[i + 3] = Math.round(outA * 255)
  }

  circle(cx, cy, r, color) {
    const s = this.size
    for (let y = Math.floor((cy - r) * s); y <= Math.ceil((cy + r) * s); y += 1) {
      for (let x = Math.floor((cx - r) * s); x <= Math.ceil((cx + r) * s); x += 1) {
        const dx = (x + 0.5) / s - cx
        const dy = (y + 0.5) / s - cy
        if (dx * dx + dy * dy <= r * r) this.set(x, y, color)
      }
    }
  }

  polygon(points, color) {
    const s = this.size
    const ys = points.map((p) => p[1] * s)
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) {
      const cy = (y + 0.5) / s
      const xs = []
      for (let i = 0; i < points.length; i += 1) {
        const [ax, ay] = points[i]
        const [bx, by] = points[(i + 1) % points.length]
        if (ay === by) continue
        if ((cy >= ay && cy < by) || (cy >= by && cy < ay)) {
          xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax))
        }
      }
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.round(xs[i] * s); x < Math.round(xs[i + 1] * s); x += 1) {
          this.set(x, y, color)
        }
      }
    }
  }

  downsample(factor) {
    const n = this.size / factor
    const out = Buffer.alloc(n * n * 4)
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        let r = 0
        let g = 0
        let b = 0
        let a = 0
        for (let dy = 0; dy < factor; dy += 1) {
          for (let dx = 0; dx < factor; dx += 1) {
            const i = ((y * factor + dy) * this.size + x * factor + dx) * 4
            const alpha = this.data[i + 3] / 255
            r += this.data[i] * alpha
            g += this.data[i + 1] * alpha
            b += this.data[i + 2] * alpha
            a += alpha
          }
        }
        const o = (y * n + x) * 4
        if (a <= 0) continue
        out[o] = Math.round(r / a)
        out[o + 1] = Math.round(g / a)
        out[o + 2] = Math.round(b / a)
        out[o + 3] = Math.round((a / (factor * factor)) * 255)
      }
    }
    return out
  }
}

const TEE = [
  [0.335, 0.265],
  [0.425, 0.225],
  [0.575, 0.225],
  [0.665, 0.265],
  [0.775, 0.375],
  [0.695, 0.465],
  [0.645, 0.425],
  [0.645, 0.775],
  [0.355, 0.775],
  [0.355, 0.425],
  [0.305, 0.465],
  [0.225, 0.375],
]

function drawLogo(canvas, { cx = 0.5, cy = 0.52, r = 0.23 } = {}) {
  const scale = (r / 0.23) * 1
  const map = ([x, y]) => [cx + (x - 0.5) * scale, cy + (y - 0.52) * scale]
  canvas.circle(cx, cy, r * 1.16, SAND)
  canvas.circle(cx, cy, r, OLIVE)
  canvas.polygon(TEE.map(map), INK)
  canvas.circle(cx, cy - 0.305 * scale, 0.062 * scale, OLIVE)
  canvas.circle(cx, cy - 0.315 * scale, 0.05 * scale, BG)
}

const SS = 4

function renderIcon(size, { transparent = false, logoR = 0.25 } = {}) {
  const canvas = new Canvas(size * SS, transparent ? null : BG)
  drawLogo(canvas, { r: logoR })
  return canvas.downsample(SS)
}

function roundMask(rgba, size) {
  const out = Buffer.from(rgba)
  const r = size / 2
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - r
      const dy = y + 0.5 - r
      if (dx * dx + dy * dy > r * r && Math.abs(Math.hypot(dx, dy) - r) > 1) {
        out[(y * size + x) * 4 + 3] = 0
      }
    }
  }
  return out
}

const DENSITIES = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192],
]

for (const [density, size] of DENSITIES) {
  const dir = join(RES, `mipmap-${density}`)
  const icon = renderIcon(size)
  writeFileSync(join(dir, 'ic_launcher.png'), encodePng(size, size, icon))
  writeFileSync(join(dir, 'ic_launcher_round.png'), encodePng(size, size, roundMask(icon, size)))
  const fgSize = Math.round((size * 108) / 48)
  const fg = renderIcon(fgSize, { transparent: true, logoR: 0.2 })
  writeFileSync(join(dir, 'ic_launcher_foreground.png'), encodePng(fgSize, fgSize, fg))
}

/** 启动页：纯色纸底 + 居中的圆形 Logo */
function renderSplash(width, height) {
  const side = Math.min(width, height)
  const logo = new Canvas(side * SS, null)
  drawLogo(logo, { cx: 0.5, cy: 0.5, r: 0.13 })
  const square = logo.downsample(SS)
  const out = Buffer.alloc(width * height * 4)
  const offsetY = Math.round((height - side) / 2)
  const offsetX = Math.round((width - side) / 2)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4
      out[o] = BG[0]
      out[o + 1] = BG[1]
      out[o + 2] = BG[2]
      out[o + 3] = 255
      const sy = y - offsetY
      const sx = x - offsetX
      if (sy < 0 || sx < 0 || sy >= side || sx >= side) continue
      const i = (sy * side + sx) * 4
      const alpha = square[i + 3] / 255
      if (alpha <= 0) continue
      out[o] = Math.round(square[i] * alpha + out[o] * (1 - alpha))
      out[o + 1] = Math.round(square[i + 1] * alpha + out[o + 1] * (1 - alpha))
      out[o + 2] = Math.round(square[i + 2] * alpha + out[o + 2] * (1 - alpha))
    }
  }
  return encodePng(width, height, out)
}

const SPLASHES = [
  ['drawable', 480, 320],
  ['drawable-port-mdpi', 320, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600],
  ['drawable-port-xxxhdpi', 1280, 1920],
  ['drawable-land-mdpi', 480, 320],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960],
  ['drawable-land-xxxhdpi', 1920, 1280],
]
for (const [dir, width, height] of SPLASHES) {
  writeFileSync(join(RES, dir, 'splash.png'), renderSplash(width, height))
}

// 自适应图标底色与启动页主题色统一为纸色
const background = join(RES, 'values/ic_launcher_background.xml')
const bgXml = readFileSync(background, 'utf8').replace(/#[0-9A-Fa-f]{6}/, '#F4EFE5')
writeFileSync(background, bgXml)

console.log('Android 图标与启动页已生成')
