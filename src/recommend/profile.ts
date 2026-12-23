import { addDays, daysBetween } from '../domain/catalog'
import type { Feedback, Material, Outfit, PreferenceProfile, WardrobeItem } from '../domain/models'
import type { EngineHistory, EngineItem, EngineProfile, RecentOutfit } from './types'

export function toEngineItem(item: WardrobeItem, date: string): EngineItem {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    subcategory: item.subcategory,
    warmth: item.warmth,
    materials: item.materials,
    colors: item.colors,
    pattern: item.pattern,
    seasons: item.seasons,
    formality: item.formality,
    waterResistance: item.waterResistance,
    windproof: item.windproof,
    length: item.length,
    fit: item.fit,
    status: item.status,
    wearCount14d: countWears(item, date),
    lastWornAt: item.wearStats.lastWornAt,
    attributeConfidence: item.attributeConfidence,
    inferred: item.inferred,
  }
}

export function countWears(item: WardrobeItem, date: string): number {
  if (!item.wearStats.lastWornAt) return 0
  const diff = daysBetween(item.wearStats.lastWornAt, date)
  return diff <= 14 && diff >= 0 ? Math.max(item.wearStats.count14d, 1) : 0
}

export function signatureOfOutfit(outfit: Outfit): string {
  return outfit.items
    .map((i) => i.itemId)
    .sort()
    .join('|')
}

/** 连续两次同向冷暖反馈 → 个人温度偏移 ±0.5°C，上限 ±2°C */
export function deriveTempBias(baseBias: number, feedbacks: Feedback[], today: string): number {
  const recent = feedbacks
    .filter(
      (f) =>
        (f.type === 'cold' || f.type === 'hot') &&
        Math.abs(daysBetween(f.date, today)) <= 14,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (!recent.length) return clampBias(baseBias)
  const first = recent[0].type
  let streak = 0
  for (const f of recent) {
    if (f.type === first) streak += 1
    else break
  }
  const steps = Math.floor(streak / 2)
  const offset = first === 'cold' ? steps * 0.5 : -steps * 0.5
  return clampBias(baseBias + offset)
}

function clampBias(value: number): number {
  return Math.round(Math.min(2, Math.max(-2, value)) * 10) / 10
}

export function deriveProfile(
  base: PreferenceProfile,
  feedbacks: Feedback[],
  wardrobe: WardrobeItem[],
  today: string,
): EngineProfile {
  const penalties: Record<string, number> = {}
  const negativeTypes = new Set(['color', 'uncomfortable', 'unwanted'])
  const negativeCount = new Map<string, number>()
  for (const f of feedbacks) {
    if (!f.itemId || !negativeTypes.has(f.type)) continue
    if (Math.abs(daysBetween(f.date, today)) > 30) continue
    negativeCount.set(f.itemId, (negativeCount.get(f.itemId) ?? 0) + 1)
  }
  for (const [itemId, count] of negativeCount) {
    if (count >= 2) penalties[itemId] = -0.3
  }

  const recentNegative = new Set<string>()
  for (const f of feedbacks) {
    if (!f.itemId || !negativeTypes.has(f.type)) continue
    if (Math.abs(daysBetween(f.date, today)) <= 7) recentNegative.add(f.itemId)
  }
  const avoidItemIds = Array.from(new Set([...base.avoidItemIds, ...recentNegative]))

  const likeCount = new Map<string, number>()
  for (const f of feedbacks) {
    if (f.type === 'like' && f.itemId) likeCount.set(f.itemId, (likeCount.get(f.itemId) ?? 0) + 1)
  }
  const likedItemIds = [...likeCount.entries()].filter(([, n]) => n >= 3).map(([id]) => id)

  const learnedColors: string[] = []
  for (const item of wardrobe) {
    if (!likeCount.has(item.id)) continue
    for (const color of item.colors.slice(0, 1)) {
      if (!learnedColors.includes(color.name)) learnedColors.push(color.name)
    }
  }
  const favoriteColors = Array.from(new Set([...base.favoriteColors, ...learnedColors])).slice(0, 6)

  const learnedMaterials: Material[] = []
  for (const item of wardrobe) {
    if (!likeCount.has(item.id)) continue
    for (const material of item.materials) {
      if (!learnedMaterials.includes(material)) learnedMaterials.push(material)
    }
  }

  return {
    tempBias: deriveTempBias(base.tempBias, feedbacks, today),
    favoriteColors,
    favoriteMaterials: Array.from(new Set([...base.favoriteMaterials, ...learnedMaterials])).slice(
      0,
      6,
    ),
    avoidColors: base.avoidColors,
    avoidMaterials: base.avoidMaterials,
    avoidItemIds,
    itemPenalties: penalties,
    likedItemIds,
  }
}

export function deriveHistory(outfits: Outfit[], feedbacks: Feedback[], today: string): EngineHistory {
  const worn = outfits.filter((o) => o.status === 'accepted' || o.status === 'worn')
  const recent: RecentOutfit[] = worn
    .filter((o) => daysBetween(o.date, today) >= 0 && daysBetween(o.date, today) <= 7)
    .map((o) => ({ date: o.date, signature: signatureOfOutfit(o), status: o.status }))
  const yesterday = addDays(today, -1)
  const yesterdayOutfit = worn.find(
    (o) => o.date === yesterday && o.slot === 'primary',
  )
  const yesterdayTopId =
    yesterdayOutfit?.items.find((i) => i.slotRole === 'top')?.itemId ?? null
  const last14 = feedbacks.filter((f) => Math.abs(daysBetween(f.date, today)) <= 14)
  const dismissedSignatures = outfits
    .filter(
      (o) =>
        o.status === 'dismissed' &&
        daysBetween(o.date, today) >= 0 &&
        daysBetween(o.date, today) <= 7,
    )
    .map((o) => signatureOfOutfit(o))
  return {
    recentOutfits: recent,
    dismissedSignatures,
    yesterdayTopId,
    coldFeedbackCount: last14.filter((f) => f.type === 'cold').length,
    hotFeedbackCount: last14.filter((f) => f.type === 'hot').length,
  }
}
