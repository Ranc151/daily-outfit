import { Capacitor, CapacitorHttp } from '@capacitor/core'

export const isNativeApp = (): boolean => Capacitor.isNativePlatform()

interface NativeHttpOptions {
  headers?: Record<string, string>
  timeoutMs?: number
}

/**
 * 统一的 JSON POST：
 * - APK 内走 CapacitorHttp，绕过 WebView 跨域；
 * - 浏览器内用 fetch，服务端未开 CORS 时会失败并触发降级。
 */
export async function postJson<T = unknown>(
  url: string,
  body: unknown,
  options: NativeHttpOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 12_000
  const headers = { 'content-type': 'application/json', ...(options.headers ?? {}) }

  if (isNativeApp()) {
    const response = await CapacitorHttp.post({
      url,
      headers,
      data: body,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    })
    const data =
      typeof response.data === 'string' ? safeParse(response.data) : response.data
    if (response.status >= 400) {
      const message =
        (data as { error?: { message?: string }; message?: string } | null)?.error?.message ||
        (data as { message?: string } | null)?.message ||
        `接口返回 ${response.status}`
      throw new Error(message)
    }
    return data as T
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const data = (await response.json().catch(() => null)) as
      | { error?: { message?: string }; message?: string }
      | null
    if (!response.ok) {
      throw new Error(data?.error?.message || data?.message || `接口返回 ${response.status}`)
    }
    return data as T
  } finally {
    clearTimeout(timer)
  }
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
