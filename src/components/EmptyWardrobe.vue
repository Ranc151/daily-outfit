<script setup lang="ts">
import { RouterLink } from 'vue-router'
import AppIcon from './AppIcon.vue'

defineProps<{ itemCount: number }>()
</script>

<template>
  <section class="empty-card card">
    <div class="outline">
      <div v-for="i in 4" :key="i" class="outline__tile">
        <AppIcon name="hanger" :size="20" :stroke-width="1.3" />
      </div>
    </div>
    <h2 class="empty-card__title">先添加 5 件衣服，我就能开始推荐</h2>
    <p class="empty-card__text">
      目前衣柜里有 {{ itemCount }} 件。门槛不高：上装 3 件、下装 2 件、鞋 2 件即可生成；录入时只有类别必填，其余可以稍后补。
    </p>
    <div class="empty-card__actions">
      <RouterLink to="/wardrobe/new" class="btn btn--primary">
        <AppIcon name="plus" :size="16" />
        添加衣物
      </RouterLink>
      <RouterLink to="/wardrobe" class="btn btn--ghost">先看看衣柜</RouterLink>
    </div>
    <p class="empty-card__note">照片只做本地压缩，不离开这台设备。</p>
  </section>
</template>

<style scoped>
.empty-card {
  padding: 26px 22px 22px;
  text-align: center;
}

.outline {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  max-width: 300px;
  margin: 0 auto 18px;
}

.outline__tile {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1;
  border-radius: 12px;
  border: 1.5px dashed var(--line-strong);
  color: var(--ink-faint);
  background: rgba(255, 253, 248, 0.5);
}

.empty-card__title {
  font-size: 18px;
}

.empty-card__text {
  max-width: 380px;
  margin: 9px auto 0;
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--ink-soft);
}

.empty-card__actions {
  display: flex;
  justify-content: center;
  gap: 9px;
  margin-top: 18px;
  flex-wrap: wrap;
}

.empty-card__note {
  margin-top: 13px;
  font-size: 10.5px;
  color: var(--ink-faint);
}
</style>
