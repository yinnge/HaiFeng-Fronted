import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus, { ElMessageBox } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
// Web font：Inter Variable 管西文/数字，MiSans 管中文（统一族名与字重见 misans.css 生成脚本）
import '@fontsource-variable/inter/wght.css'
import './assets/styles/misans.css'

import App from './App.vue'
import router from './router'
import { setSessionExpiredHandler } from '@haifeng/shared'
import { useUserStore } from '@/store/modules/user'
import './assets/styles/index.css'

// 字体 A/B 对比：默认走系统字体栈（用户 2026-12-13 选定）；?font=misans 临时切回自托管 MiSans。
// 老的 ?font=system 链接保持可用——默认栈本身就是系统栈，无需额外 class。
// 不写 localStorage，去掉参数即恢复默认；不做任何淡入动画（避免引入合成层毛边）。
if (new URLSearchParams(window.location.search).get('font') === 'misans') {
  document.documentElement.classList.add('font-misans')
}

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(ElementPlus, { locale: zhCn })

// 会话过期（如服务器重启导致 token 失效）：统一弹"请重新登录"，确认后跳登录页
// 必须在 createPinia() 之后注册，handler 内 useUserStore() 才能拿到 store 实例
setSessionExpiredHandler(() => {
  // 立即清理 store 中的 token，使路由守卫 isLoggedIn() 立刻失效，
  // 避免「token 已清但 store 仍为脏值」导致反复 401 闪屏、点按钮不跳转
  useUserStore().logout()
  ElMessageBox.confirm('登录已过期，请重新登录', '提示', {
    confirmButtonText: '重新登录',
    cancelButtonText: '取消',
    type: 'warning',
    showClose: true,
    closeOnClickModal: false,
    closeOnPressEscape: true,
  })
    .then(() => {
      // 改用 SPA 内跳转（router.push）替代 window.location.href 整页刷新，
      // 避免「长时间 idle 后点路由 → 整个页面白屏刷新」的突兀感；
      // 带上 redirect 让重新登录后平滑回到触发失效前的那个路由。
      const redirect = router.currentRoute.value.fullPath
      router.push(`/login?redirect=${encodeURIComponent(redirect)}`)
    })
    .catch(() => {
      // 取消 / 关闭弹窗：留在当前页，按游客状态继续浏览
    })
})

// 标签页重新聚焦 / 从后台切回时刷新会员信息，使 admin 升级 VIP 后 UI（徽标/提示）实时更新。
// 后端 checkVip 已改为 DB 实时校验，故 VIP 按钮本身即时可用；此处仅同步前端展示。
function refreshMemberInfoOnFocus() {
  const userStore = useUserStore()
  if (userStore.isLoggedIn()) {
    userStore.fetchUserInfo()
  }
}
window.addEventListener('focus', refreshMemberInfoOnFocus)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refreshMemberInfoOnFocus()
  }
})

app.mount('#app')
