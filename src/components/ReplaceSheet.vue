<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseSheet from './BaseSheet.vue'
import ItemThumb from './ItemThumb.vue'
import AppIcon from './AppIcon.vue'
import { ROLE_LABEL } from '../domain/labels'
import type { CandidateList } from '../recommend/types'
import type { SlotRole, WardrobeItem } from '../domain/models'

const props = defineProps<{
  open: boolean
  role: SlotRole | null
  currentItem: WardrobeItem | null
  itemMap: Map<string, WardrobeItem>
  list: CandidateList | null
  loading: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', itemId: string): void
}>()

const showAll = ref(false)
watch(
  () => [props.open, props.role],
  () => {
    showAll.value = false
  },
)
const allCandidates = computed(() => props.list?.candidates ?? [])
const candidates = computed(() =>
  showAll.value ? allCandidates.value : allCandidates.value.slice(0, 8),
)
const excluded = computed(() => props.list?.excluded ?? [])
const roleLabel = computed(() => (props.role ? ROLE_LABEL[props.role] : ''))
const title = computed(() =>
  props.currentItem ? `换掉「${props.currentItem.name}」` : `补一件${roleLabel.value}`,
)

function itemOf(id: string): WardrobeItem | null {
  return props.itemMap.get(id) ?? null
}

function reasonOf(itemId: string): string {
  const item = props.itemMap.get(itemId)
  return item?.name ?? '已排除的单品'
}
</script>

<template>
  <BaseSheet :open="open" :title="title" @close="emit('close')">
    <template #subtitle>
      <p class="sub">
        同类
        <span class="amount">{{ allCandidates.length }}</span>
        件 · 按适配度排序，点一下就能换上
      </p>
    </template>

    <div v-if="loading" class="stack">
      <div v-for="i in 3" :key="i" class="skeleton" style="height: 76px"></div>
    </div>

    <div v-else-if="!candidates.length" class="empty">
      <p>该类别暂无其他可选单品</p>
      <router-link class="btn btn--ghost btn--sm" to="/wardrobe/new" style="margin-top: 12px">
        去添加一件
      </router-link>
    </div>

    <ul v-else class="candidates">
      <li v-for="candidate in candidates" :key="candidate.itemId" class="candidate">
        <button type="button" class="candidate__main" @click="emit('select', candidate.itemId)">
          <ItemThumb :item="itemOf(candidate.itemId)" class="candidate__thumb" />
          <div class="candidate__body">
            <p class="candidate__name">{{ itemOf(candidate.itemId)?.name ?? '同类单品' }}</p>
            <div class="candidate__tags">
              <span v-for="tag in candidate.tags" :key="tag" class="tag">{{ tag }}</span>
            </div>
            <p class="candidate__note">{{ candidate.note }}</p>
          </div>
          <div class="candidate__score">
            <span class="amount">{{ Math.round(candidate.score * 100) }}</span>
            <small>适配</small>
          </div>
        </button>
      </li>
    </ul>

    <button
      v-if="allCandidates.length > candidates.length"
      type="button"
      class="more-btn"
      @click="showAll = true"
    >
      展开全部 {{ allCandidates.length }} 件
    </button>

    <div v-if="excluded.length" class="excluded">
      <p class="excluded__title">
        <AppIcon name="info" :size="13" />
        这些被排除了
      </p>
      <div v-for="entry in excluded" :key="`${entry.itemId}-${entry.rule}`" class="excluded__row">
        <span class="excluded__rule">{{ entry.rule }}</span>
        <span class="excluded__reason">{{ reasonOf(entry.itemId) }} · {{ entry.reason }}</span>
      </div>
    </div>
  </BaseSheet>
</template>

<style scoped>
.sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-faint);
}

.candidates {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.candidate__main {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 8px;
  border-radius: 16px;
  text-align: left;
  transition: background 0.16s ease;
}

.candidate__main:hover {
  background: var(--paper);
}

.candidate__thumb {
  width: 66px;
  flex-shrink: 0;
}

.candidate__body {
  flex: 1;
  min-width: 0;
}

.candidate__name {
  font-size: 14px;
  margin-bottom: 4px;
}

.candidate__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.candidate__note {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--ink-faint);
}

.candidate__score {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 40px;
  color: var(--olive-deep);
}

.candidate__score span {
  font-family: var(--font-display);
  font-size: 20px;
  line-height: 1;
}

.candidate__score small {
  font-size: 9px;
  color: var(--ink-faint);
  letter-spacing: 0.08em;
}

.more-btn {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 9px;
  border-radius: 10px;
  background: var(--paper);
  font-size: 12px;
  color: var(--ink-soft);
}

.excluded {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--line);
}

.excluded__title {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--ink-faint);
  margin-bottom: 8px;
}

.excluded__row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 3px 0;
  font-size: 11.5px;
  color: var(--ink-faint);
}

.excluded__rule {
  padding: 0 5px;
  border-radius: 4px;
  background: var(--paper-deep);
  font-size: 10px;
  color: var(--ink-soft);
}

.excluded__reason {
  flex: 1;
}
</style>
