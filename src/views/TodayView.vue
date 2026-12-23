<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import CitySheet from '../components/CitySheet.vue'
import EmptyWardrobe from '../components/EmptyWardrobe.vue'
import FeedbackSheet from '../components/FeedbackSheet.vue'
import OccasionSwitch from '../components/OccasionSwitch.vue'
import OutfitBoard from '../components/OutfitBoard.vue'
import OutfitMini from '../components/OutfitMini.vue'
import ReplaceSheet from '../components/ReplaceSheet.vue'
import TransportSwitch from '../components/TransportSwitch.vue'
import WeatherCard from '../components/WeatherCard.vue'
import { clockNow, formatDateCN, weekdayCN } from '../domain/catalog'
import type { FeedbackType, Outfit, SavedCity, SlotRole, Transport } from '../domain/models'
import type { CandidateList } from '../recommend/types'
import { usePrefsStore } from '../stores/prefs'
import { useTodayStore } from '../stores/today'
import { useUiStore } from '../stores/ui'
import { useWardrobeStore } from '../stores/wardrobe'
import { relativeTime } from '../services/weather'

const today = useTodayStore()
const wardrobe = useWardrobeStore()
const prefs = usePrefsStore()
const ui = useUiStore()

const clock = clockNow()
const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了，先看一眼明天'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

const replaceOpen = ref(false)
const replaceRole = ref<SlotRole | null>(null)
const candidateList = ref<CandidateList | null>(null)
const candidateLoading = ref(false)
const feedbackOpen = ref(false)
const cityOpen = ref(false)

const ready = computed(() => wardrobe.readyForRecommendation)
const showEmpty = computed(() => !today.loading && !ready.value)
const showBoard = computed(() => !today.loading && ready.value && Boolean(today.activeOutfit))
const ageLabel = computed(() =>
  today.weather ? relativeTime(today.weather.fetchedAt) : '等待天气数据',
)

const currentReplaceItem = computed(() => {
  const role = replaceRole.value
  const outfit = today.activeOutfit
  if (!role || !outfit) return null
  const entry = outfit.items.find((i) => i.slotRole === role)
  return entry ? wardrobe.byId.get(entry.itemId) ?? null : null
})

const activeIsPrimary = computed(
  () => today.activeOutfit?.id === today.primaryOutfit?.id,
)

async function openReplace(role: SlotRole) {
  replaceRole.value = role
  replaceOpen.value = true
  candidateList.value = null
  candidateLoading.value = true
  try {
    candidateList.value = await today.getCandidates(role)
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '候选加载失败', 'warn')
  } finally {
    candidateLoading.value = false
  }
}

async function selectCandidate(itemId: string) {
  if (!replaceRole.value) return
  await today.replaceItem(replaceRole.value, itemId)
  replaceOpen.value = false
}

async function onFeedback(payload: { type: FeedbackType; itemId: string | null; note: string }) {
  const ok = await today.submitFeedback(payload.type, payload.itemId, payload.note)
  if (ok) feedbackOpen.value = false
}

async function chooseCity(city: SavedCity) {
  await today.switchCity(city)
  cityOpen.value = false
}

async function saveCity(city: SavedCity) {
  const id = await prefs.addCity(
    { name: city.name, label: city.label, lat: city.lat, lon: city.lon },
    false,
  )
  await today.switchCity({ ...city, id })
  cityOpen.value = false
  ui.toast('已存为常用城市')
}

async function changeTransport(value: Transport) {
  await today.setTransport(value)
}

async function reuse(outfit: Outfit) {
  await today.applyOutfitFromHistory(outfit)
}

function shortDate(date: string) {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`
}

function summary(outfit: Outfit) {
  return outfit.items
    .map((entry) => wardrobe.byId.get(entry.itemId)?.name ?? '')
    .filter(Boolean)
    .join(' · ')
}
</script>

<template>
  <div class="page page--wide today">
    <header class="today__head">
      <div>
        <p class="eyebrow">
          {{ clock }} · {{ today.city?.name ?? '未选城市' }} · {{ formatDateCN(today.date) }}
          {{ weekdayCN(today.date) }}
        </p>
        <div class="today__title-row">
          <h1 class="today__greeting">{{ greeting }}</h1>
          <span v-if="today.viewingTomorrow" class="chip chip--olive">明天</span>
          <span v-else-if="today.acceptedOutfit" class="chip chip--olive">今天已采纳</span>
        </div>
      </div>
      <div class="today__switch">
        <button
          type="button"
          class="today__switch-btn"
          :class="{ 'is-active': !today.viewingTomorrow }"
          @click="today.switchDay(0)"
        >
          今天
        </button>
        <button
          type="button"
          class="today__switch-btn"
          :class="{ 'is-active': today.viewingTomorrow }"
          @click="today.switchDay(1)"
        >
          明天
        </button>
      </div>
    </header>

    <div class="today__grid">
      <div class="today__left">
        <WeatherCard
          :snapshot="today.snapshot"
          :city-name="today.city?.name ?? ''"
          :city-badge="today.day?.cityOverride ? '临时' : (today.city?.label ?? '')"
          :stale="today.weather?.stale ?? false"
          :degraded="today.weather?.degraded ?? false"
          :error="today.offline ? '离线：展示缓存天气' : (today.weather?.error ?? null)"
          :age-label="ageLabel"
          :loading="today.loading"
          :tomorrow="today.viewingTomorrow"
          @open-city="cityOpen = true"
          @refresh="today.refreshWeather()"
        />

        <section v-if="today.targets" class="basis card">
          <div class="basis__head">
            <h2 class="basis__title">今天的推荐依据</h2>
            <span class="basis__meta">同一输入必得同一结果</span>
          </div>
          <div class="basis__grid">
            <div class="basis__item">
              <span>保暖目标</span>
              <strong class="amount">{{ today.targets.warmthLo }}–{{ today.targets.warmthHi }}</strong>
            </div>
            <div class="basis__item">
              <span>通勤修正</span>
              <strong class="amount">+{{ today.targets.transportAdjust }}°</strong>
            </div>
            <div class="basis__item">
              <span>目标正式度</span>
              <strong class="amount">{{ today.targets.targetFormality }} / 5</strong>
            </div>
            <div class="basis__item">
              <span>早晚温差</span>
              <strong class="amount">{{ Math.round(today.targets.tempDiff) }}°</strong>
            </div>
          </div>
          <p class="basis__note">
            体感 {{ today.targets.tEffLow.toFixed(1) }}° 起步，按 {{ today.targets.needOuter ? '可脱的外套' : '单层穿搭' }}
            组织；当前这套保暖为 {{ today.activeOutfit?.warmth.toFixed(2) ?? '—' }}。
          </p>
        </section>

        <div class="today__context">
          <TransportSwitch
            :model-value="today.transport"
            :disabled="today.generating"
            @update:model-value="changeTransport"
          />
          <div class="today__occasion">
            <OccasionSwitch
              :model-value="today.occasion"
              @update:model-value="today.setOccasion"
            />
            <span v-if="today.generating" class="today__recalc">重算中…</span>
          </div>
        </div>

        <div v-if="today.outfits.length && today.conflicts.length" class="notice notice--clay">
          <p class="notice__title">
            <AppIcon name="lock" :size="14" />
            锁定的单品与今天冲突
          </p>
          <div
            v-for="conflict in today.conflicts"
            :key="conflict.itemId"
            class="notice__row"
          >
            <span>{{ wardrobe.byId.get(conflict.itemId)?.name ?? '锁定单品' }} · {{ conflict.reason }}</span>
            <button type="button" class="notice__action" @click="today.dropLock(conflict.itemId)">
              换掉这件
            </button>
          </div>
          <button type="button" class="notice__keep" @click="today.keepConflicts()">
            保留锁定，接受今天的不完美
          </button>
        </div>

        <p v-if="today.loadError" class="notice notice--clay">
          {{ today.loadError }}
          <button type="button" class="notice__action" @click="today.init(true)">重试</button>
        </p>

        <div v-if="wardrobe.gaps.length" class="gaps">
          <AppIcon name="sparkle" :size="13" />
          <span>{{ wardrobe.gaps[0] }}</span>
          <router-link to="/wardrobe" class="gaps__link">查看衣柜</router-link>
        </div>
      </div>

      <div class="today__right">
        <div v-if="today.loading" class="card board-loading">
          <div class="skeleton" style="width: 38%; height: 16px"></div>
          <div class="board-loading__grid">
            <div v-for="i in 4" :key="i" class="skeleton"></div>
          </div>
        </div>

        <EmptyWardrobe v-else-if="showEmpty" :item-count="wardrobe.items.length" />

        <OutfitBoard
          v-else-if="showBoard"
          :outfit="today.activeOutfit"
          :item-map="wardrobe.byId"
          :locked-ids="today.day?.lockedItemIds ?? []"
          :accepted="today.activeOutfit?.status === 'accepted'"
          :tomorrow="today.viewingTomorrow"
          :need-outer="today.targets?.needOuter ?? false"
          :generating="today.generating"
          @replace="openReplace"
          @lock="today.toggleLock"
          @accept="today.acceptOutfit"
          @undo="today.undoAccept"
          @rotate="today.rotateOutfit"
          @feedback="feedbackOpen = true"
        />

        <div v-else class="card empty">
          <p>今天还没生成搭配，检查衣柜后再试一次。</p>
          <button type="button" class="btn btn--soft btn--sm" style="margin-top: 10px" @click="today.regenerate()">
            重新生成
          </button>
        </div>

        <div v-if="showBoard && today.degradedFlags.length" class="notice">
          <p class="notice__title">
            <AppIcon name="info" :size="14" />
            推荐已降级
          </p>
          <p v-for="flag in today.degradedFlags" :key="flag" class="notice__line">{{ flag }}</p>
        </div>

        <div v-if="showBoard && today.aiStatus === 'applied'" class="ai-note">
          <AppIcon name="sparkle" :size="14" />
          <span>大模型参与挑选{{ today.aiModel ? ` · ${today.aiModel}` : '' }}</span>
          <span v-if="today.aiNotice" class="ai-note__sub">{{ today.aiNotice }}</span>
        </div>
        <div v-else-if="showBoard && today.aiStatus === 'fallback'" class="notice notice--ai">
          <p class="notice__title">
            <AppIcon name="info" :size="14" />
            大模型已降级
          </p>
          <p class="notice__line">{{ today.aiNotice || '调用失败，已使用规则引擎结果' }}</p>
        </div>

        <div v-if="!activeIsPrimary && today.activeOutfit" class="back-primary">
          <button type="button" @click="today.activateOutfit(today.primaryOutfit?.id ?? '')">
            <AppIcon name="chevron-left" :size="13" />
            回到主推
          </button>
        </div>

        <section v-if="today.alternatives.length && ready" class="section alts">
          <div class="section-head">
            <h2 class="section-title">备选 {{ today.alternatives.length }} 套</h2>
            <span class="section-meta">至少在一个维度上不同</span>
          </div>
          <div class="alts__list">
            <button
              v-for="alt in today.alternatives"
              :key="alt.id"
              type="button"
              class="alt card"
              :class="{ 'is-active': alt.id === today.activeOutfit?.id }"
              @click="today.activateOutfit(alt.id)"
            >
              <div class="alt__head">
                <span class="chip chip--olive">{{ alt.label ?? '换一套' }}</span>
                <span class="alt__score amount">{{ Math.round(alt.score * 100) }}</span>
              </div>
              <OutfitMini :outfit="alt" :item-map="wardrobe.byId" />
              <p class="alt__summary">{{ summary(alt) }}</p>
              <p class="alt__meta">
                W {{ alt.warmth.toFixed(1) }} · 正式度 {{ alt.avgFormality.toFixed(1) }}
              </p>
            </button>
          </div>
        </section>

        <section v-if="today.history.length" class="section history">
          <div class="section-head">
            <h2 class="section-title">近 14 天穿过</h2>
            <span class="section-meta">点一套可直接复用</span>
          </div>
          <div class="history__strip">
            <button
              v-for="outfit in today.history"
              :key="outfit.id"
              type="button"
              class="history__item"
              @click="reuse(outfit)"
            >
              <OutfitMini :outfit="outfit" :item-map="wardrobe.byId" :max="3" />
              <span class="history__date">{{ shortDate(outfit.date) }}</span>
            </button>
          </div>
        </section>
      </div>
    </div>

    <footer class="today__foot">
      <p>数据只存在这台设备的浏览器里。</p>
      <router-link to="/settings" class="today__foot-link">
        导出备份
        <AppIcon name="chevron" :size="12" />
      </router-link>
    </footer>

    <ReplaceSheet
      :open="replaceOpen"
      :role="replaceRole"
      :current-item="currentReplaceItem"
      :item-map="wardrobe.byId"
      :list="candidateList"
      :loading="candidateLoading"
      @close="replaceOpen = false"
      @select="selectCandidate"
    />

    <FeedbackSheet
      :open="feedbackOpen"
      :outfit="today.activeOutfit"
      :item-map="wardrobe.byId"
      @close="feedbackOpen = false"
      @submit="onFeedback"
    />

    <CitySheet
      :open="cityOpen"
      :cities="prefs.profile?.cities ?? []"
      :active-city-id="today.city?.id ?? ''"
      :temp-city-name="today.day?.cityOverride?.name ?? ''"
      @close="cityOpen = false"
      @select="chooseCity"
      @save="saveCity"
    />
  </div>
</template>

<style scoped>
.today {
  padding-bottom: 8px;
}

.today__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}

.today__greeting {
  font-size: 24px;
  line-height: 1.2;
  margin-top: 2px;
}

.today__title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}

.today__switch {
  display: flex;
  gap: 3px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(255, 253, 248, 0.7);
  border: 1px solid var(--line);
  flex-shrink: 0;
}

.today__switch-btn {
  padding: 6px 13px;
  border-radius: 999px;
  font-size: 12.5px;
  color: var(--ink-soft);
}

.today__switch-btn.is-active {
  background: var(--ink);
  color: #f7f2e6;
}

.today__grid {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.today__left,
.today__right {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.basis {
  display: none;
}

.today__occasion {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.today__recalc {
  font-size: 10.5px;
  color: var(--olive);
  letter-spacing: 0.04em;
  animation: pulse 1.2s ease infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.45;
  }
}

.notice {
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--olive-soft);
  color: var(--olive-deep);
  font-size: 12px;
  line-height: 1.65;
}

.notice--clay {
  background: var(--clay-soft);
  color: #8d4b32;
}

.notice--ai {
  margin-top: 10px;
}

.ai-note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--olive-soft);
  color: var(--olive-deep);
  font-size: 11.5px;
}

.ai-note__sub {
  color: var(--ink-faint);
  font-size: 11px;
}

.notice__title {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 500;
  margin-bottom: 4px;
}

.notice__line + .notice__line {
  margin-top: 2px;
}

.notice__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11.5px;
}

.notice__action {
  flex-shrink: 0;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.6);
  font-size: 11px;
  color: inherit;
}

.notice__keep {
  margin-top: 6px;
  font-size: 11px;
  opacity: 0.8;
  text-decoration: underline;
}

.gaps {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  border-radius: 12px;
  background: rgba(255, 253, 248, 0.55);
  border: 1px dashed var(--line-strong);
  font-size: 11.5px;
  color: var(--ink-soft);
}

.gaps__link {
  margin-left: auto;
  color: var(--olive-deep);
  font-size: 11px;
}

.board-loading {
  padding: 20px;
}

.board-loading__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 16px;
}

.board-loading__grid > div {
  aspect-ratio: 1;
}

.back-primary {
  display: flex;
  justify-content: flex-end;
}

.back-primary button {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
  color: var(--ink-faint);
}

.alts__list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.alt {
  padding: 11px;
  border-radius: 18px;
  text-align: left;
  transition:
    border-color 0.16s ease,
    transform 0.16s ease;
}

.alt:hover {
  transform: translateY(-2px);
}

.alt.is-active {
  border-color: var(--olive);
  box-shadow: 0 0 0 1px var(--olive);
}

.alt__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 7px;
}

.alt__score {
  font-family: var(--font-display);
  font-size: 15px;
  color: var(--ink-soft);
}

.alt__summary {
  margin-top: 7px;
  font-size: 10.5px;
  color: var(--ink-soft);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 30px;
}

.alt__meta {
  margin-top: 3px;
  font-size: 10px;
  color: var(--ink-faint);
}

.history__strip {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: none;
}

.history__strip::-webkit-scrollbar {
  display: none;
}

.history__item {
  position: relative;
  flex: 0 0 132px;
  padding: 6px;
  border-radius: 13px;
  background: var(--card);
  border: 1px solid var(--line);
}

.history__date {
  display: block;
  margin-top: 5px;
  font-size: 9.5px;
  color: var(--ink-faint);
  letter-spacing: 0.04em;
  text-align: center;
}

.today__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 26px;
  padding-top: 14px;
  border-top: 1px dashed var(--line);
  font-size: 11px;
  color: var(--ink-faint);
}

.today__foot-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--ink-soft);
}

@media (min-width: 900px) {
  .basis {
    display: block;
    padding: 14px 16px;
    border-radius: var(--radius-lg);
  }

  .basis__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }

  .basis__title {
    font-size: 14px;
  }

  .basis__meta {
    font-size: 9.5px;
    color: var(--ink-faint);
  }

  .basis__grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 9px;
  }

  .basis__item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 10.5px;
    color: var(--ink-faint);
  }

  .basis__item strong {
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 500;
    color: var(--ink);
  }

  .basis__note {
    margin-top: 10px;
    font-size: 10.5px;
    line-height: 1.7;
    color: var(--ink-soft);
  }

  .today__greeting {
    font-size: 36px;
  }

  .today__grid {
    display: grid;
    grid-template-columns: 336px minmax(0, 1fr);
    align-items: start;
    gap: 24px;
  }

  .today__left,
  .today__right {
    gap: 14px;
  }

  .alts__list {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
