<script setup lang="ts">
import ItemThumb from './ItemThumb.vue'
import type { Outfit, WardrobeItem } from '../domain/models'

withDefaults(
  defineProps<{
    outfit: Outfit
    itemMap: Map<string, WardrobeItem>
    max?: number
  }>(),
  { max: 4 },
)
</script>

<template>
  <div class="mini">
    <ItemThumb
      v-for="entry in outfit.items.slice(0, max)"
      :key="entry.itemId"
      :item="itemMap.get(entry.itemId) ?? null"
      rounded="10px"
      class="mini__item"
    />
  </div>
</template>

<style scoped>
.mini {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 5px;
}

.mini__item {
  width: 100%;
}
</style>
