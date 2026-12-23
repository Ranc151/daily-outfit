<script setup lang="ts">
import { ref, watch } from 'vue'
import BaseSheet from './BaseSheet.vue'
import AppIcon from './AppIcon.vue'
import { searchCities, type CitySearchResult } from '../services/weather'
import type { SavedCity } from '../domain/models'

const props = defineProps<{
  open: boolean
  cities: SavedCity[]
  activeCityId: string
  tempCityName: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', city: SavedCity): void
  (e: 'save', city: SavedCity): void
}>()

const query = ref('')
const results = ref<CitySearchResult[]>([])
const searching = ref(false)
const error = ref('')
const locating = ref(false)

watch(
  () => props.open,
  (open) => {
    if (open) {
      query.value = ''
      results.value = []
      error.value = ''
    }
  },
)

async function runSearch() {
  const q = query.value.trim()
  if (!q) return
  searching.value = true
  error.value = ''
  try {
    results.value = await searchCities(q)
    if (!results.value.length) error.value = '没有找到这个城市，换个写法试试'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '城市搜索失败'
  } finally {
    searching.value = false
  }
}

function pickResult(result: CitySearchResult) {
  emit('select', {
    id: `temp_${result.latitude}_${result.longitude}`,
    name: result.name,
    label: [result.admin1, result.country].filter(Boolean).join(' · '),
    lat: result.latitude,
    lon: result.longitude,
  })
}

function saveResult(result: CitySearchResult) {
  emit('save', {
    id: `city_${Date.now().toString(36)}`,
    name: result.name,
    label: [result.admin1, result.country].filter(Boolean).join(' · '),
    lat: result.latitude,
    lon: result.longitude,
  })
}

function useLocation() {
  if (!navigator.geolocation) {
    error.value = '当前浏览器不支持定位，请手动选择城市'
    return
  }
  locating.value = true
  error.value = ''
  navigator.geolocation.getCurrentPosition(
    (position) => {
      locating.value = false
      emit('select', {
        id: 'geo',
        name: '当前位置',
        label: '仅本次使用，坐标不长期保存',
        lat: Math.round(position.coords.latitude * 100) / 100,
        lon: Math.round(position.coords.longitude * 100) / 100,
      })
    },
    () => {
      locating.value = false
      error.value = '定位失败，保持在手动选择'
    },
    { timeout: 8000, maximumAge: 300000 },
  )
}
</script>

<template>
  <BaseSheet :open="open" title="选择城市" @close="emit('close')">
    <template #subtitle>
      <p class="sub">临时切换只对今天生效；存为常用城市后可在设置里改</p>
    </template>

    <div class="saved">
      <button
        v-for="city in cities"
        :key="city.id"
        type="button"
        class="saved__item"
        :class="{ 'is-active': city.id === activeCityId }"
        @click="emit('select', city)"
      >
        <div>
          <p class="saved__name">{{ city.name }}</p>
          <p class="saved__label">{{ city.label || '常用城市' }}</p>
        </div>
        <AppIcon v-if="city.id === activeCityId" name="check" :size="15" />
      </button>
      <p v-if="tempCityName" class="saved__temp">当前临时城市：{{ tempCityName }}</p>
    </div>

    <div class="search">
      <input
        v-model="query"
        class="input"
        type="search"
        placeholder="输入城市名，例如 杭州、京都"
        @keyup.enter="runSearch"
      />
      <button type="button" class="btn btn--soft btn--sm" :disabled="searching" @click="runSearch">
        {{ searching ? '搜索中' : '搜索' }}
      </button>
    </div>

    <button type="button" class="locate" :disabled="locating" @click="useLocation">
      <AppIcon name="location" :size="15" />
      {{ locating ? '正在定位…' : '用当前位置' }}
      <span>只在点击时请求一次</span>
    </button>

    <p v-if="error" class="error">{{ error }}</p>

    <ul v-if="results.length" class="results">
      <li v-for="result in results" :key="`${result.latitude}-${result.longitude}`" class="result">
        <button type="button" class="result__pick" @click="pickResult(result)">
          <p class="result__name">{{ result.name }}</p>
          <p class="result__label">{{ result.admin1 }} · {{ result.country }}</p>
        </button>
        <button type="button" class="result__save" @click="saveResult(result)">设为常用</button>
      </li>
    </ul>
  </BaseSheet>
</template>

<style scoped>
.sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-faint);
}

.saved {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 16px;
}

.saved__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 14px;
  border-radius: 14px;
  border: 1px solid var(--line);
  text-align: left;
  color: var(--ink-soft);
}

.saved__item.is-active {
  border-color: var(--olive);
  background: var(--olive-soft);
  color: var(--olive-deep);
}

.saved__name {
  font-size: 14px;
}

.saved__label {
  font-size: 11px;
  color: var(--ink-faint);
}

.saved__temp {
  font-size: 11px;
  color: var(--clay);
}

.search {
  display: flex;
  gap: 8px;
}

.locate {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--paper-deep);
  color: var(--ink-soft);
  font-size: 12.5px;
  width: 100%;
}

.locate span {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--ink-faint);
}

.error {
  margin-top: 9px;
  font-size: 12px;
  color: var(--clay);
}

.results {
  list-style: none;
  margin: 12px 0 0;
  padding: 0;
  border-top: 1px dashed var(--line);
}

.result {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px dashed var(--line);
}

.result__pick {
  flex: 1;
  text-align: left;
}

.result__name {
  font-size: 14px;
}

.result__label {
  font-size: 11px;
  color: var(--ink-faint);
}

.result__save {
  font-size: 11.5px;
  color: var(--olive-deep);
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--olive-soft);
}
</style>
