<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AppIcon from './components/AppIcon.vue'
import { useTodayStore } from './stores/today'
import { useUiStore } from './stores/ui'

const route = useRoute()
const router = useRouter()
const today = useTodayStore()
const ui = useUiStore()

const navItems = [
  { key: 'today', label: '今日', icon: 'sun', path: '/today' },
  { key: 'wardrobe', label: '衣柜', icon: 'wardrobe', path: '/wardrobe' },
  { key: 'settings', label: '设置', icon: 'settings', path: '/settings' },
]

const activeKey = computed(() => {
  if (route.path.startsWith('/wardrobe')) return 'wardrobe'
  if (route.path.startsWith('/settings')) return 'settings'
  return 'today'
})

function go(path: string) {
  if (route.path !== path) router.push(path)
}

function handleOnline() {
  today.setOffline(false)
  ui.toast('恢复了网络连接', 'success')
}

function handleOffline() {
  today.setOffline(true)
  ui.toast('已离线，展示最近一次生成的搭配', 'warn')
}

onMounted(async () => {
  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
  await today.init()
  try {
    const { Capacitor } = await import('@capacitor/core')
    if (!Capacitor.isNativePlatform()) {
      const { registerSW } = await import('virtual:pwa-register')
      registerSW({ immediate: true })
    }
  } catch {
    // 开发环境或 APK 内没有 service worker，忽略
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('offline', handleOffline)
})
</script>

<template>
  <div class="offline-bar" v-if="today.offline">
    当前离线 · 搭配与衣柜仍可查看，天气为最近一次缓存
  </div>

  <div class="app-shell">
    <aside class="side-nav">
      <div class="brand">
        <span class="brand__mark">衣</span>
        <div>
          <p class="brand__name">今天穿什么</p>
          <p class="brand__sub">本机衣柜 · 单机自用</p>
        </div>
      </div>
      <nav class="side-nav__list">
        <button
          v-for="item in navItems"
          :key="item.key"
          class="side-nav__item"
          :class="{ 'is-active': activeKey === item.key }"
          type="button"
          @click="go(item.path)"
        >
          <AppIcon :name="item.icon" :size="19" />
          <span>{{ item.label }}</span>
        </button>
      </nav>
      <div class="side-nav__foot">
        <p class="eyebrow">本地优先</p>
        <p class="side-nav__note">衣柜与历史只存在这台设备，清缓存前记得在设置里导出备份。</p>
      </div>
    </aside>

    <main class="app-main">
      <RouterView />
    </main>

    <nav class="bottom-nav">
      <button
        v-for="item in navItems"
        :key="item.key"
        class="bottom-nav__item"
        :class="{ 'is-active': activeKey === item.key }"
        type="button"
        @click="go(item.path)"
      >
        <AppIcon :name="item.icon" :size="21" />
        <span>{{ item.label }}</span>
      </button>
    </nav>
  </div>

  <div class="toasts">
    <div
      v-for="toast in ui.toasts"
      :key="toast.id"
      class="toast"
      :class="`toast--${toast.tone}`"
      @click="ui.dismiss(toast.id)"
    >
      {{ toast.text }}
    </div>
  </div>
</template>

<style scoped>
.brand {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 0 6px;
}

.brand__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 13px;
  background: var(--ink);
  color: #f7f2e6;
  font-family: var(--font-display);
  font-size: 19px;
}

.brand__name {
  font-family: var(--font-display);
  font-size: 16px;
  letter-spacing: 0.04em;
}

.brand__sub {
  font-size: 11px;
  color: var(--ink-faint);
  letter-spacing: 0.06em;
}

.side-nav__list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 34px;
}

.side-nav__item {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 14px;
  border-radius: 13px;
  color: var(--ink-soft);
  font-size: 14px;
  transition:
    background 0.18s ease,
    color 0.18s ease;
}

.side-nav__item.is-active {
  background: var(--card);
  color: var(--ink);
  box-shadow: var(--shadow-card);
}

.side-nav__foot {
  margin-top: auto;
  padding: 16px 8px 0;
  border-top: 1px solid var(--line);
}

.side-nav__note {
  margin-top: 6px;
  font-size: 11.5px;
  line-height: 1.7;
  color: var(--ink-faint);
}
</style>
