import { toRaw } from 'vue'

/**
 * 把 Vue 的响应式代理还原成可被 IndexedDB 结构化克隆的普通对象。
 * Blob / Date / 数组等按原样保留，避免图片被 JSON 化。
 */
export function toPlain<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (value instanceof Blob || value instanceof Date || value instanceof ArrayBuffer) return value
  if (Array.isArray(value)) return value.map((entry) => toPlain(entry)) as unknown as T
  const raw = toRaw(value as object) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(raw)) {
    out[key] = toPlain(raw[key])
  }
  return out as T
}
