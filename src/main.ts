import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './styles/base.css'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')

/** APK 内的原生细节：状态栏、启动页、返回键；浏览器里全部跳过 */
async function setupNative(): Promise<void> {
  const { Capacitor } = await import('@capacitor/core')
  if (!Capacitor.isNativePlatform()) return

  const [{ StatusBar, Style }, { SplashScreen }, { App: CapacitorApp }] = await Promise.all([
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
    import('@capacitor/app'),
  ])

  await StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
  await StatusBar.setBackgroundColor({ color: '#f4efe5' }).catch(() => {})
  await SplashScreen.hide().catch(() => {})

  await CapacitorApp.addListener('backButton', () => {
    if (router.currentRoute.value.path !== '/today') {
      void router.push('/today')
    } else {
      void CapacitorApp.exitApp()
    }
  })
}

void setupNative()
