import { classifyColor } from '../domain/catalog'
import type { ColorInfo } from '../domain/models'

export interface ProcessedPhoto {
  blob: Blob
  url: string
  color: ColorInfo
  width: number
  height: number
  /** 压缩失败时为 true，界面提示「重新处理」而不是阻塞保存 */
  fallback: boolean
}

const MAX_EDGE = 1024
const QUALITY = 0.82
const SAMPLE_EDGE = 32

async function loadSource(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
}> {
  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file)
    return { source: bitmap, width: bitmap.width, height: bitmap.height }
  }
  const url = URL.createObjectURL(file)
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('图片读取失败'))
    el.src = url
  })
  return { source: img, width: img.naturalWidth, height: img.naturalHeight }
}

function extractColor(source: HTMLCanvasElement): ColorInfo {
  const canvas = document.createElement('canvas')
  canvas.width = SAMPLE_EDGE
  canvas.height = SAMPLE_EDGE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return classifyColor(0, 0, 50)
  ctx.drawImage(source, 0, 0, SAMPLE_EDGE, SAMPLE_EDGE)
  const { data } = ctx.getImageData(0, 0, SAMPLE_EDGE, SAMPLE_EDGE)
  const buckets = new Map<number, { count: number; h: number; s: number; l: number; weight: number }>()
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    if (data[i + 3] < 200) continue
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const l = (max + min) / 2
    const d = max - min
    // 跳过接近纯白的背景与死黑阴影
    if (l > 0.9 && d < 0.06) continue
    if (l < 0.06) continue
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
    let h = 0
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6
      else if (max === g) h = (b - r) / d + 2
      else h = (r - g) / d + 4
      h = (h * 60 + 360) % 360
    }
    const bucket = s < 0.12 ? (l > 0.6 ? 100 : 101) : Math.floor(h / 30)
    const prev = buckets.get(bucket) ?? { count: 0, h: 0, s: 0, l: 0, weight: 0 }
    const weight = 1 + s * 1.5
    buckets.set(bucket, {
      count: prev.count + 1,
      h: prev.h + h * weight,
      s: prev.s + s * weight,
      l: prev.l + l * weight,
      weight: prev.weight + weight,
    })
  }
  if (!buckets.size) return classifyColor(0, 0, 50)
  const best = [...buckets.values()].sort((a, b) => b.count - a.count)[0]
  return classifyColor(best.h / best.weight, (best.s / best.weight) * 100, (best.l / best.weight) * 100)
}

/** 客户端压缩到长边 1024 并居中裁成方形，同时抽取主色 */
export async function processPhoto(file: File): Promise<ProcessedPhoto> {
  const url = URL.createObjectURL(file)
  try {
    const { source, width, height } = await loadSource(file)
    const side = Math.min(width, height)
    const target = Math.min(MAX_EDGE, side)
    const sx = (width - side) / 2
    const sy = (height - side) / 2

    const canvas = document.createElement('canvas')
    canvas.width = target
    canvas.height = target
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建画布')
    ctx.fillStyle = '#f5f1e8'
    ctx.fillRect(0, 0, target, target)
    ctx.drawImage(source, sx, sy, side, side, 0, 0, target, target)
    if ('close' in source && typeof source.close === 'function') source.close()

    const color = extractColor(canvas)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', QUALITY),
    )
    if (!blob) throw new Error('压缩失败')
    return { blob, url, color, width: target, height: target, fallback: false }
  } catch {
    return {
      blob: file,
      url,
      color: classifyColor(0, 0, 50),
      width: 0,
      height: 0,
      fallback: true,
    }
  }
}
