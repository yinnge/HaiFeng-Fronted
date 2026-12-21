// apps/user/src/utils/gaokaoArchive.ts
// 高考档案统一存取源：登录用户走服务端接口；游客走 localStorage（刷新不丢）。
// 游客登录后首次读取时，若服务端尚无档案而本地有游客档案，则静默迁移入库。
// 省份锁定规则（模块级单例 useProvinceLock）：
// - 游客：省份随便切换；
// - 登录且服务端已保存过档案：省份锁定，导航栏与档案表单都不可再改；
// - 登录用户「第一次保存档案」时弹框确认「省份确认后不可再更改」。
// 选科锁定规则（模块级单例 useSubjectLock）：
// - 档案一旦保存（登录入库 / 游客 localStorage），选科即锁定不可更改；
// - 首次点「模拟填报」保存时弹框确认「一旦选中科目就不可更改，是否确认？」；
// - 后端 saveArchive 同样强制选科一致性，防止绕过接口改科。
import { ElMessageBox } from 'element-plus'
import { isLoggedIn } from '@haifeng/shared/utils/auth'
import {
  getArchive,
  saveArchive,
  type GaokaoArchiveForm,
  type GaokaoArchiveVO,
} from '@/api/gaokao'
import { useProvinceLock, FIXED_PROVINCE } from '@/composables/useProvinceLock'
import { useGaokaoYearLock, FIXED_GAOKAO_YEAR } from '@/composables/useGaokaoYearLock'
import { useSubjectLock } from '@/composables/useSubjectLock'

const GUEST_ARCHIVE_KEY = 'haifeng:guest-gaokao-archive'

/** 读取游客档案（localStorage） */
export function loadGuestArchive(): GaokaoArchiveForm | null {
  try {
    const raw = localStorage.getItem(GUEST_ARCHIVE_KEY)
    return raw ? (JSON.parse(raw) as GaokaoArchiveForm) : null
  } catch {
    return null
  }
}

/** 写游客档案（localStorage，刷新页面不丢） */
export function saveGuestArchive(form: GaokaoArchiveForm): void {
  try {
    // 年份全端固定：落盘前统一覆盖
    localStorage.setItem(GUEST_ARCHIVE_KEY, JSON.stringify({ ...form, gaokaoYear: FIXED_GAOKAO_YEAR }))
  } catch {
    // 存储异常静默
  }
}

export function clearGuestArchive(): void {
  try {
    localStorage.removeItem(GUEST_ARCHIVE_KEY)
  } catch {
    // 忽略
  }
}

export interface ArchiveSource {
  /** 档案数据（登录=服务端档案；游客=本地档案，字段为 Form 子集） */
  archive: GaokaoArchiveVO | null
  /** 是否来自游客本地存储 */
  fromGuest: boolean
}

/**
 * 智能读取档案：
 * - 已登录：读服务端档案；若服务端没有而本地有游客档案 → 静默迁移入库（saveArchive）后返回服务端档案；
 *   迁移失败则降级使用游客档案（不打断流程）。
 * - 未登录：直接读游客档案（绝不调需登录接口，避免 401 干扰）。
 *
 * 读取后同步「省份锁定」状态：已登录 + 服务端已有档案 → 锁定。
 */
export async function loadArchiveSmart(): Promise<ArchiveSource> {
  const source = await readArchiveSmart()
  // 省份全端固定为山西、年份全端统一：无论档案来自服务端还是游客本地，统一覆盖
  if (source.archive) {
    source.archive.gaokaoProvince = FIXED_PROVINCE
    source.archive.gaokaoYear = FIXED_GAOKAO_YEAR
  }
  const { setProvinceLocked } = useProvinceLock()
  setProvinceLocked(true)
  const { setGaokaoYearLocked } = useGaokaoYearLock()
  setGaokaoYearLocked(true)
  // 选科锁定：服务端/本地档案已有首选科目 → 科目已确认，禁止再改
  useSubjectLock().setSubjectLocked(!!source.archive?.subjectType)
  return source
}

async function readArchiveSmart(): Promise<ArchiveSource> {
  if (isLoggedIn()) {
    try {
      const res = await getArchive()
      if (res.data.data) {
        // 服务端已有档案，游客残留清除
        clearGuestArchive()
        return { archive: res.data.data, fromGuest: false }
      }
    } catch {
      // 查询失败降级走游客档案
    }
    const guest = loadGuestArchive()
    if (guest) {
      // 登录后首次：游客档案静默入库
      try {
        await saveArchive(guest)
        const res2 = await getArchive()
        if (res2.data.data) {
          clearGuestArchive()
          return { archive: res2.data.data, fromGuest: false }
        }
      } catch {
        // 迁移失败降级
      }
      return { archive: guest as GaokaoArchiveVO, fromGuest: true }
    }
    return { archive: null, fromGuest: false }
  }
  return { archive: loadGuestArchive() as GaokaoArchiveVO | null, fromGuest: true }
}

export interface SaveArchiveResult {
  /** 是否已写入服务端（登录用户） */
  toServer: boolean
  /** 用户在「省份确认」弹框点了取消（未保存） */
  canceled: boolean
}

/**
 * 首次保存档案（仅登录用户）前的省份确认。
 * 省份一旦确认入库即不可再修改（后端 saveArchive 同样强制），故保存前明确告知用户。
 * - 游客：随便切，不提示
 * - 已登录但省份已锁定：无需重复提示
 */
async function confirmProvinceBeforeSave(): Promise<boolean> {
  if (!isLoggedIn()) return true
  const { provinceLocked } = useProvinceLock()
  if (provinceLocked.value) return true
  try {
    await ElMessageBox.confirm(
      '省份确认之后不可再更改，是否继续？',
      '确认高考省份',
      {
        confirmButtonText: '确认并保存',
        cancelButtonText: '再想想',
        type: 'warning',
        closeOnClickModal: false,
      }
    )
    return true
  } catch {
    return false
  }
}

/**
 * 首次保存选科前的确认：科目一旦保存即锁定（后端 saveArchive 同样强制），
 * 故用户点「模拟填报」时明确告知「一旦选中科目就不可更改，是否确认？」。
 * - 已锁定（档案已有科目）：无需重复提示；
 * - 本次未选科：不提示，由表单校验拦截。
 */
async function confirmSubjectsBeforeSave(form: GaokaoArchiveForm): Promise<boolean> {
  const { subjectLocked } = useSubjectLock()
  if (subjectLocked.value || !form.subjectType) return true
  try {
    await ElMessageBox.confirm(
      '一旦选中科目就不可更改，是否确认？',
      '确认选科',
      {
        confirmButtonText: '确认并保存',
        cancelButtonText: '再想想',
        type: 'warning',
        closeOnClickModal: false,
      }
    )
    return true
  } catch {
    return false
  }
}

/** 保存档案：登录 → 入库（首次保存先确认省份/选科）；游客 → localStorage */
export async function saveArchiveSmart(form: GaokaoArchiveForm): Promise<SaveArchiveResult> {
  // 省份、年份全端固定：落库 / 落本地前强制覆盖，杜绝历史旧值被提交
  const payload: GaokaoArchiveForm = {
    ...form,
    gaokaoProvince: FIXED_PROVINCE,
    gaokaoYear: FIXED_GAOKAO_YEAR,
  }
  // 选科确认：首次保存科目时弹框，取消则中止（与省份确认同一入口，覆盖弹窗/首页卡片两处填报）
  if (!(await confirmSubjectsBeforeSave(payload))) {
    return { toServer: false, canceled: true }
  }
  if (isLoggedIn()) {
    if (!(await confirmProvinceBeforeSave())) {
      return { toServer: false, canceled: true }
    }
    await saveArchive(payload)
    clearGuestArchive()
    // 服务端已落档 → 省份锁定（恒 true），之后不可再改
    useProvinceLock().setProvinceLocked(true)
    // 选科已落档 → 锁定，科目按钮置灰不可改
    useSubjectLock().setSubjectLocked(true)
    return { toServer: true, canceled: false }
  }
  saveGuestArchive(payload)
  // 游客落本地同样锁定（刷新后仍不可改）
  useSubjectLock().setSubjectLocked(true)
  return { toServer: false, canceled: false }
}
