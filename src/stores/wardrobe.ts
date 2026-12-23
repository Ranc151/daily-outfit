import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import { deleteItem, listItems, saveItem } from '../db'
import { CATEGORIES, seasonOf, todayString } from '../domain/catalog'
import type { Category, ItemStatus, WardrobeItem } from '../domain/models'

export interface WardrobeFilters {
  category: Category | 'all'
  color: string | 'all'
  season: string | 'all'
  formality: string | 'all'
}

export const useWardrobeStore = defineStore('wardrobe', () => {
  const items = ref<WardrobeItem[]>([])
  const loading = ref(false)
  const selection = ref<string[]>([])
  const filters = reactive<WardrobeFilters>({
    category: 'all',
    color: 'all',
    season: 'all',
    formality: 'all',
  })

  const activeItems = computed(() => items.value.filter((i) => i.status === 'active'))
  const byId = computed(() => new Map(items.value.map((i) => [i.id, i])))
  const stamp = computed(() => {
    const latest = items.value.reduce((max, item) => (item.updatedAt > max ? item.updatedAt : max), '')
    return `${items.value.length}:${latest}`
  })
  const colors = computed(() => {
    const names = new Set<string>()
    for (const item of items.value) {
      for (const color of item.colors) names.add(color.name)
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'zh-CN'))
  })

  const filtered = computed(() =>
    items.value
      .filter((item) => {
        if (filters.category !== 'all' && item.category !== filters.category) return false
        if (filters.color !== 'all' && !item.colors.some((c) => c.name === filters.color)) return false
        if (filters.season !== 'all' && item.seasons.length && !item.seasons.includes(filters.season as never)) {
          return false
        }
        if (filters.formality !== 'all') {
          const bucket = Math.round(item.formality)
          if (String(bucket) !== filters.formality) return false
        }
        return true
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  )

  const groups = computed(() =>
    CATEGORIES.map((category) => ({
      ...category,
      items: filtered.value.filter((item) => item.category === category.value),
    })).filter((group) => group.items.length > 0),
  )

  const gaps = computed(() => {
    const count = (category: Category) => activeItems.value.filter((i) => i.category === category).length
    const hints: string[] = []
    const tops = count('top') + count('dress')
    if (tops < 3) hints.push(`还缺 ${3 - tops} 件上装，搭配会更容易`)
    if (count('bottom') < 2) hints.push(`还缺 ${2 - count('bottom')} 件下装`)
    if (count('shoes') < 2) hints.push(`还缺 ${2 - count('shoes')} 双鞋`)
    const season = seasonOf(todayString())
    const needsOuter = season === 'winter' || season === 'autumn'
    if (needsOuter && count('outer') < 1) hints.push('还缺 1 件外套，低温日子的推荐会受限')
    return hints
  })

  const readyForRecommendation = computed(
    () =>
      activeItems.value.filter((i) => i.category === 'top' || i.category === 'dress').length >= 1 &&
      activeItems.value.filter((i) => i.category === 'bottom').length >= 1,
  )

  async function load() {
    loading.value = true
    try {
      items.value = await listItems()
    } finally {
      loading.value = false
    }
  }

  async function save(item: WardrobeItem) {
    await saveItem(item)
    const index = items.value.findIndex((i) => i.id === item.id)
    if (index >= 0) items.value[index] = item
    else items.value.push(item)
  }

  async function remove(id: string) {
    await deleteItem(id)
    items.value = items.value.filter((i) => i.id !== id)
    selection.value = selection.value.filter((s) => s !== id)
  }

  async function setStatus(ids: string[], status: ItemStatus) {
    const updates = items.value.filter((item) => ids.includes(item.id))
    for (const item of updates) {
      const next = { ...item, status, updatedAt: new Date().toISOString() }
      await saveItem(next)
      const index = items.value.findIndex((i) => i.id === item.id)
      if (index >= 0) items.value[index] = next
    }
    selection.value = []
  }

  async function removeMany(ids: string[]) {
    for (const id of ids) await deleteItem(id)
    items.value = items.value.filter((i) => !ids.includes(i.id))
    selection.value = []
  }

  function toggleSelect(id: string) {
    selection.value = selection.value.includes(id)
      ? selection.value.filter((s) => s !== id)
      : [...selection.value, id]
  }

  function resetFilters() {
    filters.category = 'all'
    filters.color = 'all'
    filters.season = 'all'
    filters.formality = 'all'
  }

  return {
    items,
    loading,
    selection,
    filters,
    activeItems,
    byId,
    stamp,
    colors,
    filtered,
    groups,
    gaps,
    readyForRecommendation,
    load,
    save,
    remove,
    removeMany,
    setStatus,
    toggleSelect,
    resetFilters,
  }
})
