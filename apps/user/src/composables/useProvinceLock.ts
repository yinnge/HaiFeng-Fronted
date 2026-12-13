// apps/user/src/composables/useProvinceLock.ts
// 高考省份锁定状态（模块级单例，多组件共享）：
// 当前阶段仅山西有完整数据，故高考省份全端固定为山西（纯前端，不改后端）。
// - FIXED_PROVINCE：全端唯一省份；所有省份选择器默认此值且置灰不可改，
//   档案读写入口（utils/gaokaoArchive.ts）统一覆盖为此值。
// - provinceLocked：恒为 true（省份固定），所有消费方（吸附条 / 首页卡片 / 档案弹窗）
//   的 ProvincePicker 一律置灰，提示「省份已确认，不可修改」。
// 状态由 utils/gaokaoArchive.ts 的 loadArchiveSmart / saveArchiveSmart 同步。
import { ref } from 'vue'

/** 高考省份固定值：仅山西有完整数据，全端锁定为山西 */
export const FIXED_PROVINCE = '山西'

/** 省份锁定状态：恒为 true（省份全端固定为山西） */
const provinceLocked = ref(true)

export function useProvinceLock() {
  /**
   * 兼容既有调用方；无论传入何值，锁定状态恒为 true。
   * 保留参数以兼容 loadArchiveSmart / saveArchiveSmart 的既有调用。
   */
  function setProvinceLocked(_val: boolean) {
    void _val
    provinceLocked.value = true
  }
  return { provinceLocked, setProvinceLocked }
}
