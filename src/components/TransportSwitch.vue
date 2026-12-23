<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { TRANSPORTS } from '../domain/catalog'
import type { Transport } from '../domain/models'

const props = defineProps<{ modelValue: Transport; disabled?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: Transport): void }>()

const current = computed(() => TRANSPORTS.find((t) => t.value === props.modelValue))
</script>

<template>
  <div class="transport">
    <div class="transport__row">
      <button
        v-for="option in TRANSPORTS"
        :key="option.value"
        type="button"
        class="transport__item"
        :class="{ 'is-active': option.value === modelValue }"
        :disabled="disabled"
        @click="emit('update:modelValue', option.value)"
      >
        <AppIcon :name="option.value" :size="18" />
        <span>{{ option.label }}</span>
      </button>
    </div>
    <p class="transport__hint" v-if="current">
      <AppIcon name="sparkle" :size="12" />
      {{ current.hint }}
    </p>
  </div>
</template>

<style scoped>
.transport {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  padding: 6px 9px 4px;
  box-shadow: var(--shadow-card);
}

.transport__row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
}

.transport__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 7px 4px 6px;
  border-radius: 13px;
  color: var(--ink-faint);
  font-size: 12px;
  transition:
    background 0.18s ease,
    color 0.18s ease;
}

.transport__item.is-active {
  background: var(--olive-soft);
  color: var(--olive-deep);
}

.transport__item:disabled {
  opacity: 0.55;
}

.transport__hint {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 2px 4px 1px;
  font-size: 10.5px;
  color: var(--ink-faint);
  letter-spacing: 0.02em;
}

@media (max-width: 699px) {
  .transport__hint {
    display: none;
  }
}
</style>
