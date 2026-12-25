import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * 从专业组查询 / 教师代填页跳转进院校、专业、城市详情页时，
 * 将原返回按钮的文案和目标改为返回来路；其他入口保持原样。
 */
export function useAdmissionDetailBack(defaultLabel: string, defaultPath: string) {
  const route = useRoute()
  const router = useRouter()

  const from = computed(() => String(route.query.from || ''))
  const studentId = computed(() => String(route.query.studentId || ''))

  const backLabel = computed(() => {
    if (from.value === 'groups') return '返回专业组查询'
    if (from.value === 'teacher-fill') return '返回代填页面'
    return defaultLabel
  })

  const backTarget = computed(() => {
    if (from.value === 'groups') return '/gaokao/groups'
    if (from.value === 'teacher-fill' && studentId.value) {
      return `/teacher/students/${studentId.value}/fill`
    }
    return defaultPath
  })

  function goBack() {
    void router.push(backTarget.value)
  }

  return { backLabel, backTarget, goBack }
}
