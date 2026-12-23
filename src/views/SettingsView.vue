<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../components/AppIcon.vue'
import ItemThumb from '../components/ItemThumb.vue'
import TransportSwitch from '../components/TransportSwitch.vue'
import { defaultLlmConfig, getLlmConfig, saveLlmConfig } from '../db'
import { MATERIALS, TRANSPORT_LABEL } from '../domain/catalog'
import type { LlmConfig, Material, SavedCity, Transport } from '../domain/models'
import { STRATEGY_VERSION } from '../recommend/targets'
import {
  downloadBackup,
  resetEverything,
  restoreBackup,
} from '../services/backup'
import { LLM_PRESETS, testLlmConnection } from '../services/llm'
import { searchCities, type CitySearchResult } from '../services/weather'
import { usePrefsStore } from '../stores/prefs'
import { useTodayStore } from '../stores/today'
import { useUiStore } from '../stores/ui'
import { useWardrobeStore } from '../stores/wardrobe'

const prefs = usePrefsStore()
const wardrobe = useWardrobeStore()
const today = useTodayStore()
const ui = useUiStore()
const router = useRouter()

const query = ref('')
const results = ref<CitySearchResult[]>([])
const searching = ref(false)
const cityError = ref('')
const locating = ref(false)
const importInput = ref<HTMLInputElement | null>(null)
const importing = ref(false)
const exporting = ref(false)
const llm = reactive<LlmConfig>(defaultLlmConfig())
const llmPreset = ref('custom')
const llmTesting = ref(false)
const llmSaving = ref(false)
const llmTestResult = ref('')
const llmTestError = ref(false)

onMounted(async () => {
  const config = await getLlmConfig()
  Object.assign(llm, config)
  const matched = LLM_PRESETS.find(
    (preset) => preset.baseUrl === config.baseUrl && preset.model === config.model,
  )
  llmPreset.value = matched?.id ?? 'custom'
})

/** 预设只填充接口地址与模型名，Key 永远由用户手动填写 */
function applyLlmPreset() {
  const preset = LLM_PRESETS.find((item) => item.id === llmPreset.value)
  if (!preset) return
  llm.baseUrl = preset.baseUrl
  llm.model = preset.model
  llmTestResult.value = ''
}

async function saveLlm() {  llmSaving.value = true
  try {
    await saveLlmConfig({
      ...llm,
      baseUrl: llm.baseUrl.trim(),
      model: llm.model.trim(),
      apiKey: llm.apiKey.trim(),
    })
    ui.toast(llm.enabled ? '已保存，大模型会参与下一次推荐' : '已关闭大模型推荐', 'success')
    await today.regenerate({ silent: true }).catch(() => {})
  } finally {
    llmSaving.value = false
  }
}

async function testLlm() {
  llmTesting.value = true
  llmTestResult.value = ''
  llmTestError.value = false
  try {
    const reply = await testLlmConnection({ ...llm })
    llmTestResult.value = `连接成功，模型返回：${reply}`
  } catch (error) {
    llmTestError.value = true
    llmTestResult.value = error instanceof Error ? error.message : '连接失败'
  } finally {
    llmTesting.value = false
  }
}

async function clearKey() {
  llm.apiKey = ''
  await saveLlmConfig({ ...llm, apiKey: '' })
  ui.toast('已清除本机保存的 Key')
}

const profile = computed(() => prefs.profile)
const storagePercent = computed(() => {
  if (!prefs.storage || !prefs.storage.quota) return 0
  return Math.min(100, Math.round((prefs.storage.usage / prefs.storage.quota) * 100))
})
const storageText = computed(() => {
  if (!prefs.storage) return '浏览器未提供存储用量'
  const used = prefs.storage.usage / 1024 / 1024
  const quota = prefs.storage.quota / 1024 / 1024
  return `${used < 1 ? `${Math.max(1, Math.round(used * 1024))} KB` : `${used.toFixed(1)} MB`} / ${Math.round(quota)} MB`
})
const avoidItems = computed(() => wardrobe.items.filter((i) => i.status !== 'retired'))

async function search() {
  const q = query.value.trim()
  if (!q) return
  searching.value = true
  cityError.value = ''
  try {
    results.value = await searchCities(q)
    if (!results.value.length) cityError.value = '没有找到这个城市'
  } catch (error) {
    cityError.value = error instanceof Error ? error.message : '搜索失败'
  } finally {
    searching.value = false
  }
}

async function addCity(result: CitySearchResult) {
  const id = await prefs.addCity(
    {
      name: result.name,
      label: [result.admin1, result.country].filter(Boolean).join(' · '),
      lat: result.latitude,
      lon: result.longitude,
    },
    true,
  )
  results.value = []
  query.value = ''
  ui.toast(`已添加${result.name}`, 'success')
  const saved = prefs.profile?.cities.find((city) => city.id === id)
  if (saved) await today.switchCity(saved)
}

async function setDefault(city: SavedCity) {
  await prefs.setActiveCity(city.id)
  ui.toast(`默认城市已改为${city.name}`, 'success')
  await today.switchCity(city)
}

async function removeCity(city: SavedCity) {
  if ((profile.value?.cities.length ?? 0) <= 1) {
    ui.toast('至少保留一个城市', 'warn')
    return
  }
  await prefs.removeCity(city.id)
  ui.toast('已移除')
}

function useLocation() {
  if (!navigator.geolocation) {
    cityError.value = '当前浏览器不支持定位'
    return
  }
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      locating.value = false
      await addCity({
        name: '当前位置',
        admin1: `经纬度 ${position.coords.latitude.toFixed(2)}, ${position.coords.longitude.toFixed(2)}`,
        country: '',
        label: '',
        latitude: Math.round(position.coords.latitude * 100) / 100,
        longitude: Math.round(position.coords.longitude * 100) / 100,
      })
    },
    () => {
      locating.value = false
      cityError.value = '定位失败，可以手动搜索城市'
    },
    { timeout: 8000 },
  )
}

async function changeTransport(value: Transport) {
  await prefs.patch({ defaultTransport: value })
  ui.toast(`默认出行方式改为${TRANSPORT_LABEL[value]}`, 'success')
}

async function changeBias(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  await prefs.patch({ tempBias: value })
  try {
    await today.regenerate({ silent: true })
  } catch {
    // 天气或衣柜未就绪时不打断设置
  }
}

async function resetBias() {
  await prefs.patch({ tempBias: 0 })
  try {
    await today.regenerate({ silent: true })
  } catch {
    // 同上
  }
  ui.toast('温度偏移已归零')
}

async function toggleColor(kind: 'favoriteColors' | 'avoidColors', name: string) {
  if (!profile.value) return
  const list = profile.value[kind]
  const next = list.includes(name) ? list.filter((c) => c !== name) : [...list, name]
  await prefs.patch({ [kind]: next })
  await refreshOutfits()
}

async function toggleMaterial(material: Material) {
  if (!profile.value) return
  const list = profile.value.avoidMaterials
  const next = list.includes(material) ? list.filter((m) => m !== material) : [...list, material]
  await prefs.patch({ avoidMaterials: next })
  await refreshOutfits()
}

async function toggleAvoidItem(id: string) {
  if (!profile.value) return
  const list = profile.value.avoidItemIds
  const next = list.includes(id) ? list.filter((i) => i !== id) : [...list, id]
  await prefs.patch({ avoidItemIds: next })
  await refreshOutfits()
}

async function refreshOutfits() {
  try {
    await today.regenerate({ silent: true })
  } catch {
    // 衣柜或天气未就绪时先跳过，下次生成会使用新偏好
  }
}

async function exportData(includeImages: boolean) {
  exporting.value = true
  try {
    await downloadBackup(includeImages)
    ui.toast(includeImages ? '已导出含图片的备份' : '已导出不含图片的备份', 'success')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '导出失败', 'warn')
  } finally {
    exporting.value = false
  }
}

function pickImport() {
  importInput.value?.click()
}

async function onImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!window.confirm('导入会覆盖当前衣柜与历史，确定继续？建议先导出一次备份。')) {
    input.value = ''
    return
  }
  importing.value = true
  try {
    const text = await file.text()
    const result = await restoreBackup(text)
    await wardrobe.load()
    await prefs.load()
    await today.init(true)
    ui.toast(`已恢复 ${result.items} 件衣物`, 'success')
    router.push('/today')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '导入失败', 'warn')
  } finally {
    importing.value = false
    input.value = ''
  }
}

async function clearAll() {
  if (!window.confirm('清空本机的衣柜、历史与偏好？请确认已经导出备份。')) return
  if (!window.confirm('再确认一次：清空后无法恢复。')) return
  await resetEverything()
  await wardrobe.load()
  await prefs.load()
  await today.init(true)
  ui.toast('已清空本地数据')
  router.push('/today')
}

const PWA_HINT = '把本页添加到主屏即可当 App 用，断网时仍能看最近一次生成的搭配。'
</script>

<template>
  <div class="page settings">
    <header class="settings__head">
      <p class="eyebrow">本机设置</p>
      <h1 class="settings__title">设置</h1>
      <p class="settings__sub">没有账号，也没有服务器。所有改动即时生效并存在这台设备上。</p>
    </header>

    <section class="block card">
      <div class="block__head">
        <h2 class="block__title">城市</h2>
        <span class="block__meta">当前：{{ prefs.activeCity?.name ?? '未选择' }}</span>
      </div>
      <ul class="cities">
        <li v-for="city in profile?.cities ?? []" :key="city.id" class="city">
          <div class="city__info">
            <p class="city__name">
              {{ city.name }}
              <span v-if="city.id === profile?.activeCityId" class="chip chip--olive">默认</span>
            </p>
            <p class="city__label">{{ city.label || '常用城市' }}</p>
          </div>
          <div class="city__actions">
            <button
              v-if="city.id !== profile?.activeCityId"
              type="button"
              class="link-btn"
              @click="setDefault(city)"
            >
              设为默认
            </button>
            <button type="button" class="link-btn link-btn--muted" @click="removeCity(city)">
              移除
            </button>
          </div>
        </li>
      </ul>
      <div class="city-search">
        <input
          v-model="query"
          class="input"
          type="search"
          placeholder="搜索城市，如 杭州、成都"
          @keyup.enter="search"
        />
        <button type="button" class="btn btn--soft btn--sm" :disabled="searching" @click="search">
          {{ searching ? '搜索中' : '搜索' }}
        </button>
      </div>
      <button type="button" class="locate" :disabled="locating" @click="useLocation">
        <AppIcon name="location" :size="14" />
        {{ locating ? '正在定位…' : '用当前位置（仅点击时请求）' }}
      </button>
      <p v-if="cityError" class="error">{{ cityError }}</p>
      <ul v-if="results.length" class="results">
        <li v-for="result in results" :key="`${result.latitude}-${result.longitude}`" class="result">
          <button type="button" class="result__pick" @click="addCity(result)">
            <span>{{ result.name }}</span>
            <small>{{ result.admin1 }} · {{ result.country }}</small>
          </button>
          <AppIcon name="plus" :size="14" />
        </li>
      </ul>
    </section>

    <section class="block card">
      <div class="block__head">
        <h2 class="block__title">默认出行方式</h2>
        <span class="block__meta">每天可在今日页临时切换</span>
      </div>
      <TransportSwitch
        :model-value="profile?.defaultTransport ?? 'transit'"
        @update:model-value="changeTransport"
      />
    </section>

    <section class="block card">
      <div class="block__head">
        <h2 class="block__title">温度偏好</h2>
        <button type="button" class="link-btn" @click="resetBias">归零</button>
      </div>
      <p class="bias">
        个人温度偏移
        <strong class="amount">{{ (profile?.tempBias ?? 0) > 0 ? '+' : '' }}{{ profile?.tempBias ?? 0 }}°C</strong>
      </p>
      <input
        class="range"
        type="range"
        min="-2"
        max="2"
        step="0.5"
        :value="profile?.tempBias ?? 0"
        @change="changeBias"
      />
      <div class="range__scale">
        <span>更容易觉得热 −2</span><span>0</span><span>更容易觉得冷 +2</span>
      </div>
      <p class="note">连续两次「太冷」会自动 +0.5°C，上限 +2°C；也可以手动覆盖。</p>
    </section>

    <section class="block card">
      <div class="block__head">
        <h2 class="block__title">偏好与避穿</h2>
        <span class="block__meta">影响排序，不会硬性删除</span>
      </div>

      <p class="setting-label">偏好的颜色</p>
      <div class="chips">
        <button
          v-for="color in wardrobe.colors"
          :key="`fav-${color}`"
          type="button"
          class="chip-btn"
          :class="{ 'is-active': profile?.favoriteColors.includes(color) }"
          @click="toggleColor('favoriteColors', color)"
        >
          {{ color }}
        </button>
        <span v-if="!wardrobe.colors.length" class="setting-empty">录入衣物后可以勾选</span>
      </div>

      <p class="setting-label">避穿的颜色</p>
      <div class="chips">
        <button
          v-for="color in wardrobe.colors"
          :key="`avoid-${color}`"
          type="button"
          class="chip-btn"
          :class="{ 'is-active': profile?.avoidColors.includes(color) }"
          @click="toggleColor('avoidColors', color)"
        >
          {{ color }}
        </button>
      </div>

      <p class="setting-label">避穿的材质</p>
      <div class="chips">
        <button
          v-for="material in MATERIALS"
          :key="material.value"
          type="button"
          class="chip-btn"
          :class="{ 'is-active': profile?.avoidMaterials.includes(material.value) }"
          @click="toggleMaterial(material.value)"
        >
          {{ material.label }}
        </button>
      </div>

      <p class="setting-label">不想再看到的单品</p>
      <div v-if="avoidItems.length" class="avoid-grid">
        <button
          v-for="item in avoidItems"
          :key="item.id"
          type="button"
          class="avoid"
          :class="{ 'is-active': profile?.avoidItemIds.includes(item.id) }"
          @click="toggleAvoidItem(item.id)"
        >
          <ItemThumb :item="item" rounded="10px" />
          <span>{{ item.name }}</span>
        </button>
      </div>
      <p v-else class="setting-empty">衣柜还没有单品</p>
    </section>

    <section class="block card">
      <div class="block__head">
        <h2 class="block__title">大模型推荐</h2>
        <span class="block__meta">
          {{ today.aiStatus === 'applied' ? '已应用' : today.aiStatus === 'fallback' ? '已降级' : '未启用' }}
        </span>
      </div>

      <div class="switch-row">
        <div class="switch-row__text">
          <p class="switch-row__title">让大模型参与每日推荐</p>
          <p class="switch-row__desc">
            规则引擎先按天气、场景与出行方式筛出合规候选；大模型只在候选里挑一套并解释，单品不会凭空生成。
          </p>
        </div>
        <button
          type="button"
          class="switch"
          :class="{ 'is-on': llm.enabled }"
          role="switch"
          :aria-checked="llm.enabled"
          @click="llm.enabled = !llm.enabled"
        >
          <span></span>
        </button>
      </div>

      <template v-if="llm.enabled">
        <label class="field">
          <span>服务预设</span>
          <select v-model="llmPreset" class="input" @change="applyLlmPreset">
            <option value="custom">自定义（手动填写）</option>
            <option v-for="preset in LLM_PRESETS" :key="preset.id" :value="preset.id">
              {{ preset.label }}
            </option>
          </select>
        </label>
        <p class="note">预设只填入 Base URL 与模型名，API Key 仍需手动填写。</p>

        <label class="field">
          <span>Base URL</span>
          <input
            v-model="llm.baseUrl"
            class="input"
            inputmode="url"
            placeholder="https://api.openai.com/v1"
            @input="llmPreset = 'custom'"
          />
        </label>
        <label class="field">
          <span>模型名</span>
          <input
            v-model="llm.model"
            class="input"
            placeholder="gpt-4o-mini"
            @input="llmPreset = 'custom'"
          />
        </label>
        <label class="field">
          <span>API Key</span>
          <input
            v-model="llm.apiKey"
            class="input"
            type="password"
            autocomplete="off"
            placeholder="sk-..."
          />
        </label>
        <p class="note">
          Key 只写入本机 IndexedDB，不随备份文件导出；请求直接发往上面填的接口。浏览器里可能被接口的跨域策略拦下，
          APK 内使用原生请求不受影响。
        </p>
        <div class="llm-actions">
          <button
            type="button"
            class="btn btn--soft btn--sm"
            :disabled="llmTesting"
            @click="testLlm"
          >
            {{ llmTesting ? '测试中…' : '测试连接' }}
          </button>
          <button
            type="button"
            class="btn btn--primary btn--sm"
            :disabled="llmSaving"
            @click="saveLlm"
          >
            {{ llmSaving ? '保存中…' : '保存' }}
          </button>
          <button type="button" class="link-btn link-btn--muted" @click="clearKey">清除 Key</button>
        </div>
        <p v-if="llmTestResult" class="llm-result" :class="{ 'is-error': llmTestError }">
          {{ llmTestResult }}
        </p>
        <p v-if="today.aiNotice" class="llm-result" :class="{ 'is-error': today.aiStatus === 'fallback' }">
          {{ today.aiNotice }}
        </p>
      </template>
      <p v-else class="note">关闭时完全由本地规则引擎生成，不发起任何外部请求。</p>
    </section>

    <section class="block card">
      <div class="block__head">
        <h2 class="block__title">备份与恢复</h2>
        <span class="block__meta">唯一的导出出口</span>
      </div>
      <p class="note">
        清缓存或换设备会丢数据。备份是保持可读的 JSON，图片可选打包，必要时可以手改。
      </p>
      <div class="backup-actions">
        <button type="button" class="btn btn--soft" :disabled="exporting" @click="exportData(true)">
          <AppIcon name="download" :size="16" />
          导出（含图片）
        </button>
        <button type="button" class="btn btn--ghost" :disabled="exporting" @click="exportData(false)">
          仅数据
        </button>
        <button type="button" class="btn btn--ghost" :disabled="importing" @click="pickImport">
          <AppIcon name="upload" :size="16" />
          导入
        </button>
      </div>
      <input
        ref="importInput"
        class="hidden-input"
        type="file"
        accept="application/json,.json"
        @change="onImport"
      />
      <div class="divider"></div>
      <div class="storage">
        <div class="storage__head">
          <span>本地存储</span>
          <span class="amount">{{ storageText }}</span>
        </div>
        <div class="storage__bar">
          <span :style="{ width: `${Math.max(2, storagePercent)}%` }"></span>
        </div>
        <p class="note">空间不足时优先删除旧图，或先导出含图片的备份。</p>
      </div>
      <button type="button" class="btn btn--danger btn--block" style="margin-top: 14px" @click="clearAll">
        <AppIcon name="trash" :size="15" />
        清空全部本地数据
      </button>
    </section>

    <section class="block card">
      <div class="block__head">
        <h2 class="block__title">关于</h2>
        <span class="block__meta">v0.2 · 策略 {{ STRATEGY_VERSION }}</span>
      </div>
      <p class="note">
        安装到主屏：{{ PWA_HINT }}
      </p>
      <p class="note">
        天气数据来自
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
        （CC BY 4.0）。定位只在主动点击时请求一次，不保存轨迹。
      </p>
      <p class="note">
        推荐在本地用确定性规则计算：场景换算 → 硬约束 → 五维打分 → 理由，同一输入必得同一结果。
      </p>
    </section>
  </div>
</template>

<style scoped>
.settings__head {
  margin-bottom: 18px;
}

.settings__title {
  font-size: 28px;
  margin-top: 3px;
}

.settings__sub {
  margin-top: 6px;
  font-size: 12px;
  color: var(--ink-faint);
  line-height: 1.7;
}

.block {
  padding: 18px;
  border-radius: var(--radius-lg);
  margin-bottom: 14px;
}

.block :deep(.transport) {
  border: none;
  box-shadow: none;
  background: transparent;
  padding: 0;
}

.block__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.block__title {
  font-size: 17px;
}

.block__meta {
  font-size: 10.5px;
  color: var(--ink-faint);
}

.cities {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.city {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 12px;
  background: var(--paper);
}

.city__name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
}

.city__label {
  font-size: 10.5px;
  color: var(--ink-faint);
}

.city__actions {
  display: flex;
  gap: 8px;
}

.link-btn {
  font-size: 11.5px;
  color: var(--olive-deep);
}

.link-btn--muted {
  color: var(--ink-faint);
}

.city-search {
  display: flex;
  gap: 8px;
}

.locate {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 9px;
  font-size: 11.5px;
  color: var(--ink-soft);
}

.error {
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--clay);
}

.results {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  border-top: 1px dashed var(--line);
}

.result {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 2px;
  border-bottom: 1px dashed var(--line);
  color: var(--ink-soft);
}

.result__pick {
  flex: 1;
  display: flex;
  align-items: baseline;
  gap: 8px;
  text-align: left;
  font-size: 13px;
}

.result__pick small {
  font-size: 10.5px;
  color: var(--ink-faint);
}

.bias {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--ink-soft);
  margin-bottom: 6px;
}

.bias strong {
  font-family: var(--font-display);
  font-size: 17px;
  color: var(--olive-deep);
}

.range {
  width: 100%;
  accent-color: var(--olive);
}

.range__scale {
  display: flex;
  justify-content: space-between;
  font-size: 9.5px;
  color: var(--ink-faint);
  margin-top: 2px;
}

.setting-label {
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--ink-faint);
  margin: 14px 0 7px;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-btn {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink-soft);
}

.chip-btn.is-active {
  background: var(--olive-soft);
  border-color: var(--olive);
  color: var(--olive-deep);
}

.setting-empty {
  font-size: 11px;
  color: var(--ink-faint);
}

.avoid-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(78px, 1fr));
  gap: 8px;
}

.avoid {
  padding: 5px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-size: 10px;
  color: var(--ink-soft);
  text-align: left;
}

.avoid span {
  display: block;
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.avoid.is-active {
  border-color: var(--clay);
  background: var(--clay-soft);
}

.note {
  font-size: 11.5px;
  line-height: 1.75;
  color: var(--ink-faint);
}

.note + .note {
  margin-top: 6px;
}

.backup-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
}

.hidden-input {
  display: none;
}

.storage__head {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ink-soft);
  margin-bottom: 6px;
}

.storage__bar {
  height: 6px;
  border-radius: 999px;
  background: var(--paper-deep);
  overflow: hidden;
  margin-bottom: 7px;
}

.storage__bar span {
  display: block;
  height: 100%;
  background: var(--olive);
  border-radius: 999px;
}

.switch-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.switch-row__title {
  font-size: 14px;
}

.switch-row__desc {
  margin-top: 4px;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--ink-faint);
}

.switch {
  flex: 0 0 auto;
  position: relative;
  width: 46px;
  height: 27px;
  margin-top: 2px;
  border-radius: 999px;
  background: var(--paper-deep);
  box-shadow: inset 0 0 0 1px var(--line);
  transition: background 0.18s ease;
}

.switch span {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(40, 36, 28, 0.2);
  transition: transform 0.18s ease;
}

.switch.is-on {
  background: var(--olive);
  box-shadow: none;
}

.switch.is-on span {
  transform: translateX(19px);
}

.field {
  display: block;
  margin-top: 12px;
}

.field > span {
  display: block;
  margin-bottom: 5px;
  font-size: 11.5px;
  letter-spacing: 0.04em;
  color: var(--ink-faint);
}

.llm-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.llm-result {
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.6;
  word-break: break-all;
  color: var(--olive-deep);
}

.llm-result.is-error {
  color: var(--clay);
}

@media (min-width: 900px) {
  .settings {
    max-width: 760px;
  }
}
</style>
