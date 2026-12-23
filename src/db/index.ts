import Dexie, { type Table } from 'dexie'
import { toPlain } from './serialize'
import type {
  CachedWeather,
  DayState,
  Feedback,
  LlmConfig,
  Outfit,
  PreferenceProfile,
  WardrobeItem,
} from '../domain/models'

export interface MetaEntry {
  key: string
  value: string
}

export class OutfitDatabase extends Dexie {
  items!: Table<WardrobeItem, string>
  outfits!: Table<Outfit, string>
  feedbacks!: Table<Feedback, string>
  profile!: Table<PreferenceProfile, string>
  days!: Table<DayState, string>
  weather!: Table<CachedWeather, string>
  meta!: Table<MetaEntry, string>

  constructor() {
    super('daily-outfit')
    this.version(1).stores({
      items: 'id, category, status, updatedAt',
      outfits: 'id, date, status, [date+slot]',
      feedbacks: 'id, date, outfitId, itemId, type',
      profile: 'id',
      days: 'date',
      weather: 'key, cityId, date, fetchedAt',
      meta: 'key',
    })
  }
}

export const db = new OutfitDatabase()

export const DEFAULT_CITIES = [
  { id: 'home', name: '杭州', label: '家', lat: 30.29, lon: 120.16 },
  { id: 'work', name: '上海', label: '公司', lat: 31.23, lon: 121.47 },
]

export async function ensureProfile(): Promise<PreferenceProfile> {
  const existing = await db.profile.get('default')
  if (existing) return existing
  const now = new Date().toISOString()
  const profile: PreferenceProfile = {
    id: 'default',
    cities: DEFAULT_CITIES.map((c) => ({ ...c })),
    activeCityId: 'home',
    defaultTransport: 'transit',
    defaultOccasion: 'workday',
    tempBias: 0,
    favoriteColors: ['藏青', '燕麦'],
    favoriteMaterials: ['wool', 'cotton'],
    avoidColors: [],
    avoidMaterials: [],
    avoidItemIds: [],
    createdAt: now,
    updatedAt: now,
  }
  await db.profile.put(toPlain(profile))
  return profile
}

export async function updateProfile(patch: Partial<PreferenceProfile>): Promise<PreferenceProfile> {
  const current = await ensureProfile()
  const next = { ...current, ...patch, id: 'default' as const, updatedAt: new Date().toISOString() }
  await db.profile.put(toPlain(next))
  return next
}

export async function getDayState(date: string): Promise<DayState> {
  const existing = await db.days.get(date)
  if (existing) return existing
  const profile = await ensureProfile()
  return {
    date,
    transport: profile.defaultTransport,
    occasion: profile.defaultOccasion,
    cityOverride: null,
    lockedItemIds: [],
    wAdjust: 0,
    formalityAdjust: 0,
    activeOutfitId: null,
    acceptedAt: null,
    wardrobeStamp: '',
    generatedAt: null,
  }
}

export async function saveDayState(state: DayState): Promise<void> {
  await db.days.put(toPlain(state))
}

export async function listItems(): Promise<WardrobeItem[]> {
  return db.items.toArray()
}

export async function saveItem(item: WardrobeItem): Promise<void> {
  await db.items.put(toPlain(item))
}

export async function deleteItem(id: string): Promise<void> {
  await db.items.delete(id)
  await db.feedbacks.where('itemId').equals(id).delete()
}

export async function getItem(id: string): Promise<WardrobeItem | undefined> {
  return db.items.get(id)
}

export async function listOutfits(date: string): Promise<Outfit[]> {
  return db.outfits.where('date').equals(date).toArray()
}

/** 重新生成时替换当天的展示结果，已采纳的记录保留 */
export async function replaceDayOutfits(date: string, outfits: Outfit[]): Promise<void> {
  const existing = await db.outfits.where('date').equals(date).toArray()
  const keep = existing.filter((o) => o.status === 'accepted' || o.status === 'worn')
  const remove = existing.filter((o) => !keep.includes(o))
  await db.outfits.bulkDelete(remove.map((o) => o.id))
  await db.outfits.bulkPut(toPlain(outfits))
}

export async function saveOutfit(outfit: Outfit): Promise<void> {
  await db.outfits.put(toPlain(outfit))
}

export async function listRecentOutfits(days = 14): Promise<Outfit[]> {
  const all = await db.outfits.toArray()
  const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
  return all.filter((o) => o.date >= cutoff)
}

export async function listAllOutfits(): Promise<Outfit[]> {
  return db.outfits.toArray()
}

export async function listFeedbacks(): Promise<Feedback[]> {
  return db.feedbacks.toArray()
}

export async function addFeedback(feedback: Feedback): Promise<void> {
  await db.feedbacks.put(toPlain(feedback))
}

/** 日期切换后把已采纳的搭配结算为 worn，并更新单品穿着统计 */
export async function settleWorn(today: string): Promise<void> {
  const accepted = await db.outfits.where('status').equals('accepted').toArray()
  const due = accepted.filter((o) => o.date < today)
  if (due.length) {
    await db.outfits.bulkPut(toPlain(due.map((o) => ({ ...o, status: 'worn' as const }))))
  }
  const worn = (await listAllOutfits()).filter((o) => o.status === 'worn' || o.status === 'accepted')
  const items = await db.items.toArray()
  const cutoff = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10)
  const updates: WardrobeItem[] = []
  for (const item of items) {
    const related = worn.filter((o) => o.items.some((i) => i.itemId === item.id))
    if (!related.length) continue
    const dates = related.map((o) => o.date).sort()
    const count14d = related.filter((o) => o.date >= cutoff).length
    const lastWornAt = dates[dates.length - 1] ?? null
    if (
      item.wearStats.lastWornAt === lastWornAt &&
      item.wearStats.count === related.length &&
      item.wearStats.count14d === count14d
    ) {
      continue
    }
    updates.push({
      ...item,
      wearStats: { count: related.length, lastWornAt, count14d },
    })
  }
  if (updates.length) await db.items.bulkPut(toPlain(updates))
}

const LLM_CONFIG_KEY = 'llm-config'

export function defaultLlmConfig(): LlmConfig {
  return { enabled: false, baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini' }
}

/** 大模型配置存在 meta 表，导出备份时不包含，Key 只留在本机 */
export async function getLlmConfig(): Promise<LlmConfig> {
  const row = await db.meta.get(LLM_CONFIG_KEY)
  if (!row) return defaultLlmConfig()
  try {
    const parsed = JSON.parse(row.value) as Partial<LlmConfig>
    return { ...defaultLlmConfig(), ...parsed }
  } catch {
    return defaultLlmConfig()
  }
}

export async function saveLlmConfig(config: LlmConfig): Promise<void> {
  await db.meta.put(toPlain({ key: LLM_CONFIG_KEY, value: JSON.stringify(config) }))
}

export async function getWeatherCacheForCity(cityId: string, date: string): Promise<CachedWeather | undefined> {  const rows = await db.weather.where('cityId').equals(cityId).toArray()
  return rows
    .filter((r) => r.date === date)
    .sort((a, b) => b.fetchedAt - a.fetchedAt)[0]
}

export async function saveWeatherCache(entry: CachedWeather): Promise<void> {
  await db.weather.put(entry)
  const rows = await db.weather.where('cityId').equals(entry.cityId).toArray()
  const stale = rows.filter((r) => Date.now() - r.fetchedAt > 7 * 86400000)
  if (stale.length) await db.weather.bulkDelete(stale.map((r) => r.key))
}

export async function clearAllData(): Promise<void> {
  await Promise.all([
    db.items.clear(),
    db.outfits.clear(),
    db.feedbacks.clear(),
    db.profile.clear(),
    db.days.clear(),
    db.weather.clear(),
    db.meta.clear(),
  ])
  await ensureProfile()
}

export async function estimateStorage(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null
  const estimate = await navigator.storage.estimate()
  return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 }
}
