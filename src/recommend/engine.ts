import { daysBetween } from '../domain/catalog'
import type { SlotRole } from '../domain/models'
import { buildPool, checkItem, NO_RELAX, type RelaxFlags } from './constraints'
import { buildReasons } from './reasons'
import { comboWarmth, scoreCombo, type Combo, type ComboItem, type ScoredCombo } from './scoring'
import { STRATEGY_VERSION, buildTargets, round } from './targets'
import type {
  CandidateList,
  EngineItem,
  ExcludedItem,
  GenerateInput,
  GenerateResult,
  GeneratedOutfit,
  LockConflict,
  OutfitItemRef,
} from './types'

const MAX_PER_ROLE = 40
const KEEP_SCORED = 900
const PRUNE_THRESHOLD = 2500

function signatureOf(items: ComboItem[]): string {
  return items
    .map((i) => i.item.id)
    .sort()
    .join('|')
}

function signatureOfRefs(items: OutfitItemRef[]): string {
  return items
    .map((i) => i.itemId)
    .sort()
    .join('|')
}

function averageFormality(items: ComboItem[]): number {
  if (!items.length) return 3
  return round(items.reduce((sum, i) => sum + i.item.formality, 0) / items.length, 3)
}

function makeCombo(items: ComboItem[]): Combo {
  return {
    key: signatureOf(items),
    items,
    warmth: comboWarmth(items),
    avgFormality: averageFormality(items),
  }
}

function hueOf(item: EngineItem): number {
  return item.colors[0]?.h ?? 0
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360
  return diff > 180 ? 360 - diff : diff
}

function dominantHue(items: ComboItem[]): number {
  const colored = items.filter((i) => !(i.item.colors[0]?.neutral ?? true))
  const source = colored.length ? colored : items
  return hueOf(source[0].item)
}

function trimPool(list: EngineItem[], nearestWarmth: number): EngineItem[] {
  if (list.length <= MAX_PER_ROLE) return list
  return [...list]
    .sort(
      (a, b) =>
        Math.abs(a.warmth - nearestWarmth) - Math.abs(b.warmth - nearestWarmth) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, MAX_PER_ROLE)
}

function toGenerated(
  combo: ScoredCombo,
  slot: GeneratedOutfit['slot'],
  label: string | null,
  input: GenerateInput,
  targets: ReturnType<typeof buildTargets>,
): GeneratedOutfit {
  return {
    slot,
    label,
    score: combo.score,
    scoreBreakdown: combo.breakdown,
    items: combo.items.map((i) => ({ slotRole: i.role, itemId: i.item.id })),
    reasons: buildReasons(combo, input.context, targets, input.history, input.profile),
    warmth: combo.warmth,
    avgFormality: combo.avgFormality,
  }
}

function labelFor(candidate: ScoredCombo, primary: ScoredCombo): string {
  const formalityDiff = candidate.avgFormality - primary.avgFormality
  const warmthDiff = candidate.warmth - primary.warmth
  if (formalityDiff >= 0.7) return '更正式'
  if (formalityDiff <= -0.7) return '更休闲'
  if (warmthDiff >= 0.35) return '更暖'
  if (warmthDiff <= -0.35) return '更轻便'
  return '换个风格'
}

function isDifferent(candidate: ScoredCombo, primary: ScoredCombo): boolean {
  const warmthDiff = Math.abs(candidate.warmth - primary.warmth)
  const formalityDiff = Math.abs(candidate.avgFormality - primary.avgFormality)
  const colorDiff = hueDistance(dominantHue(candidate.items), dominantHue(primary.items))
  return warmthDiff >= 0.4 || formalityDiff >= 0.7 || colorDiff >= 45
}

function sharedCount(a: ScoredCombo, b: ScoredCombo): number {
  const ids = new Set(a.items.map((i) => i.item.id))
  return b.items.filter((i) => ids.has(i.item.id)).length
}

interface EnumerateOutcome {
  scored: ScoredCombo[]
  excluded: ExcludedItem[]
  conflicts: LockConflict[]
  comboCount: number
}

/**
 * 生成推荐：场景换算 → 硬约束 → 打分 → 差异化与理由。
 * 全流程为纯函数，同一输入必得同一输出。
 */
export function generateOutfits(input: GenerateInput): GenerateResult {
  const startedAt = Date.now()
  const targets = buildTargets(input.context, input.profile, input.wAdjust ?? 0, input.formalityAdjust ?? 0)
  const baseWardrobe = input.wardrobe.filter((item) => item.status === 'active')
  const allById = new Map(input.wardrobe.map((item) => [item.id, item]))

  const relaxSteps: RelaxFlags[] = [
    NO_RELAX,
    { ...NO_RELAX, h5: true, h6: true },
    { ...NO_RELAX, h5: true, h6: true, h4: true },
    { h3: true, h4: true, h5: true, h6: true, h10: true },
  ]
  const relaxLabels = ['', '放宽了防风与防水', '放宽了雨天用鞋', '放宽了保暖下限']

  let outcome: EnumerateOutcome | null = null
  let relaxIndex = 0
  for (let i = 0; i < relaxSteps.length; i += 1) {
    const result = enumerate(baseWardrobe, input, targets, relaxSteps[i], allById)
    if (result.scored.length) {
      outcome = result
      relaxIndex = i
      break
    }
    if (!outcome) outcome = result
  }

  const excluded = outcome?.excluded ?? []
  const conflicts = outcome?.conflicts ?? []
  const scored = outcome?.scored ?? []
  const degradedFlags: string[] = []

  if (relaxIndex > 0) {
    degradedFlags.push(
      `衣柜里没有完全合适的搭配，已${relaxLabels[relaxIndex]}，给出最接近的一套`,
    )
  }
  if (input.context.weatherDegraded) {
    degradedFlags.push('未使用实时天气，仅按季节与偏好推荐')
  }
  const roles = new Set(scored[0]?.items.map((i) => i.role) ?? [])
  if (!roles.has('shoes')) degradedFlags.push('衣柜还缺一双鞋，搭配不完整')
  if (!roles.has('outer') && targets.needOuter) degradedFlags.push('今天建议加一件可脱的外套')
  if (scored.length && scored[0].warmth < targets.warmthLo - 0.05) {
    degradedFlags.push(
      `现有衣物比目标保暖低 ${round(targets.warmthLo - scored[0].warmth, 1)}，可补一件更厚的内搭或外套`,
    )
  }
  if (scored.length && scored[0].warmth > targets.warmthHi + 0.6) {
    degradedFlags.push('现有衣物比目标偏暖，今天可能会觉得热')
  }
  if (baseWardrobe.length < 8) degradedFlags.push('衣柜较小，今天复用了现有单品')

  const outfits: GeneratedOutfit[] = []
  if (scored.length) {
    const primary = scored[0]
    outfits.push(toGenerated(primary, 'primary', null, input, targets))
    const picked: ScoredCombo[] = []
    for (const candidate of scored.slice(1)) {
      if (picked.length >= 2) break
      if (sharedCount(candidate, primary) > 2) continue
      if (picked.some((p) => sharedCount(candidate, p) > 2)) continue
      if (!isDifferent(candidate, primary) && picked.length === 0) continue
      picked.push(candidate)
    }
    if (picked.length < 2) {
      for (const candidate of scored.slice(1)) {
        if (picked.length >= 2) break
        if (candidate === picked[0]) continue
        if (sharedCount(candidate, primary) > 2) continue
        if (picked.includes(candidate)) continue
        picked.push(candidate)
      }
    }
    picked.forEach((combo, index) => {
      outfits.push(
        toGenerated(combo, index === 0 ? 'alt1' : 'alt2', labelFor(combo, primary), input, targets),
      )
    })
  }

  const shortlist: GeneratedOutfit[] = scored.slice(0, 8).map((combo, index) =>
    toGenerated(
      combo,
      index === 0 ? 'primary' : 'alt1',
      index === 0 ? null : labelFor(combo, scored[0]),
      input,
      targets,
    ),
  )

  return {
    outfits,
    shortlist,
    excluded: dedupeExcluded(excluded),
    conflicts,
    degraded: degradedFlags[0] ?? null,
    degradedFlags,
    targets,
    strategyVersion: STRATEGY_VERSION,
    durationMs: Date.now() - startedAt,
    comboCount: outcome?.comboCount ?? 0,
  }
}

function dedupeExcluded(list: ExcludedItem[]): ExcludedItem[] {
  const seen = new Set<string>()
  const out: ExcludedItem[] = []
  for (const entry of list) {
    const key = `${entry.itemId}:${entry.rule}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(entry)
  }
  return out.slice(0, 60)
}

function enumerate(
  wardrobe: EngineItem[],
  input: GenerateInput,
  targets: ReturnType<typeof buildTargets>,
  relax: RelaxFlags,
  allById: Map<string, EngineItem>,
): EnumerateOutcome {
  const pool = buildPool(wardrobe, input.context, targets, input.profile, relax)
  const excluded = [...pool.excluded]
  const conflicts: LockConflict[] = []

  const lockedItems: EngineItem[] = []
  for (const id of input.lockedItemIds ?? []) {
    const item = allById.get(id)
    if (!item || !['outer', 'top', 'bottom', 'dress', 'shoes'].includes(item.category)) continue
    lockedItems.push(item)
  }
  const lockedRole = new Map<SlotRole, EngineItem>()
  for (const item of lockedItems) {
    const role = item.category as SlotRole
    if (lockedRole.has(role)) continue
    lockedRole.set(role, item)
    const verdict = checkItem(item, role, input.context, targets, input.profile, NO_RELAX)
    if (!verdict.ok) {
      conflicts.push({
        itemId: item.id,
        rule: verdict.rule ?? 'H1',
        reason: verdict.reason ?? '锁定的单品与今天的条件冲突',
      })
    }
  }
  if (lockedRole.has('dress') && (lockedRole.has('top') || lockedRole.has('bottom'))) {
    conflicts.push({
      itemId: lockedRole.get('dress')!.id,
      rule: 'LOCK',
      reason: '连衣裙与上/下装不能同时锁定，已按上/下装处理',
    })
    lockedRole.delete('dress')
  }

  const pickList = (role: SlotRole): EngineItem[] => {
    const locked = lockedRole.get(role)
    if (locked) return [locked]
    if (role === 'outer') return trimPool(pool.outer, Math.max(1, targets.warmthCenter - 2.4))
    if (role === 'top') return trimPool(pool.top, targets.warmthCenter + 0.4)
    if (role === 'bottom') return trimPool(pool.bottom, targets.warmthCenter + 0.6)
    if (role === 'dress') return trimPool(pool.dress, targets.warmthCenter + 0.4)
    return trimPool(pool.shoes, targets.warmthCenter + 1.2)
  }

  const tops = pickList('top')
  const bottoms = pickList('bottom')
  const outers = pickList('outer')
  const dresses = pickList('dress')
  const shoes = pickList('shoes')

  const outerOptions: Array<EngineItem | null> = [null, ...outers]
  if (lockedRole.has('outer')) outerOptions.splice(0, outerOptions.length, lockedRole.get('outer')!)
  const shoeOptions: Array<EngineItem | null> = shoes.length ? shoes : [null]

  const recentSignatures = new Set(
    input.history.recentOutfits
      .filter((o) => daysBetween(o.date, input.context.date) <= 7)
      .map((o) => o.signature),
  )
  const dismissedSignatures = new Set(input.history.dismissedSignatures)

  const scored: ScoredCombo[] = []
  let comboCount = 0

  const consider = (entries: Array<ComboItem | null>) => {
    const items = entries.filter((entry): entry is ComboItem => entry !== null)
    if (!items.length) return
    comboCount += 1
    const combo = makeCombo(items)
    if (!relax.h3 && combo.warmth < targets.warmthLo - 0.5) return
    if (!relax.h10 && recentSignatures.has(combo.key)) return
    if (input.skipSignatures?.includes(combo.key)) return
    const inferredPenalty = items.reduce(
      (sum, entry) => sum + (pool.penalties[entry.item.id] ?? 0),
      0,
    )
    const evaluated = scoreCombo(
      combo,
      input.context,
      targets,
      input.profile,
      input.history,
      inferredPenalty,
    )
    if (dismissedSignatures.has(combo.key)) {
      evaluated.score = Math.max(0, round(evaluated.score - 0.4, 3))
      evaluated.breakdown.penalty = round(evaluated.breakdown.penalty + 0.4, 3)
    }
    scored.push(evaluated)
    if (scored.length > PRUNE_THRESHOLD) {
      scored.sort(compareScored)
      scored.length = KEEP_SCORED
    }
  }

  if (dresses.length && !lockedRole.has('top') && !lockedRole.has('bottom')) {
    for (const dress of dresses) {
      for (const outer of outerOptions) {
        for (const shoe of shoeOptions) {
          consider([
            outer ? { role: 'outer', item: outer } : null,
            { role: 'dress', item: dress },
            shoe ? { role: 'shoes', item: shoe } : null,
          ])
        }
      }
    }
  }

  if (tops.length && bottoms.length && !lockedRole.has('dress')) {
    for (const top of tops) {
      for (const bottom of bottoms) {
        for (const outer of outerOptions) {
          for (const shoe of shoeOptions) {
            consider([
              outer ? { role: 'outer', item: outer } : null,
              { role: 'top', item: top },
              { role: 'bottom', item: bottom },
              shoe ? { role: 'shoes', item: shoe } : null,
            ])
          }
        }
      }
    }
  }

  scored.sort(compareScored)
  return { scored: scored.slice(0, KEEP_SCORED), excluded, conflicts, comboCount }
}

function compareScored(a: ScoredCombo, b: ScoredCombo): number {
  return b.score - a.score || a.key.localeCompare(b.key)
}

/** 对一组确定的单品重新打分并生成理由，用于换件后的即时重算 */
export function evaluateOutfit(
  input: GenerateInput,
  refs: OutfitItemRef[],
  slot: GeneratedOutfit['slot'] = 'primary',
): GeneratedOutfit | null {
  const byId = new Map(input.wardrobe.map((item) => [item.id, item]))
  const items: ComboItem[] = []
  for (const ref of refs) {
    const item = byId.get(ref.itemId)
    if (item) items.push({ role: ref.slotRole, item })
  }
  if (!items.length) return null
  const targets = buildTargets(input.context, input.profile, input.wAdjust ?? 0, input.formalityAdjust ?? 0)
  let inferredPenalty = 0
  for (const entry of items) {
    const verdict = checkItem(entry.item, entry.role, input.context, targets, input.profile, NO_RELAX)
    if (verdict.inferredPenalty) inferredPenalty += verdict.inferredPenalty
  }
  const combo = makeCombo(items)
  const scored = scoreCombo(
    combo,
    input.context,
    targets,
    input.profile,
    input.history,
    inferredPenalty,
  )
  return toGenerated(scored, slot, null, input, targets)
}

/**
 * 替换单品：同类候选按适配度排序，并标注与当前单品的差异。
 */
export function rankCandidates(
  input: GenerateInput,
  currentRefs: OutfitItemRef[],
  role: SlotRole,
): CandidateList {
  const targets = buildTargets(input.context, input.profile, input.wAdjust ?? 0, input.formalityAdjust ?? 0)
  const pool = buildPool(
    input.wardrobe.filter((i) => i.status === 'active'),
    input.context,
    targets,
    input.profile,
    NO_RELAX,
  )
  const byId = new Map(input.wardrobe.map((item) => [item.id, item]))

  const currentItems: ComboItem[] = []
  for (const ref of currentRefs) {
    const item = byId.get(ref.itemId)
    if (item) currentItems.push({ role: ref.slotRole, item })
  }
  const current = currentItems.find((i) => i.role === role)?.item ?? null

  const candidates: CandidateList['candidates'] = []
  const hasDress = currentItems.some((i) => i.role === 'dress')
  if (hasDress && (role === 'top' || role === 'bottom')) {
    return { candidates: [], excluded: [], currentItemId: current?.id ?? null, role }
  }

  const poolList: EngineItem[] =
    role === 'outer'
      ? pool.outer
      : role === 'top'
        ? pool.top
        : role === 'bottom'
          ? pool.bottom
          : role === 'dress'
            ? pool.dress
            : pool.shoes

  for (const item of poolList) {
    if (item.id === current?.id) continue
    let next: ComboItem[]
    if (role === 'dress') {
      next = [
        ...currentItems.filter((i) => i.role !== 'dress' && i.role !== 'top' && i.role !== 'bottom'),
        { role: 'dress', item },
      ]
    } else if (role === 'outer' && !current) {
      next = [...currentItems, { role: 'outer', item }]
    } else {
      next = currentItems.filter((i) => i.role !== role).concat({ role, item })
    }
    if (!next.some((i) => i.role === 'shoes')) {
      const fallbackShoe = pool.shoes[0]
      if (fallbackShoe) next.push({ role: 'shoes', item: fallbackShoe })
    }
    const combo = makeCombo(next)
    const inferredPenalty = next.reduce((sum, i) => sum + (pool.penalties[i.item.id] ?? 0), 0)
    const scored = scoreCombo(
      combo,
      input.context,
      targets,
      input.profile,
      input.history,
      inferredPenalty,
    )
    candidates.push({
      itemId: item.id,
      score: scored.score,
      tags: diffTags(current, item),
      note: candidateNote(combo, targets),
    })
  }

  candidates.sort((a, b) => b.score - a.score || a.itemId.localeCompare(b.itemId))
  return {
    candidates,
    excluded: dedupeExcluded(pool.excluded.filter((e) => e.role === role)).slice(0, 3),
    currentItemId: current?.id ?? null,
    role,
  }
}

function diffTags(current: EngineItem | null, candidate: EngineItem): string[] {
  const tags: string[] = []
  if (!current) {
    tags.push('补充槽位')
    return tags
  }
  const warmthDiff = candidate.warmth - current.warmth
  if (warmthDiff >= 0.5) tags.push(`更暖 +${warmthDiff.toFixed(1)}`)
  if (warmthDiff <= -0.5) tags.push(`更薄 ${warmthDiff.toFixed(1)}`)
  const rank = { none: 0, slight: 1, waterproof: 2 }
  if (rank[candidate.waterResistance] > rank[current.waterResistance]) tags.push('更防水')
  const formalityDiff = candidate.formality - current.formality
  if (formalityDiff >= 0.5) tags.push('更正式')
  if (formalityDiff <= -0.5) tags.push('更休闲')
  if (candidate.windproof && !current.windproof) tags.push('防风')
  if (!tags.length) tags.push('差异不大')
  return tags
}

function candidateNote(combo: Combo, targets: ReturnType<typeof buildTargets>): string {
  const diff = combo.warmth - targets.warmthCenter
  if (Math.abs(diff) <= 0.35) return `适配当前 ${Math.round(targets.tEffLow)}° 体感`
  if (diff > 0) return `比目标暖 ${round(diff, 1)}，偏冷时更稳`
  return `比目标薄 ${round(-diff, 1)}，偏热时更稳`
}

export { signatureOfRefs }
