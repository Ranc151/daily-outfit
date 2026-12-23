import { CapacitorHttp } from '@capacitor/core'
import { DAILY_FIELDS, HOURLY_FIELDS, mapWeather } from '../../shared/weather-map.mjs'
import type { WeatherSnapshot } from '../domain/models'

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search'

interface NativeCity {
  name: string
  admin1?: string
  country?: string
  latitude: number
  longitude: number
}

export interface NativeCityResult {
  name: string
  admin1: string
  country: string
  latitude: number
  longitude: number
}

function parseData(data: unknown): Record<string, unknown> {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as Record<string, unknown>
    } catch {
      throw new Error('天气接口返回的不是有效 JSON')
    }
  }
  return (data ?? {}) as Record<string, unknown>
}

/** APK 内直连 Open-Meteo：用 CapacitorHttp 绕开 WebView 的跨域限制 */
export async function fetchNativeWeather(
  city: { name: string; lat: number; lon: number },
  date: string,
  timeoutMs = 12_000,
): Promise<WeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
    timezone: 'auto',
    forecast_days: '4',
    daily: DAILY_FIELDS.join(','),
    hourly: HOURLY_FIELDS.join(','),
  })
  const response = await CapacitorHttp.get({
    url: `${FORECAST_URL}?${params.toString()}`,
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
  })
  if (response.status >= 400) throw new Error(`天气接口 ${response.status}`)
  const mapped = mapWeather(parseData(response.data), { date, name: city.name })
  return {
    ...mapped,
    latitude: city.lat,
    longitude: city.lon,
    fetchedAt: new Date().toISOString(),
    source: 'open-meteo-native',
  } as WeatherSnapshot
}

export async function searchNativeCities(
  query: string,
  timeoutMs = 10_000,
): Promise<NativeCityResult[]> {
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(query)}&count=8&language=zh&format=json`
  const response = await CapacitorHttp.get({
    url,
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
  })
  if (response.status >= 400) throw new Error('城市搜索失败')
  const data = parseData(response.data)
  const results = Array.isArray(data.results) ? (data.results as NativeCity[]) : []
  return results.map((item) => ({
    name: item.name,
    admin1: item.admin1 ?? '',
    country: item.country ?? '',
    latitude: Math.round(item.latitude * 100) / 100,
    longitude: Math.round(item.longitude * 100) / 100,
  }))
}
