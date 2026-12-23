// 生成 PWA 图标（无第三方依赖，直接栅格化 + 手写 PNG 编码）
import { deflateSync } from 'node:zlib'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = resolve(fileURLToPath(new URL('../public/icons/', import.meta.url)))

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
  constructor(size) {
    this.size = size
    this.data = Buffer.alloc(size * size * 4)
    for (let i = 0; i < size * size; i += 1) {
      this.data[i * 4] = BG[0]
      this.data[i * 4 + 1] = BG[1]
      this.data[i * 4 + 2] = BG[2]
      this.data[i * 4 + 3] = 255
    }
  }

  set(x, y, [r, g, b, a]) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return
    const i = (y * this.size + x) * 4
    const alpha = a / 255
    this.data[i] = Math.round(this.data[i] * (1 - alpha) + r * alpha)
    this.data[i + 1] = Math.round(this.data[i + 1] * (1 - alpha) + g * alpha)
    this.data[i + 2] = Math.round(this.data[i + 2] * (1 - alpha) + b * alpha)
    this.data[i + 3] = 255
  }

  circle(cx, cy, r, color) {
    const s = this.size
    const [x0, y0, x1, y1] = [
      Math.floor((cx - r) * s),
      Math.floor((cy - r) * s),
      Math.ceil((cx + r) * s),
      Math.ceil((cy + r) * s),
    ]
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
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
        const x0 = Math.round(xs[i] * s)
        const x1 = Math.round(xs[i + 1] * s)
        for (let x = x0; x < x1; x += 1) this.set(x, y, color)
      }
    }
  }

  downsample(factor) {
    const out = Buffer.alloc((this.size / factor) ** 2 * 4)
    const n = this.size / factor
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        let r = 0
        let g = 0
        let b = 0
        for (let dy = 0; dy < factor; dy += 1) {
          for (let dx = 0; dx < factor; dx += 1) {
            const i = ((y * factor + dy) * this.size + x * factor + dx) * 4
            r += this.data[i]
            g += this.data[i + 1]
            b += this.data[i + 2]
          }
        }
        const o = (y * n + x) * 4
        const total = factor * factor
        out[o] = Math.round(r / total)
        out[o + 1] = Math.round(g / total)
        out[o + 2] = Math.round(b / total)
        out[o + 3] = 255
      }
    }
    return out
  }
}

const SS = 4
const size = 512 * SS
const canvas = new Canvas(size)

// 背景圆角（保持满版为 maskable 安全区留白）
canvas.circle(0.5, 0.5, 0.5, BG)
// 暖色太阳作为衬底
canvas.circle(0.5, 0.52, 0.27, SAND)
canvas.circle(0.5, 0.52, 0.23, OLIVE)

// 衣服轮廓
const tee = [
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
canvas.polygon(tee, INK)
// 领口
canvas.circle(0.5, 0.225, 0.062, OLIVE)
canvas.circle(0.5, 0.215, 0.05, BG)

const big = canvas.downsample(SS)

await mkdir(OUT, { recursive: true })
for (const target of [512, 192, 180]) {
  const pixels =
    target === 512
      ? big
      : (() => {
          const c = new Canvas(512)
          c.data = Buffer.from(big)
          const f = 512 / target
          const out = Buffer.alloc(target * target * 4)
          for (let y = 0; y < target; y += 1) {
            for (let x = 0; x < target; x += 1) {
              let r = 0
              let g = 0
              let b = 0
              let count = 0
              for (let dy = 0; dy < f; dy += 1) {
                for (let dx = 0; dx < f; dx += 1) {
                  const sy = Math.floor(y * f + dy)
                  const sx = Math.floor(x * f + dx)
                  if (sy >= 512 || sx >= 512) continue
                  const i = (sy * 512 + sx) * 4
                  r += c.data[i]
                  g += c.data[i + 1]
                  b += c.data[i + 2]
                  count += 1
                }
              }
              const o = (y * target + x) * 4
              out[o] = Math.round(r / count)
              out[o + 1] = Math.round(g / count)
              out[o + 2] = Math.round(b / count)
              out[o + 3] = 255
            }
          }
          return out
        })()
  await writeFile(join(OUT, `icon-${target}.png`), encodePng(target, target, pixels))
}

console.log('图标已生成：public/icons/icon-{512,192,180}.png')
