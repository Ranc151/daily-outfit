import { seasonOf } from '../domain/catalog'
import type { SlotRole } from '../domain/models'
import type {
  EngineContext,
  EngineItem,
  EngineProfile,
  ExcludedItem,
  GenerationTargets,
} from './types'

export interface RelaxFlags {
  h3: boolean
  h4: boolean
  h5: boolean
  h6: boolean
  h10: boolean
}

export const NO_RELAX: RelaxFlags = { h3: false, h4: false, h5: false, h6: false, h10: false }

interface Verdict {
  ok: boolean
  rule?: string
  reason?: string
  /** H4「属性为推断值」时降权而不是排除 */
  inferredPenalty?: number
}

const BIKE_FORBIDDEN_SHOES = new Set(['heels', 'slippers', 'sandals'])

/** 单件级别的硬约束 H1、H2、H4–H9、H11 */
export function checkItem(
  item: EngineItem,
  role: SlotRole | 'bag' | 'accessory',
  context: EngineContext,
  targets: GenerationTargets,
  profile: EngineProfile,
  relax: RelaxFlags,
): Verdict {
  if (item.status !== 'active') {
    return { ok: false, rule: 'H1', reason: '不在「在用」状态，未进入候选' }
  }

  // H9 避穿项
  if (profile.avoidItemIds.includes(item.id)) {
    return { ok: false, rule: 'H9', reason: '已标记为不想再看到' }
  }
  if (item.materials.some((m) => profile.avoidMaterials.includes(m))) {
    return { ok: false, rule: 'H9', reason: '材质在避穿清单里' }
  }
  if (item.colors.some((c) => profile.avoidColors.includes(c.name))) {
    return { ok: false, rule: 'H9', reason: `颜色「${item.colors[0]?.name ?? ''}」在避穿清单里` }
  }

  // H2 季节匹配（缺失季节不排除）
  if (item.seasons.length) {
    const season = seasonOf(context.date)
    if (!item.seasons.includes(season)) {
      return { ok: false, rule: 'H2', reason: '季节不匹配，可能已收纳' }
    }
  }

  // H11 场合下限
  if (context.occasion === 'formal' && item.formality < 3.5) {
    return { ok: false, rule: 'H11', reason: '正式度低于正式场合要求' }
  }

  // H7 骑行安全
  if (context.transport === 'bike') {
    const longSkirt = item.category === 'dress' && item.length === 'long'
    const widePants = item.category === 'bottom' && item.fit === 'loose' && item.length === 'long'
    const ankleCoat = item.category === 'outer' && item.length === 'long'
    const riskyShoes = item.category === 'shoes' && BIKE_FORBIDDEN_SHOES.has(item.subcategory)
    if (longSkirt || widePants || ankleCoat || riskyShoes || item.subcategory === 'scarf') {
      return { ok: false, rule: 'H7', reason: '骑行时存在卷入或安全风险' }
    }
  }

  // H8 步行的鞋（按 20 分钟以上步行处理）
  if (context.transport === 'walk' && item.category === 'shoes' && item.subcategory === 'heels') {
    return { ok: false, rule: 'H8', reason: '步行通勤，高跟鞋不列入候选' }
  }

  // 天气降级时不用实时降水与风做排除
  if (!context.weatherDegraded) {
    // H4 降水—鞋
    if (
      targets.precipShoes &&
      !relax.h4 &&
      role === 'shoes' &&
      item.waterResistance === 'none'
    ) {
      if (item.inferred.includes('waterResistance')) {
        return { ok: true, inferredPenalty: 0.25 }
      }
      return { ok: false, rule: 'H4', reason: `降水概率 ${context.weather.precipProbability}%，这双鞋不防水` }
    }

    // H5 降水—外套
    if (
      targets.precipOuter &&
      !relax.h5 &&
      role === 'outer' &&
      item.waterResistance === 'none'
    ) {
      return { ok: false, rule: 'H5', reason: `降水概率 ${context.weather.precipProbability}%，这件外套不防水` }
    }

    // H6 大风
    if (
      targets.windy &&
      !relax.h6 &&
      role === 'outer' &&
      !item.windproof &&
      item.warmth < 3
    ) {
      return { ok: false, rule: 'H6', reason: `风 ${context.weather.windLevel} 级，这件外套不防风且偏薄` }
    }
  }

  return { ok: true }
}

export interface ItemPool {
  outer: EngineItem[]
  top: EngineItem[]
  bottom: EngineItem[]
  dress: EngineItem[]
  shoes: EngineItem[]
  excluded: ExcludedItem[]
  penalties: Record<string, number>
}

/** 为每个槽位筛出候选池，并记录排除原因 */
export function buildPool(
  wardrobe: EngineItem[],
  context: EngineContext,
  targets: GenerationTargets,
  profile: EngineProfile,
  relax: RelaxFlags,
): ItemPool {
  const pool: ItemPool = {
    outer: [],
    top: [],
    bottom: [],
    dress: [],
    shoes: [],
    excluded: [],
    penalties: {},
  }
  for (const item of wardrobe) {
    const role = item.category as SlotRole
    if (!['outer', 'top', 'bottom', 'dress', 'shoes'].includes(role)) continue
    const verdict = checkItem(item, role, context, targets, profile, relax)
    if (!verdict.ok) {
      if (verdict.rule !== 'H1') {
        pool.excluded.push({
          itemId: item.id,
          role,
          rule: verdict.rule ?? 'H1',
          reason: verdict.reason ?? '不满足硬约束',
        })
      }
      continue
    }
    if (verdict.inferredPenalty) pool.penalties[item.id] = verdict.inferredPenalty
    pool[role as 'outer' | 'top' | 'bottom' | 'dress' | 'shoes'].push(item)
  }
  return pool
}
