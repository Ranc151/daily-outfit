<script setup lang="ts">
import { OCCASIONS } from '../domain/catalog'
import type { Occasion } from '../domain/models'

defineProps<{ modelValue: Occasion }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: Occasion): void }>()
</script>

<template>
  <div class="occasion">
    <span class="occasion__label">场合</span>
    <div class="occasion__row">
      <button
        v-for="option in OCCASIONS"
        :key="option.value"
        type="button"
        class="occasion__item"
        :class="{ 'is-active': option.value === modelValue }"
        @click="emit('update:modelValue', option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.occasion {
  display: flex;
  align-items: center;
  gap: 10px;
}

.occasion__label {
  font-size: 11px;
  letter-spacing: 0.12em;
  color: var(--ink-faint);
}

.occasion__row {
  display: flex;
  gap: 5px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(255, 253, 248, 0.6);
  border: 1px solid var(--line);
}

.occasion__item {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  color: var(--ink-soft);
  transition:
    background 0.16s ease,
    color 0.16s ease;
}

.occasion__item.is-active {
  background: var(--ink);
  color: #f7f2e6;
}
</style>
