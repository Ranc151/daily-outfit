import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/today' },
    { path: '/today', name: 'today', component: () => import('./views/TodayView.vue') },
    { path: '/wardrobe', name: 'wardrobe', component: () => import('./views/WardrobeView.vue') },
    {
      path: '/wardrobe/new',
      name: 'wardrobe-new',
      component: () => import('./views/ItemNewView.vue'),
    },
    {
      path: '/wardrobe/:id',
      name: 'wardrobe-detail',
      component: () => import('./views/ItemDetailView.vue'),
    },
    { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/today' },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})

export default router
