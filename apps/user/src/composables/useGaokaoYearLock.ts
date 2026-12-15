// apps/user/src/composables/useGaokaoYearLock.ts
// 高考年份锁定（纯前端，不改后端）：录取数据全库统一为同一年份，
// 用户不再在档案表选择高考年份。所有档案读写入口统一覆盖此值，
// 与前/后端展示、查询窗口口径保持一致。
// 改年份时须同步后端 haifeng.admission.unified-year 配置并刷库。
import { ref } from 'vue'

/** 高考年份固定值：与后端 haifeng.admission.unified-year 保持一致 */
export const FIXED_GAOKAO_YEAR = 2026

/** 年份锁定状态：恒为 true（年份全端固定） */
const gaokaoYearLocked = ref(true)

export function useGaokaoYearLock() {
  /**
   * 兼容既有调用方；无论传入何值，锁定状态恒为 true。
   * 保留参数以兼容 loadArchiveSmart / saveArchiveSmart 的既有调用。
   */
  function setGaokaoYearLocked(_val: boolean) {
    void _val
    gaokaoYearLocked.value = true
  }
  return { gaokaoYearLocked, setGaokaoYearLocked }
}
