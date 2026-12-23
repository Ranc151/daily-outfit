import { daysBetween } from '../domain/catalog'
import type { ScoreBreakdown, SlotRole } from '../domain/models'
import { WEIGHTS, clamp, round } from './targets'
import type {
  EngineContext,
  EngineHistory,
  EngineItem,
  EngineProfile,
  GenerationTargets,
} from './types'

export interface ComboItem {
  role: SlotRole
  item: EngineItem
}

export interface Combo {
  key: string
  items: ComboItem[]
  warmth: number
  avgFormality: number
}

export function comboWarmth(items: ComboItem[]): number {
  const outer = items.find((i) => i.role === 'outer')?.item
  const dress = items.find((i) => i.role === 'dress')?.item
  const top = items.find((i) => i.role === 'top')?.item
  const bottom = items.find((i) => i.role === 'bottom')?.item
  const shoes = items.find((i) => i.role === 'shoes')?.item
  if (dress) {
    const shoesW = shoes ? shoes.warmth * 0.08 : 0
    if (outer) return round(outer.warmth * 0.35 + dress.warmth * 0.57 + shoesW, 3)
    return round(dress.warmth * 0.85 + (shoes?.warmth ?? 2.5) * 0.15, 3)
  }
  const shoesW = shoes ? shoes.warmth : 2.5
  if (outer && top && bottom) {
    return round(outer.warmth * 0.35 + top.warmth * 0.35 + bottom.warmth * 0.22 + shoesW * 0.08, 3)
  }
  return round(
    (top?.warmth ?? 2.5) * 0.5 + (bottom?.warmth ?? 2.5) * 0.35 + shoesW * 0.15,
    3,
  )
}

function colorOf(item: EngineItem) {
  return item.colors[0] ?? { name: '灰', h: 0, s: 0, l: 50, neutral: true }
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360
  return diff > 180 ? 360 - diff : diff
}

/** 配色协调：基础 0.5，按规则加减后截断到 0–1 */
export function scoreColor(combo: Combo): number {
  const items = combo.items
  const colors = items.map((i) => colorOf(i.item))
  const nonNeutral = colors.filter((c) => !c.neutral).length
  let score = 0.5
  if (nonNeutral <= 1) score += 0.25
  const top = items.find((i) => i.role === 'top')?.item
  const bottom = items.find((i) => i.role === 'bottom')?.item
  const dress = items.find((i) => i.role === 'dress')?.item
  const outer = items.find((i) => i.role === 'outer')?.item
  const pair = top && bottom ? [top, bottom] : dress && outer ? [dress, outer] : null
  if (pair && Math.abs(colorOf(pair[0]).l - colorOf(pair[1]).l) >= 20) score += 0.15
  const echo = colors.some((c, i) =>
    colors.some(
      (d, j) => i < j && c.s >= 15 && d.s >= 15 && hueDistance(c.h, d.h) <= 20,
    ),
  )
  if (echo) score += 0.2
  if (nonNeutral >= 3) score -= 0.25
  const clash = colors.some((c, i) =>
    colors.some((d, j) => {
      if (i >= j || c.s < 50 || d.s < 50) return false
      const dist = hueDistance(c.h, d.h)
      return dist >= 90 && dist <= 150
    }),
  )
  if (clash) score -= 0.2
  if (items.filter((i) => i.item.pattern !== 'solid').length >= 2) score -= 0.15
  return clamp(round(score, 3))
}

function noveltyOf(item: EngineItem, context: EngineContext, profile: EngineProfile): number {
  if (item.lastWornAt && daysBetween(item.lastWornAt, context.date) <= 2) return 0
  const liked = profile.likedItemIds.includes(item.id)
  const count = liked ? item.wearCount14d / 2 : item.wearCount14d
  return clamp(1 - Math.min(1, count / 3))
}

function preferenceOf(combo: Combo, profile: EngineProfile): number {
  let score = 0.5
  let colorHits = 0
  let materialHits = 0
  for (const { item } of combo.items) {
    if (item.colors.some((c) => profile.favoriteColors.includes(c.name))) colorHits += 1
    if (item.materials.some((m) => profile.favoriteMaterials.includes(m))) materialHits += 1
    score += profile.itemPenalties[item.id] ?? 0
  }
  score += Math.min(0.3, colorHits * 0.1)
  score += Math.min(0.2, materialHits * 0.1)
  return clamp(round(score, 3))
}

export interface ScoredCombo extends Combo {
  score: number
  breakdown: ScoreBreakdown
}

/** 第三步：五维加权打分 */
export function scoreCombo(
  combo: Combo,
  context: EngineContext,
  targets: GenerationTargets,
  profile: EngineProfile,
  history: EngineHistory,
  inferredPenalty = 0,
): ScoredCombo {
  const diff = Math.abs(combo.warmth - targets.warmthCenter)
  let weather = 1 - Math.min(1, diff / 0.6)
  const hasOuter = combo.items.some((i) => i.role === 'outer')
  const top = combo.items.find((i) => i.role === 'top')?.item
  if (targets.tempDiff >= 8 && !hasOuter) weather -= 0.25
  if (top && top.warmth >= 5 && combo.warmth < targets.warmthLo) weather -= 0.2
  weather = clamp(round(weather, 3))

  const formalityDiff = Math.abs(combo.avgFormality - targets.targetFormality)
  let occasion = 1 - Math.min(1, formalityDiff / 2)
  const mean = combo.avgFormality
  const variance =
    combo.items.reduce((sum, i) => sum + (i.item.formality - mean) ** 2, 0) / combo.items.length
  if (variance > 1.5) occasion -= 0.15
  occasion = clamp(round(occasion, 3))

  const color = scoreColor(combo)
  const novelty = clamp(
    round(
      combo.items.reduce((sum, i) => sum + noveltyOf(i.item, context, profile), 0) /
        combo.items.length,
      3,
    ),
  )
  const preference = preferenceOf(combo, profile)

  let penalty = inferredPenalty
  const recentItems = combo.items.filter(
    (i) => i.item.lastWornAt && daysBetween(i.item.lastWornAt, context.date) <= 3,
  )
  penalty += recentItems.length * 0.05
  if (history.yesterdayTopId && top?.id === history.yesterdayTopId) penalty += 0.1

  const score = clamp(
    round(
      WEIGHTS.weather * weather +
        WEIGHTS.occasion * occasion +
        WEIGHTS.color * color +
        WEIGHTS.novelty * novelty +
        WEIGHTS.preference * preference -
        penalty,
      3,
    ),
  )

  return {
    ...combo,
    score,
    breakdown: {
      weather,
      occasion,
      color,
      novelty,
      preference,
      penalty: round(penalty, 3),
    },
  }
}
