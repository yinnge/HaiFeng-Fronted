// apps/user/src/composables/useSubjectLock.ts
// 高考选科锁定状态（模块级单例，多组件共享）：
// - 档案一旦保存（登录入库 / 游客 localStorage），选科即锁定不可更改；
// - 与后端 GaokaoArchiveServiceImpl.saveArchive 的选科一致性校验互为兜底：
//   前端置灰只是体验层，接口绕过由后端拒绝。
// - 状态由 utils/gaokaoArchive.ts 的 loadArchiveSmart / saveArchiveSmart 同步。
import { ref } from 'vue'

/** 选科是否已确认保存（true = 科目按钮置灰不可改） */
const subjectLocked = ref(false)

export function useSubjectLock() {
  /** 同步锁定状态：档案已有首选科目即为已确认 */
  function setSubjectLocked(val: boolean) {
    subjectLocked.value = val
  }
  return { subjectLocked, setSubjectLocked }
}
