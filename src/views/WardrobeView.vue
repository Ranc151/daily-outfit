<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import BaseSheet from '../components/BaseSheet.vue'
import ItemThumb from '../components/ItemThumb.vue'
import { CATEGORIES, MATERIAL_LABEL, SEASONS, subcategoryLabel } from '../domain/catalog'
import { STATUS_LABEL } from '../domain/catalog'
import type { WardrobeItem } from '../domain/models'
import { usePrefsStore } from '../stores/prefs'
import { useUiStore } from '../stores/ui'
import { useWardrobeStore } from '../stores/wardrobe'

const wardrobe = useWardrobeStore()
const prefs = usePrefsStore()
const ui = useUiStore()
const router = useRouter()

const filterOpen = ref(false)
const batchMode = ref(false)

const storageText = computed(() => {
  if (!prefs.storage) return '本地存储'
  const mb = prefs.storage.usage / 1024 / 1024
  return mb >= 1 ? `本地 ${mb.toFixed(1)} MB` : `本地 ${Math.max(1, Math.round(mb * 1024))} KB`
})

const selectedCount = computed(() => wardrobe.selection.length)
const allSelected = computed(
  () => wardrobe.filtered.length > 0 && selectedCount.value === wardrobe.filtered.length,
)

const FORMALITY_OPTIONS = [
  { value: '1', label: '居家' },
  { value: '2', label: '休闲' },
  { value: '3', label: '智能休闲' },
  { value: '4', label: '商务' },
  { value: '5', label: '礼服' },
]

function openItem(item: WardrobeItem) {
  if (batchMode.value) {
    wardrobe.toggleSelect(item.id)
    return
  }
  router.push(`/wardrobe/${item.id}`)
}

function toggleBatch() {
  batchMode.value = !batchMode.value
  wardrobe.selection = []
}

function toggleAll() {
  if (allSelected.value) wardrobe.selection = []
  else wardrobe.selection = wardrobe.filtered.map((i) => i.id)
}

async function batchStatus(status: 'active' | 'stored') {
  if (!wardrobe.selection.length) return
  await wardrobe.setStatus([...wardrobe.selection], status)
  ui.toast(status === 'stored' ? '已换季收纳' : '已恢复在用', 'success')
  batchMode.value = false
}

async function batchDelete() {
  if (!wardrobe.selection.length) return
  if (!window.confirm(`确定删除选中的 ${wardrobe.selection.length} 件衣物？此操作不可撤销。`)) return
  await wardrobe.removeMany([...wardrobe.selection])
  ui.toast('已删除', 'success')
  batchMode.value = false
}

const activeFilterCount = computed(() => {
  let count = 0
  if (wardrobe.filters.category !== 'all') count += 1
  if (wardrobe.filters.color !== 'all') count += 1
  if (wardrobe.filters.season !== 'all') count += 1
  if (wardrobe.filters.formality !== 'all') count += 1
  return count
})
</script>

<template>
  <div class="page page--wide wardrobe">
    <header class="wardrobe__head">
      <div>
        <p class="eyebrow">{{ storageText }}</p>
        <h1 class="wardrobe__title">我的衣柜</h1>
        <p class="wardrobe__count">
          {{ wardrobe.items.length }} 件
          <span v-if="wardrobe.activeItems.length !== wardrobe.items.length">
            · 在用 {{ wardrobe.activeItems.length }}
          </span>
        </p>
      </div>
      <div class="wardrobe__actions">
        <button type="button" class="icon-btn" :class="{ 'is-on': batchMode }" @click="toggleBatch">
          <AppIcon name="grid" :size="17" />
        </button>
        <router-link to="/wardrobe/new" class="icon-btn icon-btn--add" aria-label="添加衣物">
          <AppIcon name="plus" :size="18" />
        </router-link>
      </div>
    </header>

    <p v-if="wardrobe.gaps.length" class="gaps">
      <AppIcon name="sparkle" :size="13" />
      {{ wardrobe.gaps[0] }}
    </p>

    <div class="tabs">
      <button
        type="button"
        class="tab"
        :class="{ 'is-active': wardrobe.filters.category === 'all' }"
        @click="wardrobe.filters.category = 'all'"
      >
        全部
      </button>
      <button
        v-for="category in CATEGORIES"
        :key="category.value"
        type="button"
        class="tab"
        :class="{ 'is-active': wardrobe.filters.category === category.value }"
        @click="wardrobe.filters.category = category.value"
      >
        {{ category.label }}
      </button>
      <button type="button" class="tab tab--filter" @click="filterOpen = true">
        <AppIcon name="settings" :size="13" />
        筛选
        <span v-if="activeFilterCount" class="tab__badge">{{ activeFilterCount }}</span>
      </button>
    </div>

    <div v-if="batchMode" class="batch">
      <button type="button" class="batch__all" @click="toggleAll">
        {{ allSelected ? '取消全选' : '全选' }}
      </button>
      <span class="batch__count">已选 {{ selectedCount }}</span>
      <div class="batch__actions">
        <button type="button" class="btn btn--ghost btn--sm" :disabled="!selectedCount" @click="batchStatus('stored')">
          换季收纳
        </button>
        <button type="button" class="btn btn--ghost btn--sm" :disabled="!selectedCount" @click="batchStatus('active')">
          恢复在用
        </button>
        <button type="button" class="btn btn--danger btn--sm" :disabled="!selectedCount" @click="batchDelete">
          删除
        </button>
      </div>
    </div>

    <div v-if="wardrobe.loading" class="grid">
      <div v-for="i in 6" :key="i" class="skeleton" style="aspect-ratio: 0.82"></div>
    </div>

    <div v-else-if="!wardrobe.items.length" class="empty card">
      <p>衣柜还是空的。</p>
      <router-link to="/wardrobe/new" class="btn btn--primary btn--sm" style="margin-top: 12px">
        添加第一件衣服
      </router-link>
    </div>

    <template v-else>
      <section v-for="group in wardrobe.groups" :key="group.value" class="group">
        <div class="section-head">
          <h2 class="section-title">{{ group.label }}</h2>
          <span class="section-meta">{{ group.items.length }} 件</span>
        </div>
        <div class="grid">
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="tile"
            :class="{ 'is-selected': wardrobe.selection.includes(item.id) }"
            @click="openItem(item)"
          >
            <div class="tile__image">
              <ItemThumb :item="item" rounded="14px" />
              <span v-if="item.status !== 'active'" class="tile__status">{{ STATUS_LABEL[item.status] }}</span>
              <span v-if="batchMode" class="tile__check">
                <AppIcon v-if="wardrobe.selection.includes(item.id)" name="check" :size="13" />
              </span>
            </div>
            <div class="tile__info">
              <p class="tile__name">{{ item.name }}</p>
              <p class="tile__meta">
                {{ subcategoryLabel(item.subcategory) }}
                <template v-if="item.materials.length">· {{ MATERIAL_LABEL[item.materials[0]] }}</template>
                · 厚 {{ item.warmth }}
              </p>
            </div>
          </button>
        </div>
      </section>

      <div v-if="!wardrobe.groups.length" class="empty card">
        <p>没有符合筛选条件的衣物。</p>
        <button type="button" class="btn btn--ghost btn--sm" style="margin-top: 12px" @click="wardrobe.resetFilters()">
          清除筛选
        </button>
      </div>
    </template>

    <router-link to="/wardrobe/new" class="fab">
      <AppIcon name="plus" :size="18" />
      添加衣物
    </router-link>

    <BaseSheet :open="filterOpen" title="筛选衣柜" @close="filterOpen = false">
      <div class="filter-block">
        <p class="filter-label">颜色</p>
        <div class="filter-chips">
          <button type="button" class="fchip" :class="{ 'is-active': wardrobe.filters.color === 'all' }" @click="wardrobe.filters.color = 'all'">
            全部
          </button>
          <button
            v-for="color in wardrobe.colors"
            :key="color"
            type="button"
            class="fchip"
            :class="{ 'is-active': wardrobe.filters.color === color }"
            @click="wardrobe.filters.color = color"
          >
            {{ color }}
          </button>
        </div>
      </div>
      <div class="filter-block">
        <p class="filter-label">季节</p>
        <div class="filter-chips">
          <button type="button" class="fchip" :class="{ 'is-active': wardrobe.filters.season === 'all' }" @click="wardrobe.filters.season = 'all'">
            全部
          </button>
          <button
            v-for="season in SEASONS"
            :key="season.value"
            type="button"
            class="fchip"
            :class="{ 'is-active': wardrobe.filters.season === season.value }"
            @click="wardrobe.filters.season = season.value"
          >
            {{ season.label }}
          </button>
        </div>
      </div>
      <div class="filter-block">
        <p class="filter-label">正式度</p>
        <div class="filter-chips">
          <button type="button" class="fchip" :class="{ 'is-active': wardrobe.filters.formality === 'all' }" @click="wardrobe.filters.formality = 'all'">
            全部
          </button>
          <button
            v-for="option in FORMALITY_OPTIONS"
            :key="option.value"
            type="button"
            class="fchip"
            :class="{ 'is-active': wardrobe.filters.formality === option.value }"
            @click="wardrobe.filters.formality = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <div class="filter-actions">
        <button type="button" class="btn btn--ghost" @click="wardrobe.resetFilters()">重置</button>
        <button type="button" class="btn btn--primary" @click="filterOpen = false">看 {{ wardrobe.filtered.length }} 件</button>
      </div>
    </BaseSheet>
  </div>
</template>

<style scoped>
.wardrobe__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 16px;
}

.wardrobe__title {
  font-size: 28px;
  margin-top: 3px;
}

.wardrobe__count {
  font-size: 12px;
  color: var(--ink-faint);
  margin-top: 4px;
}

.wardrobe__actions {
  display: flex;
  gap: 8px;
}

.icon-btn.is-on {
  background: var(--ink);
  color: #f7f2e6;
}

.icon-btn--add {
  background: var(--olive);
  color: #faf7ee;
}

.gaps {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  border-radius: 12px;
  background: rgba(255, 253, 248, 0.6);
  border: 1px dashed var(--line-strong);
  font-size: 11.5px;
  color: var(--ink-soft);
  margin-bottom: 14px;
}

.tabs {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
  margin-bottom: 8px;
  scrollbar-width: none;
}

.tabs::-webkit-scrollbar {
  display: none;
}

.tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 7px 13px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: rgba(255, 253, 248, 0.65);
  font-size: 12.5px;
  color: var(--ink-soft);
  white-space: nowrap;
}

.tab.is-active {
  background: var(--ink);
  border-color: var(--ink);
  color: #f7f2e6;
}

.tab--filter {
  margin-left: auto;
}

.tab__badge {
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--clay);
  color: #fff;
  font-size: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.batch {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 12px;
  margin: 8px 0 4px;
  border-radius: 13px;
  background: var(--olive-soft);
  font-size: 12px;
  color: var(--olive-deep);
}

.batch__actions {
  display: flex;
  gap: 6px;
  margin-left: auto;
  flex-wrap: wrap;
}

.group {
  margin-top: 18px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
  gap: 12px;
}

.tile {
  text-align: left;
  border-radius: 16px;
  padding: 7px;
  background: var(--card);
  border: 1px solid var(--line);
  transition:
    transform 0.16s ease,
    border-color 0.16s ease;
}

.tile:hover {
  transform: translateY(-2px);
}

.tile.is-selected {
  border-color: var(--olive);
  box-shadow: 0 0 0 1px var(--olive);
}

.tile__image {
  position: relative;
}

.tile__status {
  position: absolute;
  top: 7px;
  left: 7px;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(34, 37, 31, 0.6);
  color: #f7f2e6;
  font-size: 9.5px;
}

.tile__check {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  background: rgba(34, 37, 31, 0.28);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tile.is-selected .tile__check {
  background: var(--olive);
  border-color: var(--olive);
}

.tile__info {
  padding: 7px 3px 2px;
}

.tile__name {
  font-size: 12.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tile__meta {
  margin-top: 2px;
  font-size: 10px;
  color: var(--ink-faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fab {
  position: fixed;
  right: 18px;
  bottom: calc(82px + var(--safe-bottom));
  z-index: 35;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 12px 18px;
  border-radius: 999px;
  background: var(--ink);
  color: #f8f4e8;
  font-size: 13px;
  box-shadow: var(--shadow-float);
}

.filter-block {
  margin-bottom: 16px;
}

.filter-label {
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--ink-faint);
  margin-bottom: 8px;
}

.filter-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fchip {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-soft);
}

.fchip.is-active {
  background: var(--olive-soft);
  border-color: var(--olive);
  color: var(--olive-deep);
}

.filter-actions {
  display: flex;
  gap: 10px;
  margin-top: 20px;
}

.filter-actions .btn {
  flex: 1;
}

@media (min-width: 900px) {
  .grid {
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  }

  .fab {
    bottom: 28px;
    right: 34px;
  }
}
</style>
