<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import ItemThumb from './ItemThumb.vue'
import ReasonList from './ReasonList.vue'
import { MATERIAL_LABEL, subcategoryLabel } from '../domain/catalog'
import type { Outfit, SlotRole, WardrobeItem } from '../domain/models'

const props = defineProps<{
  outfit: Outfit | null
  itemMap: Map<string, WardrobeItem>
  lockedIds: string[]
  accepted: boolean
  tomorrow: boolean
  needOuter: boolean
  generating: boolean
}>()

const emit = defineEmits<{
  (e: 'replace', role: SlotRole): void
  (e: 'lock', itemId: string): void
  (e: 'accept'): void
  (e: 'undo'): void
  (e: 'rotate'): void
  (e: 'feedback'): void
}>()

const picking = ref(false)
const showBreakdown = ref(false)

watch(
  () => props.outfit?.id,
  () => {
    picking.value = false
  },
)

const ROLE_LABEL: Record<SlotRole, string> = {
  outer: '外套',
  top: '上装',
  bottom: '下装',
  dress: '连衣裙',
  shoes: '鞋',
  accessory: '配饰',
}

const roles = computed(() => props.outfit?.items.map((i) => i.slotRole) ?? [])
const slots = computed<SlotRole[]>(() => {
  const list: SlotRole[] = []
  if (roles.value.includes('outer') || props.needOuter) list.push('outer')
  if (roles.value.includes('dress')) list.push('dress')
  else list.push('top', 'bottom')
  list.push('shoes')
  return list
})

const itemFor = (role: SlotRole): WardrobeItem | null =>
  props.itemMap.get(props.outfit?.items.find((i) => i.slotRole === role)?.itemId ?? '') ?? null

const scoreText = computed(() => Math.round((props.outfit?.score ?? 0) * 100))
const title = computed(() => {
  if (!props.outfit) return '今日主推'
  return props.outfit.slot === 'primary' ? '今日主推' : `备选 · ${props.outfit.label ?? '换一套'}`
})
const count = computed(() => props.outfit?.items.length ?? 0)
const breakdownRows = computed(() => {
  const b = props.outfit?.scoreBreakdown
  if (!b) return []
  return [
    { key: '天气适配', value: b.weather, weight: '32%' },
    { key: '场合匹配', value: b.occasion, weight: '20%' },
    { key: '配色协调', value: b.color, weight: '20%' },
    { key: '新鲜度', value: b.novelty, weight: '14%' },
    { key: '个人偏好', value: b.preference, weight: '14%' },
  ]
})

function onTile(role: SlotRole) {
  emit('replace', role)
  picking.value = false
}

const materialLabel = (role: SlotRole) => {
  const item = itemFor(role)
  if (!item?.materials.length) return ''
  return MATERIAL_LABEL[item.materials[0]] ?? ''
}

</script>

<template>
  <section class="board card" :class="{ 'is-generating': generating }">
    <template v-if="outfit">
      <header class="board__head">
        <div>
          <p class="eyebrow">{{ title }}</p>
          <h2 class="board__title">
            {{ count }} 件
            <span class="board__warmth amount">W {{ outfit.warmth.toFixed(2) }}</span>
          </h2>
        </div>
        <button type="button" class="score" @click="showBreakdown = !showBreakdown">
          <span class="score__value amount">{{ scoreText }}</span>
          <span class="score__label">适配度</span>
        </button>
      </header>

      <transition name="fade">
        <div v-if="showBreakdown" class="breakdown">
          <div v-for="row in breakdownRows" :key="row.key" class="breakdown__row">
            <span class="breakdown__name">{{ row.key }}</span>
            <div class="breakdown__bar">
              <span :style="{ width: `${Math.round(row.value * 100)}%` }"></span>
            </div>
            <span class="breakdown__value amount">{{ Math.round(row.value * 100) }}</span>
            <span class="breakdown__weight">{{ row.weight }}</span>
          </div>
          <p v-if="outfit.scoreBreakdown.penalty" class="breakdown__penalty">
            扣分项 −{{ outfit.scoreBreakdown.penalty }}（雨天 / 近期穿过 / 与昨日重复）
          </p>
          <p class="breakdown__note">五维加权后减去扣分项，分数只用于排序，不用来做唯一判断。</p>
        </div>
      </transition>

      <div class="grid" :class="{ 'is-picking': picking }">
        <div
          v-for="role in slots"
          :key="role"
          class="tile"
          :class="{ 'tile--empty': !itemFor(role) }"
          @click="onTile(role)"
        >
          <template v-if="itemFor(role)">
            <ItemThumb :item="itemFor(role)" :role-label="ROLE_LABEL[role]" />
            <button
              type="button"
              class="tile__lock"
              :class="{ 'is-locked': lockedIds.includes(itemFor(role)!.id) }"
              :title="lockedIds.includes(itemFor(role)!.id) ? '解除锁定' : '锁定这件'"
              @click.stop="emit('lock', itemFor(role)!.id)"
            >
              <AppIcon name="lock" :size="13" />
            </button>
            <div class="tile__bar">
              <div class="tile__text">
                <p class="tile__name">{{ itemFor(role)?.name }}</p>
                <p class="tile__sub">
                  {{ subcategoryLabel(itemFor(role)!.subcategory) }}
                  <template v-if="materialLabel(role)">· {{ materialLabel(role) }}</template>
                </p>
              </div>
            </div>
            <span v-if="picking" class="tile__swap">
              <AppIcon name="swap" :size="13" /> 换这件
            </span>
          </template>
          <div v-else class="tile__placeholder">
            <AppIcon name="plus" :size="20" />
            <span>补{{ ROLE_LABEL[role] }}</span>
            <p>该槽位暂无单品</p>
          </div>
        </div>
      </div>

      <ReasonList :reasons="outfit.reasons" class="board__reasons" />

      <div class="board__actions">
        <button
          v-if="!accepted"
          type="button"
          class="btn btn--primary board__accept"
          :disabled="tomorrow"
          @click="emit('accept')"
        >
          <AppIcon name="check" :size="17" />
          {{ tomorrow ? '明天还不能采纳' : '就穿这套' }}
        </button>
        <button v-else type="button" class="btn btn--soft board__accept" @click="emit('undo')">
          <AppIcon name="check" :size="17" />
          已采纳 · 可撤销
        </button>
        <button type="button" class="btn btn--ghost" @click="picking = !picking">
          <AppIcon name="swap" :size="16" />
          {{ picking ? '取消换件' : '换一件' }}
        </button>
        <button type="button" class="btn btn--ghost" @click="emit('rotate')">
          <AppIcon name="refresh" :size="16" />
          整套换
        </button>
      </div>

      <div class="board__foot">
        <button type="button" class="board__feedback" @click="emit('feedback')">
          <AppIcon name="bell" :size="13" />
          穿得怎么样？留一条反馈
        </button>
        <span v-if="picking" class="board__tip">点任意单品打开同类候选</span>
      </div>
    </template>

    <div v-else class="board__skeleton">
      <div class="skeleton" style="width: 40%; height: 16px"></div>
      <div class="grid" style="margin-top: 16px">
        <div v-for="i in 4" :key="i" class="skeleton" style="aspect-ratio: 1"></div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.board {
  padding: 14px 14px 10px;
  position: relative;
  overflow: hidden;
}

.board.is-generating::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 50%, rgba(244, 239, 229, 0.5));
  pointer-events: none;
}

.board__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.board__title {
  font-size: 21px;
  margin-top: 3px;
}

.board__warmth {
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--ink-faint);
  margin-left: 6px;
}

.score {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 62px;
  padding: 7px 10px 6px;
  border-radius: 14px;
  background: var(--olive-soft);
  color: var(--olive-deep);
}

.score__value {
  font-family: var(--font-display);
  font-size: 25px;
  line-height: 1;
}

.score__label {
  font-size: 9.5px;
  letter-spacing: 0.12em;
  margin-top: 3px;
  opacity: 0.75;
}

.breakdown {
  margin-top: 13px;
  padding: 12px 13px;
  border-radius: 14px;
  background: var(--paper-deep);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.breakdown__row {
  display: grid;
  grid-template-columns: 62px 1fr 26px 34px;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ink-soft);
}

.breakdown__bar {
  height: 5px;
  border-radius: 999px;
  background: rgba(34, 37, 31, 0.08);
  overflow: hidden;
}

.breakdown__bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--olive);
}

.breakdown__value {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.breakdown__weight {
  text-align: right;
  color: var(--ink-faint);
  font-size: 10px;
}

.breakdown__penalty {
  font-size: 11px;
  color: var(--clay);
}

.breakdown__note {
  font-size: 10.5px;
  color: var(--ink-faint);
  line-height: 1.6;
}

.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}

.tile :deep(.thumb) {
  aspect-ratio: 1.12;
}

.tile {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  background: var(--paper);
  cursor: pointer;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease;
}

.tile:hover {
  transform: translateY(-2px);
}

.grid.is-picking .tile {
  box-shadow: 0 0 0 2px var(--olive) inset;
}

.tile__bar {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 7px 9px 8px;
}

.tile__text {
  min-width: 0;
  flex: 1;
}

.tile__name {
  font-size: 12.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tile__sub {
  font-size: 10px;
  color: var(--ink-faint);
  letter-spacing: 0.02em;
}

.tile__lock {
  position: absolute;
  top: 7px;
  right: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(255, 253, 248, 0.82);
  color: rgba(34, 37, 31, 0.34);
  flex-shrink: 0;
  z-index: 2;
  backdrop-filter: blur(4px);
}

.tile__lock.is-locked {
  background: var(--ink);
  color: #f7f2e6;
}

.tile__lock:hover {
  color: var(--ink);
}

.tile__swap {
  position: absolute;
  top: 8px;
  right: 8px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 7px;
  border-radius: 999px;
  background: rgba(34, 37, 31, 0.72);
  color: #f8f4e8;
  font-size: 10px;
  backdrop-filter: blur(4px);
}

.tile--empty {
  border: 1.5px dashed var(--line-strong);
  background: rgba(255, 253, 248, 0.5);
}

.tile__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  aspect-ratio: 1;
  color: var(--ink-faint);
  font-size: 12px;
}

.tile__placeholder p {
  font-size: 10px;
  color: var(--ink-faint);
  opacity: 0.75;
}

.board__reasons {
  margin-top: 6px;
}

.board__actions {
  display: flex;
  gap: 7px;
  margin-top: 12px;
}

.board__actions .btn {
  padding: 0 13px;
  font-size: 13px;
  min-height: 44px;
}

.board__accept {
  flex: 1.25;
  min-width: 0;
}

.board__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 9px;
  min-height: 18px;
}

.board__feedback {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--ink-faint);
}

.board__feedback:hover {
  color: var(--olive-deep);
}

.board__tip {
  font-size: 10.5px;
  color: var(--olive);
}

.board__skeleton {
  padding: 4px 0;
}

@media (max-width: 699px) {
  .grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .tile :deep(.thumb) {
    aspect-ratio: 1;
  }

  .tile__bar {
    justify-content: center;
    padding: 5px 4px 6px;
  }

  .tile__name {
    font-size: 10.5px;
    text-align: center;
  }

  .tile__sub {
    display: none;
  }

  .tile__lock {
    width: 20px;
    height: 20px;
    top: 4px;
    right: 4px;
  }

  .tile__lock :deep(svg) {
    width: 11px;
    height: 11px;
  }

  .tile__swap {
    top: 4px;
    left: 4px;
    right: auto;
    font-size: 9px;
    padding: 2px 5px;
  }

  .tile__placeholder {
    aspect-ratio: 1;
    gap: 2px;
    font-size: 9.5px;
    padding: 4px;
    text-align: center;
  }

  .tile__placeholder p {
    display: none;
  }

  .board__title {
    font-size: 19px;
  }

  .board__reasons {
    margin-top: 0;
  }

  .board__actions {
    margin-top: 8px;
  }

  .board__actions .btn {
    padding: 0 10px;
    font-size: 12.5px;
    min-height: 42px;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
