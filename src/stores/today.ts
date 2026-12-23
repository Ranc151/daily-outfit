import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  addFeedback,
  db,
  getDayState,
  getLlmConfig,
  listAllOutfits,
  listFeedbacks,
  listOutfits,
  replaceDayOutfits,
  saveDayState,
  saveOutfit,
  settleWorn,
} from '../db'
import { addDays, makeId, todayString } from '../domain/catalog'
import type {
  DailyContext,
  DayAiState,
  DayState,
  Feedback,
  FeedbackType,
  LlmStatus,
  Outfit,
  SavedCity,
  SlotRole,
} from '../domain/models'
import { evaluateOutfit, generateOutfits, rankCandidates } from '../recommend/engine'
import { deriveHistory, deriveProfile, toEngineItem } from '../recommend/profile'
import { STRATEGY_VERSION, buildTargets } from '../recommend/targets'
import type {
  CandidateList,
  EngineContext,
  ExcludedItem,
  GenerateInput,
  GenerateResult,
  GeneratedOutfit,
  GenerationTargets,
  LockConflict,
} from '../recommend/types'
import { chooseOutfitWithLlm } from '../services/llm'
import { loadWeather, type WeatherResult } from '../services/weather'
import { usePrefsStore } from './prefs'
import { useUiStore } from './ui'
import { useWardrobeStore } from './wardrobe'

const SLOT_ORDER: Record<Outfit['slot'], number> = { primary: 0, alt1: 1, alt2: 2 }

function sortOutfits(list: Outfit[]): Outfit[] {
  return [...list].sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot])
}

export const useTodayStore = defineStore('today', () => {
  const prefs = usePrefsStore()
  const wardrobe = useWardrobeStore()
  const ui = useUiStore()

  const date = ref(todayString())
  const day = ref<DayState | null>(null)
  const weather = ref<WeatherResult | null>(null)
  const outfits = ref<Outfit[]>([])
  const activeId = ref<string | null>(null)
  const excluded = ref<ExcludedItem[]>([])
  const targets = ref<GenerationTargets | null>(null)
  const degradedFlags = ref<string[]>([])
  const conflicts = ref<LockConflict[]>([])
  const history = ref<Outfit[]>([])
  const loading = ref(true)
  const generating = ref(false)
  const lastGenerationMs = ref(0)
  const loadError = ref<string | null>(null)
  const initialized = ref(false)
  const offline = ref(!navigator.onLine)
  const aiStatus = ref<LlmStatus>('off')
  const aiNotice = ref<string | null>(null)
  const aiModel = ref<string | null>(null)

  const city = computed<SavedCity | null>(() => day.value?.cityOverride ?? prefs.activeCity)
  const snapshot = computed(() => weather.value?.snapshot ?? null)
  const primaryOutfit = computed(() => outfits.value.find((o) => o.slot === 'primary') ?? null)
  const activeOutfit = computed(
    () => outfits.value.find((o) => o.id === activeId.value) ?? primaryOutfit.value,
  )
  const alternatives = computed(() =>
    outfits.value.filter((o) => o.id !== primaryOutfit.value?.id).slice(0, 2),
  )
  const acceptedOutfit = computed(
    () => outfits.value.find((o) => o.status === 'accepted') ?? null,
  )
  const isAccepted = computed(() => activeOutfit.value?.status === 'accepted')
  const viewingTomorrow = computed(() => date.value > todayString())
  const itemMap = computed(() => wardrobe.byId)
  const activeItems = computed(() =>
    (activeOutfit.value?.items ?? []).map((entry) => ({
      ...entry,
      item: itemMap.value.get(entry.itemId) ?? null,
    })),
  )
  const transport = computed(() => day.value?.transport ?? 'transit')
  const occasion = computed(() => day.value?.occasion ?? 'workday')

  async function ensureDay(target?: string): Promise<void> {
    const d = target ?? date.value
    let stored = await db.days.get(d)
    if (!stored) {
      stored = await getDayState(d)
      if (d !== todayString()) {
        const todayState = await db.days.get(todayString())
        if (todayState) {
          stored = {
            ...stored,
            transport: todayState.transport,
            occasion: todayState.occasion,
            cityOverride: todayState.cityOverride,
          }
        }
      }
      await saveDayState(stored)
    }
    day.value = stored
    date.value = d
  }

  async function buildEngineInput(options: {
    lockedItemIds?: string[]
    baseItemIds?: string[]
    skipSignatures?: string[]
  } = {}): Promise<{ input: GenerateInput; dailyContext: DailyContext }> {
    const profile = prefs.profile
    if (!profile || !day.value || !weather.value || !city.value) {
      throw new Error('数据尚未准备完成')
    }
    const feedbacks = await listFeedbacks()
    const allOutfits = await listAllOutfits()
    const engineProfile = deriveProfile(profile, feedbacks, wardrobe.items, date.value)
    const engineHistory = deriveHistory(allOutfits, feedbacks, date.value)
    const snap = weather.value.snapshot
    const engineContext: EngineContext = {
      date: date.value,
      city: city.value.name,
      transport: day.value.transport,
      occasion: day.value.occasion,
      weatherDegraded: weather.value.degraded,
      weather: {
        apparentTempAm: snap.apparentTempAm,
        apparentTempPm: snap.apparentTempPm,
        tempMax: snap.tempMax,
        tempMin: snap.tempMin,
        precipProbability: snap.precipProbability,
        precipSum: snap.precipSum,
        windLevel: snap.windLevel,
        windGust: snap.windGust,
        uvIndex: snap.uvIndex,
        humidity: snap.humidity,
        weatherCode: snap.weatherCode,
      },
    }
    const dailyContext: DailyContext = {
      date: date.value,
      city: city.value.name,
      cityId: city.value.id,
      latitude: city.value.lat,
      longitude: city.value.lon,
      weather: snap,
      transport: day.value.transport,
      occasion: day.value.occasion,
      weatherStale: weather.value.stale,
      weatherDegraded: weather.value.degraded,
    }
    return {
      input: {
        context: engineContext,
        profile: engineProfile,
        wardrobe: wardrobe.items.map((item) => toEngineItem(item, date.value)),
        history: engineHistory,
        lockedItemIds: options.lockedItemIds ?? day.value.lockedItemIds,
        baseItemIds: options.baseItemIds,
        skipSignatures: options.skipSignatures,
        wAdjust: day.value.wAdjust,
        formalityAdjust: day.value.formalityAdjust,
      },
      dailyContext,
    }
  }

  function sameItems(a: GeneratedOutfit, b: GeneratedOutfit): boolean {
    const left = a.items.map((i) => i.itemId).sort().join('|')
    const right = b.items.map((i) => i.itemId).sort().join('|')
    return left === right
  }

  function aiLabel(candidate: GeneratedOutfit, primary: GeneratedOutfit): string {
    const formalityDiff = candidate.avgFormality - primary.avgFormality
    const warmthDiff = candidate.warmth - primary.warmth
    if (formalityDiff >= 0.7) return '更正式'
    if (formalityDiff <= -0.7) return '更休闲'
    if (warmthDiff >= 0.35) return '更暖'
    if (warmthDiff <= -0.35) return '更轻便'
    return '换个风格'
  }

  /**
   * 大模型只做「在合规候选里挑选并解释」，单品必须来自候选；
   * 任何解析失败、超时或网络错误都回退到规则引擎结果。
   */
  async function applyAi(
    result: GenerateResult,
    input: GenerateInput,
    dailyContext: DailyContext,
  ): Promise<{ outfits: GeneratedOutfit[]; source: 'rule' | 'ai'; ai: DayAiState }> {
    const config = await getLlmConfig().catch(() => null)
    const model = config?.model?.trim() || null
    aiModel.value = model
    if (!config || !config.enabled || !config.apiKey.trim()) {
      aiStatus.value = 'off'
      aiNotice.value = null
      return {
        outfits: result.outfits,
        source: 'rule',
        ai: { enabled: Boolean(config?.enabled), status: 'off', model, notice: null },
      }
    }
    const shortlist = result.shortlist ?? []
    if (!shortlist.length) {
      const notice = '没有可用的候选组合，已使用规则引擎结果'
      aiStatus.value = 'fallback'
      aiNotice.value = notice
      return {
        outfits: result.outfits,
        source: 'rule',
        ai: { enabled: true, status: 'fallback', model, notice },
      }
    }
    try {
      const snap = dailyContext.weather
      const choice = await chooseOutfitWithLlm(config, {
        date: date.value,
        city: dailyContext.city,
        transport: dailyContext.transport,
        occasion: dailyContext.occasion,
        weather: {
          apparentTempAm: snap.apparentTempAm,
          apparentTempPm: snap.apparentTempPm,
          tempMax: snap.tempMax,
          tempMin: snap.tempMin,
          precipProbability: snap.precipProbability,
          windLevel: snap.windLevel,
          uvIndex: snap.uvIndex,
          weatherText: snap.weatherText,
        },
        profile: {
          tempBias: input.profile.tempBias,
          favoriteColors: input.profile.favoriteColors,
          favoriteMaterials: input.profile.favoriteMaterials,
        },
        shortlist,
        wardrobe: wardrobe.items,
      })
      const picked = shortlist[choice.index - 1]
      if (!picked) throw new Error('候选序号超出范围')
      const primary: GeneratedOutfit = {
        ...picked,
        slot: 'primary',
        label: null,
        reasons: choice.reasons.map((text) => ({
          rule: 'AI',
          text,
          evidence: { model: config.model, pick: choice.index, confidence: choice.confidence },
        })),
      }
      const outfits: GeneratedOutfit[] = [primary]
      for (const candidate of [...result.outfits.slice(1), ...shortlist]) {
        if (outfits.length >= 3) break
        if (sameItems(candidate, primary)) continue
        if (outfits.some((item) => sameItems(item, candidate))) continue
        outfits.push({
          ...candidate,
          slot: outfits.length === 1 ? 'alt1' : 'alt2',
          label: aiLabel(candidate, primary),
        })
      }
      const notice = `大模型在 ${shortlist.length} 套候选中选了第 ${choice.index} 套`
      aiStatus.value = 'applied'
      aiNotice.value = notice
      return {
        outfits,
        source: 'ai',
        ai: { enabled: true, status: 'applied', model, notice },
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : '调用失败'
      const notice = `大模型不可用（${reason}），已降级为规则引擎结果`
      aiStatus.value = 'fallback'
      aiNotice.value = notice
      if (import.meta.env.DEV) console.debug('[AI] fallback:', reason)
      return {
        outfits: result.outfits,
        source: 'rule',
        ai: { enabled: true, status: 'fallback', model, notice },
      }
    }
  }

  async function regenerate(options: {
    lockedItemIds?: string[]
    baseItemIds?: string[]
    skipSignatures?: string[]
    silent?: boolean
  } = {}): Promise<void> {
    if (!day.value) return
    generating.value = true
    try {
      const { input, dailyContext } = await buildEngineInput(options)
      const result = generateOutfits(input)
      const aiResult = await applyAi(result, input, dailyContext)
      lastGenerationMs.value = result.durationMs
      const now = new Date().toISOString()
      const created: Outfit[] = aiResult.outfits.map((outfit) => ({
        id: makeId('outfit'),
        date: date.value,
        slot: outfit.slot,
        status: 'presented',
        items: outfit.items,
        score: outfit.score,
        scoreBreakdown: outfit.scoreBreakdown,
        warmth: outfit.warmth,
        avgFormality: outfit.avgFormality,
        reasons: outfit.reasons,
        label: outfit.label,
        strategyVersion: result.strategyVersion,
        context: dailyContext,
        lockedItemIds: [...(options.lockedItemIds ?? day.value?.lockedItemIds ?? [])],
        degraded: result.degraded,
        createdAt: now,
        acceptedAt: null,
        source: outfit.slot === 'primary' ? aiResult.source : 'rule',
        aiModel: outfit.slot === 'primary' && aiResult.source === 'ai' ? aiResult.ai.model : null,
      }))
      await replaceDayOutfits(date.value, created)
      outfits.value = sortOutfits(await listOutfits(date.value))
      const primary = outfits.value.find((o) => o.slot === 'primary') ?? null
      activeId.value = primary?.id ?? null
      day.value.wardrobeStamp = wardrobe.stamp
      day.value.generatedAt = now
      day.value.activeOutfitId = activeId.value
      day.value.ai = aiResult.ai
      await saveDayState(day.value)
      targets.value = result.targets
      excluded.value = result.excluded
      conflicts.value = result.conflicts
      degradedFlags.value = result.degradedFlags
      if (import.meta.env.DEV) {
        console.debug(
          `[推荐] ${result.outfits.length} 套 / ${result.comboCount} 组合 / ${result.durationMs}ms`,
        )
      }
    } catch (error) {
      if (!options.silent) {
        ui.toast(error instanceof Error ? error.message : '推荐生成失败', 'warn')
      }
      throw error
    } finally {
      generating.value = false
    }
  }

  /** 当天已有结果且上下文与衣柜都没变时直接复用，避免无谓重算 */
  async function loadDay(targetDate: string, force = false): Promise<void> {
    await ensureDay(targetDate)
    const state = day.value
    const currentCity = city.value
    if (!state || !currentCity) throw new Error('还没有选择城市，请先去设置')
    weather.value = await loadWeather(currentCity, date.value, force)
    const existing = await listOutfits(date.value)
    const sameContext =
      existing.length > 0 &&
      existing.every(
        (o) =>
          o.context.cityId === currentCity.id &&
          o.context.transport === state.transport &&
          o.context.occasion === state.occasion &&
          o.strategyVersion === STRATEGY_VERSION,
      )
    const generatedAt = state.generatedAt ? new Date(state.generatedAt).getTime() : 0
    const weatherFreshEnough = weather.value.fetchedAt <= generatedAt
    if (!force && sameContext && state.wardrobeStamp === wardrobe.stamp && weatherFreshEnough) {
      outfits.value = sortOutfits(existing)
      const active = outfits.value.find((o) => o.id === state.activeOutfitId)
      activeId.value = active?.id ?? outfits.value.find((o) => o.slot === 'primary')?.id ?? null
      const primary = outfits.value.find((o) => o.slot === 'primary')
      degradedFlags.value = primary?.degraded ? [primary.degraded] : []
      aiStatus.value = state.ai?.status ?? (primary?.source === 'ai' ? 'applied' : 'off')
      aiNotice.value = state.ai?.notice ?? null
      aiModel.value = state.ai?.model ?? primary?.aiModel ?? null
      excluded.value = []
      conflicts.value = []
      const profile = prefs.profile
      if (profile) {
        const feedbacks = await listFeedbacks()
        const engineProfile = deriveProfile(profile, feedbacks, wardrobe.items, date.value)
        const snapshotNow = weather.value.snapshot
        targets.value = buildTargets(
          {
            date: date.value,
            city: currentCity.name,
            transport: state.transport,
            occasion: state.occasion,
            weatherDegraded: weather.value.degraded,
            weather: {
              apparentTempAm: snapshotNow.apparentTempAm,
              apparentTempPm: snapshotNow.apparentTempPm,
              tempMax: snapshotNow.tempMax,
              tempMin: snapshotNow.tempMin,
              precipProbability: snapshotNow.precipProbability,
              precipSum: snapshotNow.precipSum,
              windLevel: snapshotNow.windLevel,
              windGust: snapshotNow.windGust,
              uvIndex: snapshotNow.uvIndex,
              humidity: snapshotNow.humidity,
              weatherCode: snapshotNow.weatherCode,
            },
          },
          engineProfile,
          state.wAdjust,
          state.formalityAdjust,
        )
      }
      return
    }
    await regenerate()
  }

  async function loadHistory(): Promise<void> {
    const all = await listAllOutfits()
    const cutoff = addDays(todayString(), -14)
    const worn = all.filter(
      (o) =>
        (o.status === 'accepted' || o.status === 'worn') &&
        o.date >= cutoff &&
        o.date <= todayString(),
    )
    const byDate = new Map<string, Outfit>()
    for (const outfit of worn) {
      const existing = byDate.get(outfit.date)
      if (!existing || outfit.slot === 'primary') byDate.set(outfit.date, outfit)
    }
    history.value = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date))
  }

  async function init(force = false): Promise<void> {
    if (initialized.value && !force) return
    loading.value = true
    loadError.value = null
    try {
      await settleWorn(todayString())
      await prefs.load()
      await wardrobe.load()
      await loadDay(todayString(), force)
      await loadHistory()
      initialized.value = true
    } catch (error) {
      loadError.value = error instanceof Error ? error.message : '初始化失败'
    } finally {
      loading.value = false
    }
  }

  async function switchDay(offset: 0 | 1): Promise<void> {
    const target = offset === 0 ? todayString() : addDays(todayString(), 1)
    if (target === date.value) return
    loading.value = true
    try {
      await loadDay(target)
      await loadHistory()
    } catch (error) {
      ui.toast(error instanceof Error ? error.message : '切换日期失败', 'warn')
    } finally {
      loading.value = false
    }
  }

  async function setTransport(next: DayState['transport']): Promise<void> {
    if (!day.value || day.value.transport === next) return
    day.value.transport = next
    await saveDayState(day.value)
    await prefs.patch({ defaultTransport: next })
    await regenerate({ silent: true })
  }

  async function setOccasion(next: DayState['occasion']): Promise<void> {
    if (!day.value || day.value.occasion === next) return
    day.value.occasion = next
    await saveDayState(day.value)
    await regenerate({ silent: true })
  }

  async function switchCity(next: SavedCity): Promise<void> {
    if (!day.value) return
    day.value.cityOverride = next
    await saveDayState(day.value)
    weather.value = await loadWeather(next, date.value)
    await regenerate()
    ui.toast(`已临时切换到${next.name}，仅今天生效`, 'default')
  }

  async function resetCity(): Promise<void> {
    if (!day.value) return
    day.value.cityOverride = null
    await saveDayState(day.value)
    if (!city.value) return
    weather.value = await loadWeather(city.value, date.value)
    await regenerate()
  }

  async function refreshWeather(): Promise<void> {
    if (!city.value) return
    weather.value = await loadWeather(city.value, date.value, true)
    await regenerate()
    ui.toast(
      weather.value.degraded ? '天气暂不可用，已按季节推荐' : '天气已刷新',
      weather.value.degraded ? 'warn' : 'success',
    )
  }

  async function toggleLock(itemId: string): Promise<void> {
    if (!day.value) return
    const locks = new Set(day.value.lockedItemIds)
    if (locks.has(itemId)) locks.delete(itemId)
    else locks.add(itemId)
    day.value.lockedItemIds = [...locks]
    await saveDayState(day.value)
    await regenerate({ lockedItemIds: day.value.lockedItemIds })
    if (locks.has(itemId)) ui.toast('已锁定，重算时保留这件')
  }

  async function dropLock(itemId: string): Promise<void> {
    if (!day.value) return
    day.value.lockedItemIds = day.value.lockedItemIds.filter((id) => id !== itemId)
    await saveDayState(day.value)
    conflicts.value = conflicts.value.filter((c) => c.itemId !== itemId)
    await regenerate({ lockedItemIds: day.value.lockedItemIds })
  }

  function keepConflicts(): void {
    conflicts.value = []
  }

  async function replaceItem(role: SlotRole, itemId: string): Promise<void> {
    const current = activeOutfit.value
    if (!current || !day.value) return
    const refs = current.items.filter((i) => i.slotRole !== role)
    refs.push({ slotRole: role, itemId })
    try {
      const { input } = await buildEngineInput({ lockedItemIds: day.value.lockedItemIds })
      const evaluated = evaluateOutfit(input, refs, current.slot)
      if (!evaluated) return
      const next: Outfit = {
        ...current,
        items: evaluated.items,
        score: evaluated.score,
        scoreBreakdown: evaluated.scoreBreakdown,
        warmth: evaluated.warmth,
        avgFormality: evaluated.avgFormality,
        reasons: evaluated.reasons,
        status: 'edited',
        acceptedAt: null,
      }
      await saveOutfit(next)
      outfits.value = outfits.value.map((o) => (o.id === next.id ? next : o))
      if (day.value.acceptedAt) {
        day.value.acceptedAt = null
        await saveDayState(day.value)
      }
      ui.toast('已换掉这件')
    } catch (error) {
      ui.toast(error instanceof Error ? error.message : '换件失败', 'warn')
    }
  }

  async function rotateOutfit(): Promise<void> {
    const current = activeOutfit.value
    if (!current || !day.value) return
    const others = outfits.value.filter((o) => o.id !== current.id && o.status !== 'dismissed')
    if (current.status !== 'accepted') {
      const dismissed: Outfit = { ...current, status: 'dismissed' }
      await saveOutfit(dismissed)
      outfits.value = outfits.value.map((o) => (o.id === current.id ? dismissed : o))
    }
    if (others.length) {
      activeId.value = others[0].id
      day.value.activeOutfitId = others[0].id
      await saveDayState(day.value)
      return
    }
    await regenerate({
      skipSignatures: [[...current.items.map((i) => i.itemId)].sort().join('|')],
      lockedItemIds: day.value.lockedItemIds,
    })
  }

  async function activateOutfit(id: string): Promise<void> {
    if (!day.value) return
    if (!outfits.value.some((o) => o.id === id)) return
    activeId.value = id
    day.value.activeOutfitId = id
    await saveDayState(day.value)
  }

  async function acceptOutfit(): Promise<void> {    const current = activeOutfit.value
    if (!current || !day.value) return
    if (viewingTomorrow.value) {
      ui.toast('明天还没到，先锁定想穿的单品吧')
      return
    }
    const now = new Date().toISOString()
    const next: Outfit = { ...current, status: 'accepted', acceptedAt: now }
    const siblings = outfits.value.filter(
      (o) => o.id !== current.id && o.status === 'accepted',
    )
    for (const sibling of siblings) {
      const reverted: Outfit = { ...sibling, status: 'presented', acceptedAt: null }
      await saveOutfit(reverted)
      outfits.value = outfits.value.map((o) => (o.id === reverted.id ? reverted : o))
    }
    await saveOutfit(next)
    outfits.value = outfits.value.map((o) => (o.id === next.id ? next : o))
    day.value.acceptedAt = now
    await saveDayState(day.value)
    await loadHistory()
    ui.toast('已采纳，今天就这么穿', 'success')
  }

  async function undoAccept(): Promise<void> {
    const current = activeOutfit.value
    if (!current || !day.value) return
    const next: Outfit = { ...current, status: 'presented', acceptedAt: null }
    await saveOutfit(next)
    outfits.value = outfits.value.map((o) => (o.id === next.id ? next : o))
    day.value.acceptedAt = null
    await saveDayState(day.value)
    await loadHistory()
    ui.toast('已撤销采纳')
  }

  async function submitFeedback(
    type: FeedbackType,
    itemId: string | null,
    note = '',
  ): Promise<boolean> {
    const current = activeOutfit.value
    if (!current || !day.value) return false
    if (type === 'cold' || type === 'hot') {
      const existing = await db.feedbacks.where('outfitId').equals(current.id).toArray()
      if (existing.some((f) => f.type === 'cold' || f.type === 'hot')) {
        ui.toast('这套搭配今天已经反馈过冷暖了')
        return false
      }
      day.value.wAdjust = Math.round(
        Math.min(0.6, Math.max(-0.6, day.value.wAdjust + (type === 'cold' ? 0.15 : -0.15))) * 100,
      ) / 100
    }
    if (type === 'occasion') {
      day.value.formalityAdjust = Math.min(1, day.value.formalityAdjust + 0.5)
    }
    const feedback: Feedback = {
      id: makeId('fb'),
      date: date.value,
      outfitId: current.id,
      itemId,
      type,
      note,
      createdAt: new Date().toISOString(),
    }
    await addFeedback(feedback)
    await saveDayState(day.value)
    if (current.status !== 'accepted' && !viewingTomorrow.value) {
      await regenerate({ lockedItemIds: day.value.lockedItemIds })
      ui.toast('记下了，已经按反馈重算', 'success')
    } else {
      ui.toast('记下了，下次推荐会参考', 'success')
    }
    return true
  }

  async function getCandidates(role: SlotRole): Promise<CandidateList | null> {
    const current = activeOutfit.value
    if (!current || !day.value) return null
    const { input } = await buildEngineInput({ lockedItemIds: day.value.lockedItemIds })
    return rankCandidates(input, current.items, role)
  }

  async function applyOutfitFromHistory(source: Outfit): Promise<void> {
    const current = primaryOutfit.value
    if (!current || !day.value) return
    const refs = source.items.filter((entry) => {
      const item = itemMap.value.get(entry.itemId)
      return item && item.status === 'active'
    })
    if (!refs.length) {
      ui.toast('这套里的单品已不在衣柜中', 'warn')
      return
    }
    try {
      const { input } = await buildEngineInput({ lockedItemIds: [] })
      const evaluated = evaluateOutfit(input, refs, 'primary')
      if (!evaluated) return
      const next: Outfit = {
        ...current,
        items: evaluated.items,
        score: evaluated.score,
        scoreBreakdown: evaluated.scoreBreakdown,
        warmth: evaluated.warmth,
        avgFormality: evaluated.avgFormality,
        reasons: evaluated.reasons,
        status: 'edited',
        acceptedAt: null,
      }
      await saveOutfit(next)
      outfits.value = outfits.value.map((o) => (o.id === next.id ? next : o))
      activeId.value = next.id
      day.value.activeOutfitId = next.id
      day.value.acceptedAt = null
      await saveDayState(day.value)
      ui.toast('已按这套重搭，可以继续换件')
    } catch (error) {
      ui.toast(error instanceof Error ? error.message : '复用失败', 'warn')
    }
  }

  function setOffline(value: boolean): void {
    offline.value = value
  }

  return {
    date,
    day,
    weather,
    snapshot,
    outfits,
    activeId,
    activeOutfit,
    primaryOutfit,
    alternatives,
    acceptedOutfit,
    isAccepted,
    activeItems,
    excluded,
    targets,
    degradedFlags,
    conflicts,
    history,
    loading,
    generating,
    lastGenerationMs,
    loadError,
    initialized,
    offline,
    city,
    transport,
    occasion,
    viewingTomorrow,
    init,
    switchDay,
    setTransport,
    setOccasion,
    switchCity,
    resetCity,
    refreshWeather,
    toggleLock,
    dropLock,
    keepConflicts,
    replaceItem,
    rotateOutfit,
    activateOutfit,
    acceptOutfit,
    undoAccept,
    submitFeedback,
    getCandidates,
    applyOutfitFromHistory,
    setOffline,
    regenerate,
    loadHistory,
    aiStatus,
    aiNotice,
    aiModel,
  }
})
