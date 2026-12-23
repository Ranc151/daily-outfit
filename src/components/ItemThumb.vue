<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import type { WardrobeItem } from '../domain/models'

const props = defineProps<{
  item: WardrobeItem | null
  roleLabel?: string
  rounded?: string
}>()

const url = ref('')
watch(
  () => props.item?.image,
  (blob) => {
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = blob ? URL.createObjectURL(blob) : ''
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value)
})

const swatch = computed(() => {
  const color = props.item?.colors[0]
  if (!color) return 'hsl(40 12% 82%)'
  return `hsl(${color.h} ${Math.max(8, color.s)}% ${Math.min(88, Math.max(18, color.l))}%)`
})
</script>

<template>
  <div class="thumb" :style="{ borderRadius: rounded ?? '16px' }">
    <img v-if="url" :src="url" :alt="item?.name ?? '衣物'" loading="lazy" />
    <div v-else class="thumb__fallback" :style="{ background: swatch }">
      <AppIcon name="hanger" :size="22" :stroke-width="1.4" />
    </div>
    <span v-if="roleLabel" class="thumb__role">{{ roleLabel }}</span>
    <slot />
  </div>
</template>

<style scoped>
.thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--paper-deep);
  border: 1px solid rgba(213, 202, 181, 0.7);
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb__fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: rgba(255, 255, 255, 0.8);
}

.thumb__role {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 2px 7px;
  border-radius: 5px;
  background: rgba(34, 37, 31, 0.6);
  color: #f8f4e8;
  font-size: 10px;
  letter-spacing: 0.08em;
  backdrop-filter: blur(4px);
}
</style>
