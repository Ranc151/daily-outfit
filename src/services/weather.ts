import { getWeatherCacheForCity, saveWeatherCache } from '../db'
import { todayString } from '../domain/catalog'
import type { SavedCity, WeatherSnapshot } from '../domain/models'
import { isNativeApp } from './http'
import { fetchNativeWeather, searchNativeCities } from './weatherNative'

export interface WeatherResult {
  snapshot: WeatherSnapshot
  /** 数据不是刚取的，但仍可参考（≤6 小时） */
  stale: boolean
  /** 完全降级为季节性估算 */
  degraded: boolean
  error: string | null
  fetchedAt: number
}

interface ApiWeather extends Omit<WeatherSnapshot, 'fetchedAt'> {
  fetchedAt: string
}

const FRESH_MS = 60 * 60 * 1000
const MAX_STALE_MS = 6 * 60 * 60 * 1000

/** 无实时天气时按月份给出粗略的季节常态，标注为降级 */
const SEASON_NORM: Record<number, { am: number; pm: number; max: number; min: number }> = {
  1: { am: 4, pm: 8, max: 9, min: 1 },
  2: { am: 5, pm: 10, max: 11, min: 2 },
  3: { am: 10, pm: 15, max: 16, min: 7 },
  4: { am: 15, pm: 21, max: 22, min: 12 },
  5: { am: 20, pm: 26, max: 27, min: 17 },
  6: { am: 24, pm: 29, max: 30, min: 21 },
  7: { am: 27, pm: 33, max: 34, min: 25 },
  8: { am: 27, pm: 33, max: 34, min: 25 },
  9: { am: 23, pm: 28, max: 29, min: 20 },
  10: { am: 17, pm: 22, max: 23, min: 14 },
  11: { am: 11, pm: 16, max: 17, min: 8 },
  12: { am: 5, pm: 9, max: 10, min: 2 },
}

export function seasonalSnapshot(city: SavedCity, date: string): WeatherSnapshot {
  const month = Number(date.slice(5, 7))
  const norm = SEASON_NORM[month] ?? SEASON_NORM[1]
  return {
    city: city.name,
    date,
    latitude: city.lat,
    longitude: city.lon,
    apparentTempAm: norm.am,
    apparentTempPm: norm.pm,
    tempMax: norm.max,
    tempMin: norm.min,
    precipProbability: 0,
    precipSum: 0,
    windSpeed: 8,
    windLevel: 2,
    windGust: 4,
    uvIndex: 3,
    humidity: 60,
    weatherCode: 'cloudy',
    weatherText: '多云',
    sunrise: null,
    sunset: null,
    fetchedAt: new Date().toISOString(),
    source: 'season-norm',
  }
}

export async function loadWeather(city: SavedCity, date: string, force = false): Promise<WeatherResult> {
  const cached = await getWeatherCacheForCity(city.id, date)
  const now = Date.now()
  if (!force && cached && now - cached.fetchedAt < FRESH_MS) {
    return {
      snapshot: cached.snapshot,
      stale: false,
      degraded: false,
      error: null,
      fetchedAt: cached.fetchedAt,
    }
  }

  if (navigator.onLine) {
    try {
      let snapshot: WeatherSnapshot
      if (isNativeApp()) {
        snapshot = await fetchNativeWeather(city, date)
      } else {
        const params = new URLSearchParams({
          lat: String(city.lat),
          lon: String(city.lon),
          date,
          name: city.name,
        })
        const response = await fetch(`/api/weather?${params.toString()}`, {
          signal: AbortSignal.timeout(10_000),
        })
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null
          throw new Error(payload?.error || `天气接口 ${response.status}`)
        }
        const data = (await response.json()) as ApiWeather
        snapshot = { ...data, fetchedAt: data.fetchedAt ?? new Date().toISOString() }
      }
      await saveWeatherCache({
        key: `${city.id}:${date}:${snapshot.fetchedAt.slice(0, 13)}`,
        cityId: city.id,
        date,
        snapshot,
        fetchedAt: now,
      })
      return { snapshot, stale: false, degraded: false, error: null, fetchedAt: now }
    } catch (error) {
      if (cached && now - cached.fetchedAt <= MAX_STALE_MS) {
        return {
          snapshot: cached.snapshot,
          stale: true,
          degraded: false,
          error: error instanceof Error ? error.message : '天气获取失败',
          fetchedAt: cached.fetchedAt,
        }
      }
      return {
        snapshot: seasonalSnapshot(city, date),
        stale: true,
        degraded: true,
        error: error instanceof Error ? error.message : '天气获取失败',
        fetchedAt: now,
      }
    }
  }

  if (cached && now - cached.fetchedAt <= MAX_STALE_MS) {
    return {
      snapshot: cached.snapshot,
      stale: true,
      degraded: false,
      error: '当前离线，使用缓存天气',
      fetchedAt: cached.fetchedAt,
    }
  }
  return {
    snapshot: cached?.snapshot ?? seasonalSnapshot(city, date),
    stale: true,
    degraded: !cached,
    error: '当前离线，仅按季节与偏好推荐',
    fetchedAt: cached?.fetchedAt ?? now,
  }
}

export interface CitySearchResult {
  name: string
  admin1: string
  country: string
  label: string
  latitude: number
  longitude: number
}

export async function searchCities(query: string): Promise<CitySearchResult[]> {
  const q = query.trim()
  if (!q) return []
  if (isNativeApp()) {
    const results = await searchNativeCities(q)
    const seen = new Set<string>()
    return results
      .filter((result) => {
        const key = `${result.name}|${result.admin1}|${result.country}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((result) => ({
        ...result,
        label: [result.name, result.admin1, result.country].filter(Boolean).join(' · '),
      }))
  }
  const response = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, {
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error('城市搜索失败，检查天气代理是否启动')
  const data = (await response.json()) as { results: CitySearchResult[] }
  const seen = new Set<string>()
  return (data.results ?? []).filter((result) => {
    const key = `${result.name}|${result.admin1}|${result.country}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function relativeTime(from: number): string {
  const diff = Date.now() - from
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return '刚刚更新'
  if (minutes < 60) return `${minutes} 分钟前更新`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} 小时前更新`
  return `${Math.round(hours / 24)} 天前更新`
}

export function todayForCity(): string {
  return todayString()
}
