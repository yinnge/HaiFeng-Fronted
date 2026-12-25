<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useUserStore } from '@/store/modules/user'
import { useSelectionStore } from '@/store/modules/selection'
import {
  getGroupPage,
  getMajorPage,
  getMajorSearchPage,
  getFavoriteGroups,
  getPlanTypeOptions,
  type AdmissionGroupVO,
  type AdmissionMajorVO,
  type AdmissionMajorSearchVO,
  type AdmissionQueryFilters,
  type GaokaoArchiveVO,
  type GuestArchiveParams,
} from '@/api/gaokao'
import { addFavorite, removeFavorite, getFavoriteStatus } from '@/api/favorite'
import { getCityBriefByName, getUniversityBriefByName, getMajorBriefByName } from '@/api/gaokao/brief'
import { loadArchiveSmart } from '@/utils/gaokaoArchive'
import { isLoggedIn } from '@haifeng/shared/utils/auth'
import { confirmLogin } from '@/utils/loginGuide'
import GroupRow from '@/components/gaokao/GroupRow.vue'
import MajorRow from '@/components/gaokao/MajorRow.vue'
import BriefInfoDrawer from '@/components/gaokao/BriefInfoDrawer.vue'
import ArchiveBar from '@/components/gaokao/ArchiveBar.vue'
import DiagnosisDialog from '@/components/gaokao/DiagnosisDialog.vue'
import AdmissionFilterPanel from '@/components/gaokao/AdmissionFilterPanel.vue'
import { diagnosisFields } from '@/components/gaokao/diagnosisFields'
import { getLevelDict, getMyPlans, type SafetyLevelDictVO } from '@/api/wish-plan'
import { useRechargeDialog } from '@/composables/useRechargeDialog'
import type { BriefDrawerData } from '@/types/gaokao/brief'
import {
  createAdmissionFilterState,
  type AdmissionQueryMode,
} from '@/types/gaokao/admissionFilter'

const router = useRouter()
const userStore = useUserStore()
const selectionStore = useSelectionStore()
const recharge = useRechargeDialog()

// 档案吸附条（本页共享组件）：顶部/悬浮「修改档案」按钮直接调用其弹窗，不再跳转 gaokao 页
const archiveBarRef = ref<InstanceType<typeof ArchiveBar> | null>(null)

// 档案数据
const archive = ref<GaokaoArchiveVO | null>(null)
// 防掉档诊断弹窗
const diagnosisVisible = ref(false)

/** 诊断档案已填写项数（与 DiagnosisDialog 同一口径） */
const diagnosisFilledCount = computed(() => {
  const a = archive.value as Record<string, unknown> | null
  if (!a) return 0
  return diagnosisFields.filter((f) => {
    const v = a[f.key as string]
    return v !== undefined && v !== null && v !== ''
  }).length
})
const diagnosisTotalCount = diagnosisFields.length
const diagnosisPercent = computed(() =>
  diagnosisTotalCount ? Math.round((diagnosisFilledCount.value / diagnosisTotalCount) * 100) : 0,
)

/** 投档总分 = 文化分 + 政策加分（后端按含加分总分口径查位次与线差） */
const totalScore = computed(() => {
  const a = archive.value
  if (!a?.score) return null
  return a.score + (a.policyBonus || 0)
})

/**
 * 游客档案随查询上行：后端 `admission/*` 接口免登录，但仍需档案参与选科过滤与
 * 安全系数计算。游客档案只存在浏览器（localStorage），故查询时一并带上，
 * 由后端 GuestArchiveResolver 组装成临时档案（不落库）。
 * 已登录用户走服务端档案，无需传（传了后端也以库中档案为准）。
 */
const guestArchiveParams = computed(() => {
  if (isLoggedIn() || !archive.value) return {}
  const a = archive.value
  return {
    gaokaoProvince: a.gaokaoProvince,
    gaokaoYear: a.gaokaoYear,
    score: a.score,
    policyBonus: a.policyBonus || 0,
    rank: a.rank,
    subjectType: a.subjectType,
    secondSubjectType: a.secondSubjectType,
    thirdSubjectType: a.thirdSubjectType,
    batchLineScore: a.batchLineScore,
  }
})

// 新筛选面板状态（院校优先 / 专业优先共用）
const filterState = reactive(createAdmissionFilterState())
const queryMode = ref<AdmissionQueryMode>('group')

// 筛选面板的档案参数（登录用户也随档案更新，用于刷新动态必选科目选项）
const filterArchiveParams = computed<GuestArchiveParams>(() => {
  const a = archive.value
  if (!a) return {}
  return {
    gaokaoProvince: a.gaokaoProvince,
    gaokaoYear: a.gaokaoYear,
    score: a.score,
    policyBonus: a.policyBonus || 0,
    rank: a.rank,
    subjectType: a.subjectType,
    secondSubjectType: a.secondSubjectType,
    thirdSubjectType: a.thirdSubjectType,
    batchLineScore: a.batchLineScore,
  }
})

// 招生类型筛选选项：后端字典启用项，含“普通”；多选内部 OR，与其他条件 AND
const planTypeOptions = ref<string[]>([])

async function fetchPlanTypeOptions() {
  try {
    const res = await getPlanTypeOptions()
    planTypeOptions.value = res.data.data || []
  } catch {
    planTypeOptions.value = []
  }
}



// 分页：专业组与专业优先每页 20 条（后端 size 合法范围 10~100）
const PAGE_SIZE = 20
// page = 当前页码；total = 后端返回的匹配总数（后续页 total=-1 时沿用首页值）
const pagination = reactive({
  page: 1,
  size: PAGE_SIZE,
  total: 0,
})

// 专业优先模式结果（简版展示 + 页码分页）
const majorResults = ref<AdmissionMajorSearchVO[]>([])
const majorSearchLoading = ref(false)
const majorPagination = reactive({
  page: 1,
  size: PAGE_SIZE,
  total: 0,
})
const majorTotal = computed(() =>
  majorPagination.total >= 0 ? majorPagination.total : majorResults.value.length,
)

const safetyColorMap: Record<string, string> = {
  '搏': '#ef4444',
  '冲': '#f97316',
  '稳': '#eab308',
  '保': '#22c55e',
  '垫': '#3b82f6',
  '禁': '#94a3b8',
  '缺': '#94a3b8',
}
function majorSafetyPercent(level: number | null): string {
  return level == null ? '—' : `${Math.round(level * 100)}%`
}
function formatTuition(tuition: number | null): string {
  if (tuition == null) return '学费未知'
  return tuition === 0 ? '免学费' : `${tuition} 元/年`
}
function formatSubjects(requirementType: string | null, subjects: string[] | null): string {
  const list = (subjects || []).join('、')
  if (!requirementType || requirementType === '不限') return list || '不限'
  return list ? `${requirementType}：${list}` : requirementType
}

// 安全系数档位筛选（写死 5 档：搏/冲/稳/保/垫）
// 搏档查询下限用 0.01（排除"禁"报组），卡片仍显示 0.00 ~ 0.30
const safetyLevelOptions = [
  { short: '搏', name: '大胆冲刺', min: 0.01, max: 0.30, rangeText: '0.00 ~ 0.30', color: '#FF4D4F' },
  { short: '冲', name: '可以冲击', min: 0.30, max: 0.50, rangeText: '0.30 ~ 0.50', color: '#FFA940' },
  { short: '稳', name: '较为稳妥', min: 0.50, max: 0.70, rangeText: '0.50 ~ 0.70', color: '#FADB14' },
  { short: '保', name: '比较安全', min: 0.70, max: 0.85, rangeText: '0.70 ~ 0.85', color: '#52C41A' },
  { short: '垫', name: '高度保底', min: 0.85, max: 1.00, rangeText: '0.85 ~ 1.00', color: '#1890FF' },
]
const activeSafetyShort = ref<string | null>(null)

// 点击档位：再次点击同一档取消筛选，回到"全部"
function toggleSafetyLevel(opt: (typeof safetyLevelOptions)[number]) {
  activeSafetyShort.value = activeSafetyShort.value === opt.short ? null : opt.short
  handleSearch()
}

// 「全部」：清除档位筛选，查询全部专业组
function selectAllSafety() {
  if (activeSafetyShort.value === null) return
  activeSafetyShort.value = null
  handleSearch()
}

// 专业组列表
const groups = ref<AdmissionGroupVO[]>([])
const loading = ref(false)

// ==================== 专业组收藏（targetType=admission_group） ====================
const FAV_TARGET_TYPE = 'admission_group' as const
/** 仅看收藏开关（临时态，不持久化）；收藏优先级高：开启后筛选失效，退出后筛选条件保留 */
const favOnly = ref(false)
/** 当前列表已收藏的 group id 集合（id 为自增整数，接口按 string 防精度） */
const favIds = ref<Set<string>>(new Set())
/** 已下架/删除的收藏 id：组已查不到但收藏记录仍在，提示用户一键清理 */
const invalidFavIds = ref<string[]>([])
const clearingInvalid = ref(false)

/** 未登录统一引导；返回 true 表示已登录可继续 */
async function requireLogin(): Promise<boolean> {
  if (isLoggedIn()) return true
  userStore.setRedirectPath(router.currentRoute.value.fullPath)
  if (await confirmLogin('收藏功能需登录后使用，请先登录')) {
    router.push('/login')
  }
  return false
}

/** 回填当前页专业组的星标状态（/favorite/status 单次上限 100，按 100 分批兜底） */
async function refreshFavStatus(list: AdmissionGroupVO[]) {
  if (!isLoggedIn() || !list.length) return
  const ids = list.map(g => String(g.id))
  for (let i = 0; i < ids.length; i += 100) {
    try {
      const res = await getFavoriteStatus(FAV_TARGET_TYPE, ids.slice(i, i + 100))
      const next = new Set(favIds.value)
      for (const id of res.data.data || []) next.add(String(id))
      favIds.value = next
    } catch {
      /* 收藏状态回填失败忽略，星标保持默认灰色 */
    }
  }
}

/** 星标点击：切换收藏/取消收藏；收藏视图内取消则从列表移除 */
async function toggleFavorite(group: AdmissionGroupVO) {
  if (!(await requireLogin())) return
  const idStr = String(group.id)
  const isFav = favIds.value.has(idStr)
  try {
    if (isFav) {
      await removeFavorite(FAV_TARGET_TYPE, idStr)
      const next = new Set(favIds.value)
      next.delete(idStr)
      favIds.value = next
      ElMessage.success('已取消收藏')
      if (favOnly.value) {
        groups.value = groups.value.filter(g => String(g.id) !== idStr)
        pagination.total = groups.value.length
      }
    } else {
      await addFavorite(FAV_TARGET_TYPE, idStr)
      favIds.value = new Set(favIds.value).add(idStr)
      ElMessage.success('收藏成功')
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '收藏操作失败')
  }
}

/** 一键清理已下架/删除的失效收藏（逐条调幂等的取消收藏接口） */
async function clearInvalidFavorites() {
  const ids = [...invalidFavIds.value]
  if (!ids.length || clearingInvalid.value) return
  clearingInvalid.value = true
  try {
    await Promise.all(ids.map(id => removeFavorite(FAV_TARGET_TYPE, id)))
    const next = new Set(favIds.value)
    for (const id of ids) next.delete(id)
    favIds.value = next
    invalidFavIds.value = []
    ElMessage.success(`已清理 ${ids.length} 个失效收藏`)
  } catch (e: any) {
    ElMessage.error(e?.message || '清理失败，请重试')
  } finally {
    clearingInvalid.value = false
  }
}

/**
 * 「查看收藏」toggle：进入收藏视图调独立接口只展示收藏的专业组（筛选组件隐藏、条件保留），
 * 退出回到常规查询（loadGroups 重新按当前筛选条件加载）。
 */
async function toggleFavOnly() {
  if (!favOnly.value && !(await requireLogin())) return
  favOnly.value = !favOnly.value
  if (!favOnly.value) invalidFavIds.value = []
  if (favOnly.value && queryMode.value === 'major') queryMode.value = 'group'
  await loadGroups(true)
}

// 切换查询模式：退出收藏视图后按同一套筛选条件重查
function onModeChange(mode: AdmissionQueryMode) {
  if (queryMode.value === mode) return
  queryMode.value = mode
  if (favOnly.value) {
    favOnly.value = false
    invalidFavIds.value = []
  }
  handleSearch()
}

// 展开的专业组 ID
const expandedGroupId = ref<string | null>(null)
const majorLoading = ref(false)
const majors = ref<AdmissionMajorVO[]>([])

// 简要信息抽屉
const drawerVisible = ref(false)
const drawerData = ref<BriefDrawerData | null>(null)

// 小贴士面板显隐
const tipsVisible = ref(false)

// 是否 normal 用户
const isNormal = computed(() => userStore.userInfo?.memberType === 'normal')

// 档位字典（搏/冲/稳/保/垫）+ 推荐上限
const levelDict = ref<SafetyLevelDictVO[]>([])

/**
 * 游客兜底档位字典：`/wish-plan/level-dict` 整类挂 @RequireLogin（会员权益上限），
 * 游客调用必然 401。这里用本地五档配置兜底，保证「冲稳保垫」图例照常展示
 * （limit=0 表示游客不做档位数量限制）。
 */
const GUEST_LEVEL_DICT: SafetyLevelDictVO[] = safetyLevelOptions.map((o) => ({
  code: o.short,
  name: o.name,
  nameShort: o.short,
  minCoefficient: o.min,
  maxCoefficient: o.max,
  color: o.color,
  description: `${o.name}（安全系数 ${o.rangeText}）`,
  limit: 0,
}))

// 档位简写 -> countByLevel 的 key
const LEVEL_KEY_MAP: Record<string, 'reachHigh' | 'reach' | 'match' | 'safe' | 'floor'> = {
  '搏': 'reachHigh',
  '冲': 'reach',
  '稳': 'match',
  '保': 'safe',
  '垫': 'floor',
}

function countForLevel(levelShort: string): number {
  const key = LEVEL_KEY_MAP[levelShort]
  if (!key) return 0
  return selectionStore.countByLevel[key] || 0
}

// 拉取档位字典（含推荐上限）；游客用本地兜底字典，失败静默降级
async function fetchLevelDict() {
  if (!isLoggedIn()) {
    levelDict.value = GUEST_LEVEL_DICT
    return
  }
  try {
    const res = await getLevelDict()
    levelDict.value = res.data.data || []
  } catch {
    // 图例加载失败不影响专业选择
    levelDict.value = GUEST_LEVEL_DICT
  }
}

// 加载档案（登录=服务端，游客=localStorage；登录且服务端无档案时游客档案自动迁移入库）
async function loadArchive() {
  try {
    const { archive: a } = await loadArchiveSmart()
    archive.value = a
    if (!archive.value) {
      await ElMessageBox.alert(
        '你还未填写高考档案，暂时无法查询专业组。请先填写档案信息后再来查询。',
        '请先填写档案',
        {
          confirmButtonText: '去填写档案',
          type: 'warning',
          showClose: false,
          closeOnClickModal: false,
          closeOnPressEscape: false,
        }
      )
      // 本页弹窗填写，不再跳转 gaokao 页
      archiveBarRef.value?.openDialog()
      return
    }
    loadGroups()
  } catch (e: any) {
    ElMessage.error(e?.message || '加载档案失败')
  }
}

// 档案保存成功（吸附条弹窗）：重新加载档案，内部会按新档案重查专业组
function onArchiveSaved() {
  archiveMissingPrompted = false
  loadArchive()
}

// 防掉档诊断保存成功：更新本页档案并按新投档总分/位次重查专业组
function onDiagnosisSaved(form: GaokaoArchiveVO | import('@/api/gaokao').GaokaoArchiveForm) {
  archive.value = { ...(archive.value || ({} as GaokaoArchiveVO)), ...form } as GaokaoArchiveVO
  loadGroups()
}

/**
 * 后端返回「档案不存在」(1010) 时只提示一次并直接打开档案弹窗。
 * 原实现每次都 `ElMessage.error`，查询/翻页时会连续弹提示（"一直在弹"）。
 */
let archiveMissingPrompted = false
function promptArchiveOnce(msg: string) {
  if (archiveMissingPrompted) return
  archiveMissingPrompted = true
  ElMessage.warning(msg || '请先填写高考档案')
  archiveBarRef.value?.openDialog()
}

// 列表请求防竞态：每次发起新查询都取消上一笔，并用序号丢弃过期响应
// （快速点档位/查询时，旧请求晚到会把新结果覆盖掉）
let groupPageAbort: AbortController | null = null
let groupPageSeq = 0
let majorPageAbort: AbortController | null = null
let majorPageSeq = 0

function buildAdmissionParams(page: number, size: number): AdmissionQueryFilters & GuestArchiveParams {
  const f = filterState
  const params: AdmissionQueryFilters & GuestArchiveParams = {
    batch: archive.value?.batch || '',
    sort: f.sort,
    page,
    size,
    ...guestArchiveParams.value,
  }
  const keyword = f.searchKeyword.trim()
  if (keyword) {
    if (f.searchTarget === 'major') params.majorName = keyword
    else params.universityName = keyword
  }
  if (f.locations.length) {
    params.locations = f.locations.map((loc) => ({
      provinceName: loc.provinceName,
      ...(loc.cities && loc.cities.length ? { cities: [...loc.cities] } : {}),
    }))
  }
  if (f.catalogMajorIds.length) params.catalogMajorIds = [...f.catalogMajorIds]
  if (f.planTypes.length) params.planTypes = [...f.planTypes]
  if (f.tags.length) params.tags = [...f.tags]
  if (f.famousUnion.length) params.famousUnion = [...f.famousUnion]
  if (f.category.length) params.category = [...f.category]
  if (f.nature.length) params.nature = [...f.nature]
  if (f.educationLevel.length) params.educationLevel = [...f.educationLevel]
  if (f.department.length) params.department = [...f.department]
  if (f.evaluationGrades.length) params.evaluationGrades = [...f.evaluationGrades]
  if (f.requiredSubjects.length) params.requiredSubjects = [...f.requiredSubjects]
  const minTuition = f.minTuition
  const maxTuition = f.maxTuition
  const tuitionValid = !(minTuition != null && maxTuition != null && minTuition > maxTuition)
  if (tuitionValid) {
    if (minTuition != null) params.minTuition = minTuition
    if (maxTuition != null) params.maxTuition = maxTuition
  }
  const active = safetyLevelOptions.find((o) => o.short === activeSafetyShort.value)
  if (active) {
    params.minSafetyLevel = active.min
    params.maxSafetyLevel = active.max
  }
  return params
}

// 加载专业组。reset=true 表示新一轮查询（搜索/切档/换档案），回到第 1 页；
// reset=false 时可传 targetPage 翻到指定页。
async function loadGroups(reset = true, targetPage?: number) {
  if (!archive.value) return
  if (queryMode.value === 'major' && !favOnly.value) {
    await loadMajorSearch(reset, targetPage)
    return
  }
  if (reset) {
    pagination.page = 1
    pagination.total = 0
    groups.value = []
    expandedGroupId.value = null
    majors.value = []
  } else if (typeof targetPage === 'number') {
    pagination.page = targetPage
  }
  loading.value = true

  // 取消上一笔列表请求，避免旧响应覆盖新结果
  groupPageAbort?.abort()
  const controller = new AbortController()
  groupPageAbort = controller
  const seq = ++groupPageSeq

  try {
    // 收藏视图：收藏优先级高，忽略筛选面板与档位，调独立接口一次取全部收藏组
    if (favOnly.value) {
      const res = await getFavoriteGroups({ ...guestArchiveParams.value })
      if (seq !== groupPageSeq) return
      const data = res.data.data
      groups.value = data?.groups || []
      // 后台已下架/删除的组：记录仍在收藏表但查不到，提示用户一键清理
      invalidFavIds.value = (data?.invalidIds || []).map(String)
      pagination.page = 1
      pagination.total = groups.value.length
      // 收藏视图的组天然都是已收藏，回填星标
      const next = new Set(favIds.value)
      for (const g of groups.value) next.add(String(g.id))
      favIds.value = next
      return
    }

    const res = await getGroupPage(
      buildAdmissionParams(pagination.page, pagination.size),
      controller.signal
    )
    // 期间已有更新的查询发出，本批结果作废
    if (seq !== groupPageSeq) return
    const data = res.data.data
    const records = data.records || []
    groups.value = records
    // 后端只在第一页统计总数（total = -1 表示本页未统计），后续页沿用首页拿到的 total
    if (typeof data.total === 'number' && data.total >= 0) {
      pagination.total = data.total
    }
    if (records.length === 0) {
      if (pagination.page === 1) pagination.total = 0
      else pagination.total = Math.max(pagination.total, (pagination.page - 1) * pagination.size)
    }
    expandedGroupId.value = null
    majors.value = []
    // 回填本页星标状态（登录用户才查，分批 100 个）
    refreshFavStatus(records)
  } catch (e: any) {
    // 被新一轮查询主动取消，静默丢弃
    if (controller.signal.aborted || seq !== groupPageSeq) return
    const msg = e?.message || '加载专业组失败'
    // 档案缺失（1010）：提示一次 + 直接打开档案弹窗，避免每次查询都弹提示
    if (msg.includes('档案')) {
      promptArchiveOnce(msg)
    } else {
      ElMessage.error(msg)
    }
  } finally {
    if (seq === groupPageSeq) {
      loading.value = false
    }
  }
}

// 专业优先检索：复用同一套筛选与排序条件
async function loadMajorSearch(reset = true, targetPage?: number) {
  if (!archive.value) return
  if (reset) {
    majorPagination.page = 1
    majorPagination.total = 0
    majorResults.value = []
  } else if (typeof targetPage === 'number') {
    majorPagination.page = targetPage
  }
  majorSearchLoading.value = true

  groupPageAbort?.abort()
  const controller = new AbortController()
  groupPageAbort = controller
  const seq = ++groupPageSeq
  try {
    const res = await getMajorSearchPage(
      buildAdmissionParams(majorPagination.page, majorPagination.size),
      controller.signal
    )
    if (seq !== groupPageSeq) return
    const data = res.data.data
    const records = data.records || []
    majorResults.value = records
    if (typeof data.total === 'number' && data.total >= 0) {
      majorPagination.total = data.total
    }
    if (records.length === 0) {
      if (majorPagination.page === 1) majorPagination.total = 0
      else majorPagination.total = Math.max(majorPagination.total, (majorPagination.page - 1) * majorPagination.size)
    }
  } catch (e: any) {
    if (controller.signal.aborted || seq !== groupPageSeq) return
    const msg = e?.message || '加载专业结果失败'
    if (msg.includes('档案')) {
      promptArchiveOnce(msg)
    } else {
      ElMessage.error(msg)
    }
  } finally {
    if (seq === groupPageSeq) {
      majorSearchLoading.value = false
    }
  }
}

// 专业组分页跳转
function goGroupPage(page: number) {
  if (page === pagination.page || loading.value) return
  loadGroups(false, page)
}

// 专业优先分页跳转
function goMajorPage(page: number) {
  if (page === majorPagination.page || majorSearchLoading.value) return
  loadMajorSearch(false, page)
}

// 搜索 / 切档位：重置列表并从第一批重新加载（120ms 去抖，避免连点重复请求）
let searchTimer: ReturnType<typeof setTimeout> | null = null
function handleSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchTimer = null
    loadGroups(true)
  }, 120)
}

/** 拉取组内全部专业明细（明细数量较少，不分页展示；后端单页上限 100，超量时补拉剩余页） */
async function fetchAllGroupMajors(groupId: string, signal: AbortSignal): Promise<AdmissionMajorVO[]> {
  const size = 100
  const first = await getMajorPage(
    { groupId, page: 1, size, ...guestArchiveParams.value },
    signal
  )
  const firstData = first.data.data
  const records = [...(firstData?.records || [])]
  const total = typeof firstData?.total === 'number' ? firstData.total : records.length
  const pages = Math.min(Math.ceil(total / size), 50)
  for (let page = 2; page <= pages; page += 1) {
    if (signal.aborted) break
    const res = await getMajorPage(
      { groupId, page, size, ...guestArchiveParams.value },
      signal
    )
    const pageRecords = res.data.data?.records || []
    if (!pageRecords.length) break
    records.push(...pageRecords)
  }
  return records
}

// 展开/收起专业组
async function toggleExpand(groupId: string) {
  if (expandedGroupId.value === groupId) {
    expandedGroupId.value = null
    majors.value = []
    return
  }
  expandedGroupId.value = groupId
  majorLoading.value = true
  majors.value = []

  majorPageAbort?.abort()
  const controller = new AbortController()
  majorPageAbort = controller
  const seq = ++majorPageSeq
  try {
    const records = await fetchAllGroupMajors(groupId, controller.signal)
    // 快速切换组时，旧组的明细不能覆盖新组
    if (seq !== majorPageSeq || expandedGroupId.value !== groupId) return
    majors.value = records
  } catch (e: any) {
    if (controller.signal.aborted || seq !== majorPageSeq) return
    ElMessage.error(e?.message || '加载专业明细失败')
  } finally {
    if (seq === majorPageSeq) majorLoading.value = false
  }
}

// 切换专业选中状态
async function toggleMajorSelection(group: AdmissionGroupVO, major: AdmissionMajorVO) {
  if (major.levelShort === '禁') {
    ElMessage.warning('该专业为禁级别，不允许添加')
    return
  }
  // 仅"添加"时校验档位推荐上限（取消勾选放行）
  const isSelected = selectionStore.isMajorSelected(group.id, major.majorCode)
  // 数据不足：允许加入，但必须二次确认（取消勾选无需确认）
  if (!isSelected && major.levelShort === '缺') {
    try {
      await ElMessageBox.confirm(
        major.firstYear
          ? '该专业为首年招生，暂无历史录取数据，无法评估录取概率，是否仍要加入志愿表？'
          : '该专业历史数据不足，无法评估录取概率，是否仍要加入志愿表？',
        major.firstYear ? '首年招生' : '数据不足',
        { type: 'warning', confirmButtonText: '仍要加入', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
  }
  if (!isSelected) {
    const dict = levelDict.value.find(d => d.nameShort === major.levelShort)
    if (dict && dict.limit > 0) {
      const selected = countForLevel(major.levelShort)
      if (selected >= dict.limit) {
        ElMessage.warning(`「${dict.name}」档已达推荐上限 ${dict.limit} 个（当前已选 ${selected} 个），无法继续添加`)
        return
      }
    }
  }
  selectionStore.toggleMajor(
    group.id,
    {
      groupName: group.groupName,
      universityName: group.universityName,
      levelShort: group.levelShort,
      safetyLevel: group.safetyLevel,
    },
    {
      majorCode: major.majorCode,
      majorName: major.majorName,
      levelShort: major.levelShort,
      safetyLevel: major.safetyLevel,
    }
  )
}

// 查看志愿表
function goPlans() {
  router.push('/gaokao/plans')
}

// 清除志愿表（清除本地暂存的全部已选专业，纯前端，无需后端）
async function handleClearSelection() {
  if (selectionStore.totalCount === 0) {
    ElMessage.info('当前还没有已选专业')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定要清除全部已选专业吗？共 ${selectionStore.totalCount} 个，此操作不可撤销。`,
      '清除志愿表',
      {
        confirmButtonText: '清除',
        cancelButtonText: '取消',
        type: 'warning',
        confirmButtonClass: 'el-button--danger',
      }
    )
    selectionStore.clearSelection()
    ElMessage.success('已清除所选专业')
  } catch {
    // 用户取消，不做处理
  }
}

// 查看 AI 智能分析记录：非 VIP 引导升级；VIP 无志愿表则提示先添加；有则跳最新志愿表的记录页
async function goAiHistory() {
  const mt = userStore.userInfo?.memberType || 'normal'
  if (mt !== 'vip') {
    ElMessage.warning('您还不是VIP用户')
    recharge.open()
    return
  }
  try {
    const res = await getMyPlans()
    const plans = res.data.data || []
    if (plans.length === 0) {
      ElMessage.warning('请先添加志愿表')
      return
    }
    router.push(`/gaokao/pdf-history/${plans[0].id}`)
  } catch (e: any) {
    ElMessage.error(e?.message || '获取志愿表失败')
  }
}

// 打开院校简要信息抽屉
function openUniversityDrawer(name: string) {
  drawerData.value = { type: 'university', name }
  drawerVisible.value = true
}

// 打开城市简要信息抽屉
function openCityDrawer(name: string) {
  drawerData.value = { type: 'city', name }
  drawerVisible.value = true
}

// 打开专业简要信息抽屉。
// 大类/试验班明细（extraMajorNames 非空）：弹窗让用户选一个真实专业再跳；
// 标准专业明细（extraMajorNames 为空）：直接用明细名。
// 候选由 MajorRow 点击行随事件传入：同名大类在各校包含不同专业，按 name 反查会串校。
function openMajorDrawer(name: string, extraMajorNames: string[] = []) {
  // 候选由点击行直接传入：同名大类在各校包含不同专业，按 name 反查会串到别的学校
  const candidates = extraMajorNames
  if (candidates.length <= 1) {
    drawerData.value = { type: 'major', name: candidates.length === 1 ? candidates[0] : name }
    drawerVisible.value = true
    return
  }
  majorPickSource.value = name
  majorPickCandidates.value = candidates
  majorPickSelected.value = candidates[0]
  majorPickVisible.value = true
}

// 大类多候选选择弹窗状态
const majorPickVisible = ref(false)
const majorPickSource = ref('')
const majorPickCandidates = ref<string[]>([])
const majorPickSelected = ref('')

function confirmMajorPick() {
  majorPickVisible.value = false
  if (majorPickSelected.value) {
    void navigateToBriefDetail('major', majorPickSelected.value)
  }
}

// ===== 点击院校/城市/专业名直接跳转详情（不再经过简要信息抽屉） =====
// 带 from=groups 供详情页把返回按钮改为「返回专业组查询」
type BriefDetailType = 'university' | 'city' | 'major'
async function navigateToBriefDetail(type: BriefDetailType, name: string) {
  try {
    const res = type === 'city'
      ? await getCityBriefByName(name)
      : type === 'major'
        ? await getMajorBriefByName(name)
        : await getUniversityBriefByName(name)
    const id = res.data.data?.id
    if (!id) {
      ElMessage.warning(`未找到「${name}」的详情`)
      return
    }
    const path = type === 'city' ? `/city/${id}` : type === 'major' ? `/major/${id}` : `/university/${id}`
    void router.push({ path, query: { from: 'groups' } })
  } catch (e: any) {
    ElMessage.error(e?.message || `获取「${name}」详情失败`)
  }
}

function goUniversityDetail(name: string) {
  void navigateToBriefDetail('university', name)
}

function goCityDetail(name: string) {
  void navigateToBriefDetail('city', name)
}

/** 专业名跳转：大类含多个二级专业时先弹窗选择，选完直跳详情 */
function goMajorDetail(name: string, extraMajorNames: string[] = []) {
  const candidates = extraMajorNames
  if (candidates.length > 1) {
    majorPickSource.value = name
    majorPickCandidates.value = candidates
    majorPickSelected.value = candidates[0]
    majorPickVisible.value = true
    return
  }
  void navigateToBriefDetail('major', candidates.length === 1 ? candidates[0] : name)
}

// ===== 回到顶部：滚动超过约一屏后显示，平滑滚回页首（尊重系统 reduced-motion）=====
const showBackToTop = ref(false)
function handleScroll() {
  showBackToTop.value = window.scrollY > 320
}
function scrollToTop() {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

onMounted(() => {
  loadArchive()
  fetchLevelDict()
  fetchPlanTypeOptions()
  // 进入专业组查询页即清理指向已删除/禁用专业组的孤儿暂存项，使"志愿表"角标计数准确
  selectionStore.pruneInvalidSelections()

  // 回到顶部按钮显隐：passive 监听滚动，进入页面先同步一次位置
  window.addEventListener('scroll', handleScroll, { passive: true })
  handleScroll()
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
  // 页面离开时取消在途请求，避免迟到响应写进已卸载的组件状态
  groupPageAbort?.abort()
  majorPageAbort?.abort()
  if (searchTimer) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
})
</script>

<template>
  <div class="min-h-screen flex flex-col bg-surface-bg">
    <!-- 档案吸附条：与 gaokao 首页共享组件；本页向下滚动时抽屉式收起，回顶展开。
         province-dialog：省份按钮改为「点击打开档案弹窗」——本页专业组按档案省份过滤，
         直接切省份不会刷新列表，改走弹窗保存后由 onArchiveSaved 重查，列表随之更新 -->
    <ArchiveBar ref="archiveBarRef" collapsible province-dialog @saved="onArchiveSaved" />

    <!-- 内容区锁 1200px（含 px-6 两侧留白共 1248px），与 GroupRow 卡片 1200px 对齐 -->
    <main class="flex-1 mx-auto px-6 py-8 w-full max-w-[1248px]">
      <!-- 顶部操作栏 -->
      <div class="flex justify-between items-center mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">专业组查询</h1>
          <p class="text-sm text-gray-500 mt-1">根据你的高考档案，智能筛选可报考的专业组</p>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="btn-brand flex items-center gap-1.5 !px-4 !py-2 text-sm"
            @click="diagnosisVisible = true"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m9 12 2 2 4-4" />
            </svg>
            防掉档诊断
            <span class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-white/25">
              {{ diagnosisFilledCount }}/{{ diagnosisTotalCount }}
            </span>
          </button>
          <button
            class="btn-secondary px-4 py-2 text-sm flex items-center gap-1.5"
            @click="archiveBarRef?.openDialog()"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            修改档案
          </button>
          <button
            class="btn-secondary px-4 py-2 text-sm flex items-center gap-1.5 border-brand-orange/30 text-[#c2410c] hover:border-brand-orange hover:bg-orange-50 hover:text-[#9a3412] hover:shadow-[0_2px_8px_rgba(249,115,22,0.12)]"
            @click="goAiHistory"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            AI智能分析记录
          </button>
          <button
            class="btn-brand flex items-center gap-2"
            @click="goPlans"
          >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <span>志愿表</span>
          <span class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-white/25">
            {{ selectionStore.totalCount }}
          </span>
        </button>
        </div>
      </div>

      <!-- 防掉档诊断引导横幅：完成度 + 一键补充档案 -->
      <div class="diagnosis-banner mb-6 flex items-center gap-4 flex-wrap">
        <span class="diagnosis-banner-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-bold text-[#9a3412]">防掉档诊断 · 补充个人档案</p>
          <p class="text-xs text-[#b45309] mt-0.5 leading-relaxed">
            政策加分、专项资格、体检与体能等信息填得越全，越能避开退档风险；鼠标移到字段名上可看填写说明
          </p>
        </div>
        <div class="diagnosis-banner-progress shrink-0">
          <div class="flex items-center justify-between text-xs font-semibold text-[#9a3412] mb-1">
            <span>已完善</span>
            <span>{{ diagnosisFilledCount }} / {{ diagnosisTotalCount }} 项（{{ diagnosisPercent }}%）</span>
          </div>
          <div class="diagnosis-banner-track"><div class="diagnosis-banner-bar" :style="{ width: `${diagnosisPercent}%` }" /></div>
        </div>
        <button
          type="button"
          class="shrink-0 rounded-xl bg-brand-orange px-5 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(249,115,22,0.2)] transition-all hover:bg-brand-orange-dark hover:shadow-[0_6px_16px_rgba(249,115,22,0.26)]"
          @click="diagnosisVisible = true"
        >
          {{ diagnosisFilledCount ? '继续填写' : '去填写' }}
        </button>
      </div>

      <!-- 查询筛选面板：收藏视图下隐藏筛选条件（条件值保留，退出即恢复） -->
      <AdmissionFilterPanel
        v-if="!favOnly"
        :model="filterState"
        :mode="queryMode"
        :plan-type-options="planTypeOptions"
        :archive-params="filterArchiveParams"
        @update:mode="onModeChange"
        @change="handleSearch"
      />

      <!-- 档案/批次元信息 + 查看收藏 -->
      <div class="mb-6 rounded-xl border border-surface-border bg-white/80 px-4 py-3 flex items-center gap-4 text-sm flex-wrap">
        <span class="inline-flex items-center text-gray-500">
          <svg class="w-4 h-4 mr-1.5 text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          批次：<span class="font-semibold text-gray-700">{{ archive?.batch || '-' }}</span>
        </span>
        <span v-if="archive?.policyBonus" class="text-gray-300">|</span>
        <span v-if="archive?.policyBonus" class="inline-flex items-center text-gray-500">
          投档总分：<span class="font-semibold text-brand-orange">{{ totalScore }} 分</span>
          <span class="text-xs text-gray-400 ml-1">（文化分 {{ archive?.score }} + 加分 {{ archive?.policyBonus }}）</span>
        </span>
        <span class="text-gray-300">|</span>
        <span class="inline-flex items-center text-gray-500">
          <svg class="w-4 h-4 mr-1.5 text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <template v-if="queryMode === 'major' && !favOnly">
            共 <span class="font-semibold text-gray-700 mx-1">{{ majorTotal }}</span> 条专业结果
          </template>
          <template v-else>
            共 <span class="font-semibold text-gray-700 mx-1">{{ pagination.total }}</span> 个专业组
          </template>
        </span>
        <!-- 查看收藏 / 退出收藏：始终可见，收藏视图下筛选条件隐藏但保留，退出即恢复 -->
        <button
          class="ml-auto shrink-0 rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-all border"
          :class="favOnly
            ? 'bg-amber-50 text-amber-600 border-amber-300 hover:bg-amber-100'
            : 'bg-white text-gray-600 border-surface-border hover:border-amber-300 hover:text-amber-600'"
          @click="toggleFavOnly"
        >
          <svg class="w-4 h-4" :fill="favOnly ? 'currentColor' : 'none'" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.196-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.783-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
          </svg>
          {{ favOnly ? '退出收藏' : '查看收藏' }}
        </button>
      </div>

      <!-- 已下架收藏提示：后台删除/下架的组，收藏记录仍在，用户可一键清理 -->
      <div
        v-if="favOnly && invalidFavIds.length"
        class="mb-4 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800"
      >
        <svg class="w-5 h-5 shrink-0 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <span>有 <strong class="font-semibold mx-1">{{ invalidFavIds.length }}</strong> 个收藏的专业组已被下架或删除</span>
        <button
          class="ml-auto shrink-0 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 disabled:opacity-50"
          :disabled="clearingInvalid"
          @click="clearInvalidFavorites"
        >{{ clearingInvalid ? '清理中...' : '一键清理' }}</button>
      </div>

      <!-- 安全系数档位筛选：彩色小球 + 简称 + 四字描述的档位卡片；收藏视图下隐藏 -->
      <div v-if="!favOnly" class="grid grid-cols-3 sm:grid-cols-6 gap-3 mb-6" role="group" aria-label="安全系数档位筛选">
        <!-- 全部：点击清除档位筛选，回到查询全部 -->
        <button
          type="button"
          class="safety-card"
          :class="{ 'is-active': activeSafetyShort === null }"
          :aria-pressed="activeSafetyShort === null"
          @click="selectAllSafety"
        >
          <div class="flex items-center gap-2 mb-1.5">
            <span class="h-3.5 w-3.5 shrink-0 rounded-full bg-gradient-to-br from-gray-400 to-gray-500"></span>
            <span class="text-base font-bold leading-none text-gray-700">全部</span>
          </div>
          <div class="text-[11px] text-gray-400">不限系数</div>
        </button>
        <button
          v-for="opt in safetyLevelOptions"
          :key="opt.short"
          type="button"
          class="safety-card"
          :class="{ 'is-active': activeSafetyShort === opt.short }"
          :aria-pressed="activeSafetyShort === opt.short"
          @click="toggleSafetyLevel(opt)"
        >
          <div class="flex items-center gap-2 mb-1.5">
            <span class="h-3.5 w-3.5 shrink-0 rounded-full" :style="{ backgroundColor: opt.color }"></span>
            <span class="text-base font-bold leading-none" :style="{ color: opt.color }">{{ opt.short }}</span>
            <span class="text-xs text-gray-500 truncate">{{ opt.name }}</span>
          </div>
          <div class="text-[11px] tabular-nums" :class="activeSafetyShort === opt.short ? 'text-orange-600' : 'text-gray-400'">
            {{ opt.rangeText }}
          </div>
        </button>
      </div>

      <!-- 专业优先查询结果：简版展示 + 页码分页 -->
      <template v-if="queryMode === 'major' && !favOnly">
        <div v-if="majorSearchLoading" class="rounded-2xl border border-surface-border bg-white p-8 shadow-hf flex items-center justify-center gap-2 text-sm text-gray-500">
          <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 0ms" />
          <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 150ms" />
          <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 300ms" />
          <span class="ml-1">正在查询专业结果...</span>
        </div>
        <div v-else-if="majorResults.length === 0" class="text-center py-20">
          <div class="w-20 h-20 mx-auto mb-6 rounded-2xl bg-sem-blue-bg flex items-center justify-center">
            <svg class="w-10 h-10 text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-700 mb-2">暂无专业结果</h3>
          <p class="text-sm text-gray-500">请调整筛选条件或检查档案信息</p>
        </div>
        <div v-else class="space-y-3">
          <div
            v-for="item in majorResults"
            :key="`${item.groupId}-${item.id}`"
            class="rounded-xl border border-surface-border bg-white p-4 shadow-hf flex items-stretch gap-4"
          >
            <!-- 安全系数简版标识 -->
            <div class="w-20 shrink-0 flex flex-col items-center justify-center border-r border-surface-border pr-3">
              <span
                class="inline-flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold text-white"
                :style="{ backgroundColor: safetyColorMap[item.levelShort] || '#94a3b8' }"
              >{{ item.levelShort }}</span>
              <span class="mt-1.5 text-[11px] text-gray-500 tabular-nums">{{ majorSafetyPercent(item.safetyLevel) }}</span>
            </div>

            <!-- 专业/院校/专业组基础信息 -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-base font-bold text-gray-800">{{ item.majorName }}</span>
                <span v-if="item.majorCode" class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-100 text-gray-500">{{ item.majorCode }}</span>
                <span v-if="item.firstYear" class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-orange-50 text-orange-600">首年招生</span>
                <span v-if="item.historicalReference" class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 text-amber-700">历史参考</span>
              </div>
              <div class="mt-1.5 flex items-center gap-x-3 gap-y-1 flex-wrap text-xs text-gray-500">
                <span class="font-medium text-gray-700">{{ item.universityName }}</span>
                <span v-if="item.groupName">专业组：{{ item.groupName }}</span>
                <span v-if="item.groupCode">组代码：{{ item.groupCode }}</span>
                <span v-if="item.enrollmentCode">省招代码：{{ item.enrollmentCode }}</span>
                <span v-if="item.planType && item.planType !== '普通'">招生类型：{{ item.planType }}</span>
                <span v-if="item.batch">批次：{{ item.batch }}</span>
              </div>
              <div class="mt-2 flex items-center gap-x-4 gap-y-1 flex-wrap text-xs text-gray-500">
                <span>选科：{{ formatSubjects(item.requirementType, item.subjects) }}</span>
                <span>学制：{{ item.duration || '-' }}</span>
                <span>学费：{{ formatTuition(item.tuition) }}</span>
                <span>计划招生：{{ item.enrollmentCount ?? '-' }}</span>
                <span>录取人数：{{ item.admissionCount ?? '-' }}</span>
                <span v-if="item.recommendationRate != null">推免率：{{ item.recommendationRate }}%</span>
                <span v-if="item.educationLevel">{{ item.educationLevel }}</span>
              </div>
              <p v-if="item.description" class="mt-1.5 text-xs text-gray-400 leading-relaxed break-words">{{ item.description }}</p>
              <p v-if="(item.constraints || []).length" class="mt-1 text-xs text-red-500 leading-relaxed break-words">
                限制：{{ item.constraints.join('，') }}
              </p>
            </div>
          </div>

          <!-- 专业优先分页 -->
          <div v-if="majorTotal > majorPagination.size" class="mt-6 flex justify-center">
            <el-pagination
              background
              layout="total, prev, pager, next"
              :current-page="majorPagination.page"
              :page-size="majorPagination.size"
              :total="majorTotal"
              @current-change="goMajorPage"
            />
          </div>
        </div>
      </template>

      <template v-else>
      <!-- 专业组列表 -->
      <div v-if="loading" class="space-y-4">
        <div v-for="i in 3" :key="i" class="rounded-2xl border border-surface-border bg-white p-5 shadow-hf animate-pulse">
          <div class="flex items-stretch gap-4">
            <div class="w-28 shrink-0 flex flex-col items-center justify-center">
              <div class="w-12 h-12 rounded-2xl bg-gray-200" />
              <div class="w-8 h-3 mt-2 bg-gray-200 rounded" />
            </div>
            <div class="flex-1 space-y-3">
              <div class="flex items-center gap-3">
                <div class="w-32 h-5 bg-gray-200 rounded" />
                <div class="w-16 h-4 bg-gray-200 rounded" />
              </div>
              <div class="flex items-center gap-3">
                <div class="w-20 h-4 bg-gray-200 rounded" />
                <div class="w-24 h-4 bg-gray-200 rounded" />
                <div class="w-16 h-4 bg-gray-200 rounded" />
              </div>
              <div class="w-3/4 h-4 bg-gray-200 rounded" />
            </div>
            <div class="w-80 shrink-0 space-y-2">
              <div class="h-4 bg-gray-200 rounded w-full" />
              <div class="h-4 bg-gray-200 rounded w-full" />
              <div class="h-4 bg-gray-200 rounded w-3/4" />
            </div>
            <div class="w-20 shrink-0 flex items-center justify-center">
              <div class="w-12 h-12 rounded-xl bg-gray-200" />
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="groups.length === 0" class="text-center py-20">
        <div class="w-20 h-20 mx-auto mb-6 rounded-2xl bg-sem-blue-bg flex items-center justify-center">
          <svg class="w-10 h-10 text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h3 class="text-lg font-semibold text-gray-700 mb-2">{{ favOnly ? (invalidFavIds.length ? '收藏的专业组均已下架' : '暂无收藏的专业组') : '暂无专业组数据' }}</h3>
        <p class="text-sm text-gray-500">{{ favOnly ? (invalidFavIds.length ? '可点击上方「一键清理」移除失效收藏' : '点击专业组卡片右侧的星标即可收藏') : '请调整筛选条件或检查档案信息' }}</p>
      </div>

      <div v-else class="space-y-4">
        <TransitionGroup name="list" tag="div" class="space-y-4">
          <div v-for="group in groups" :key="group.id" class="relative">
            <GroupRow
              :group="group"
              :is-expanded="expandedGroupId === group.id"
              :is-masked="group.masked"
              :favorited="favIds.has(String(group.id))"
              @toggle-expand="toggleExpand(group.id)"
              @click-university="goUniversityDetail"
              @click-city="goCityDetail"
              @toggle-favorite="toggleFavorite(group)"
            />

            <Transition name="slide">
              <div
                v-if="expandedGroupId === group.id"
                class="ml-14 mt-3 space-y-2"
              >
                <div v-if="majorLoading" class="flex items-center justify-center py-8 gap-2">
                  <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 0ms" />
                  <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 150ms" />
                  <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 300ms" />
                </div>
                <MajorRow
                  v-for="major in majors"
                  :key="major.id"
                  :major="major"
                  :is-selected="selectionStore.isMajorSelected(group.id, major.majorCode)"
                  :is-masked="group.masked"
                  @toggle-select="toggleMajorSelection(group, major)"
                  @click-major="goMajorDetail($event, major.extraMajorNames)"
                />
              </div>
            </Transition>
          </div>
        </TransitionGroup>
      </div>

      <!-- 专业组分页（收藏视图一次返回全部，不展示分页） -->
      <div v-if="!favOnly && pagination.total > pagination.size" class="mt-8 flex justify-center">
        <el-pagination
          background
          layout="total, prev, pager, next"
          :current-page="pagination.page"
          :page-size="pagination.size"
          :total="pagination.total"
          @current-change="goGroupPage"
        />
      </div>
      </template>
    </main>

    <!-- 右侧悬浮操作（不随滚动） -->
    <div class="fixed right-3 top-1/2 -translate-y-1/2 z-40 flex flex-col gap-3">
      <!-- 修改档案 -->
      <button
        class="group w-12 h-auto py-3 rounded-xl shadow-hf border border-surface-border bg-white/95 backdrop-blur flex flex-col items-center gap-1.5 transition-all hover:shadow-hf-hover hover:border-sem-blue/40"
        @click="archiveBarRef?.openDialog()"
      >
        <svg class="w-5 h-5 text-gray-500 group-hover:text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
        <span class="vertical-text text-xs font-medium text-gray-600 group-hover:text-sem-blue">修改档案</span>
      </button>
      <!-- 志愿表 -->
      <button
        class="group relative w-12 h-auto py-3 rounded-xl shadow-brand flex flex-col items-center gap-1.5 transition-all bg-gradient-to-br from-brand-orange to-brand-orange-light text-white hover:shadow-lg"
        @click="goPlans"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
        <span class="vertical-text text-xs font-medium">志愿表</span>
        <span
          v-if="selectionStore.totalCount > 0"
          class="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold bg-white text-brand-orange shadow"
        >
          {{ selectionStore.totalCount }}
        </span>
      </button>
      <!-- 清除志愿表 -->
      <button
        class="group w-12 h-auto py-3 rounded-xl shadow-hf border border-red-200 bg-white/95 backdrop-blur flex flex-col items-center gap-1.5 transition-all hover:shadow-red-200 hover:border-red-400 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-hf disabled:hover:border-red-200"
        :disabled="selectionStore.totalCount === 0"
        :title="selectionStore.totalCount === 0 ? '暂无可清除的专业' : '清除全部已选专业'"
        @click="handleClearSelection"
      >
        <svg class="w-5 h-5 text-red-500 group-hover:text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
        <span class="vertical-text text-xs font-medium text-red-500 group-hover:text-red-600">清除</span>
      </button>
    </div>

    <!-- 回到顶部：滚动超过一屏后淡入，点击平滑回顶 -->
    <Transition name="backtop">
      <button
        v-if="showBackToTop"
        type="button"
        class="fixed bottom-6 right-3 z-50 group w-12 h-12 rounded-full shadow-hf border border-surface-border bg-white/95 backdrop-blur flex items-center justify-center transition-all hover:shadow-hf-hover hover:border-brand-orange/50"
        title="回到顶部"
        aria-label="回到顶部"
        @click="scrollToTop"
      >
        <svg class="w-5 h-5 text-gray-500 group-hover:text-brand-orange transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7" />
        </svg>
      </button>
    </Transition>

    <!-- 左侧小贴士：常驻切换按钮 + 点击展开的左侧面板 -->
    <button
      class="fixed left-2 top-1/2 -translate-y-1/2 z-50 group w-11 h-auto py-3 rounded-xl shadow-hf border border-surface-border bg-white/95 backdrop-blur flex flex-col items-center gap-1.5 transition-all hover:shadow-hf-hover hover:border-sem-blue/40"
      :title="tipsVisible ? '收起小贴士' : '查看小贴士'"
      @click="tipsVisible = !tipsVisible"
    >
      <svg class="w-5 h-5 text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <span class="vertical-text text-xs font-medium text-gray-600 group-hover:text-sem-blue">小贴士</span>
    </button>

    <!-- 小贴士面板（左中，点击按钮展开/收起） -->
    <div class="fixed left-14 top-0 bottom-0 z-40 flex items-center pointer-events-none">
      <Transition name="tips">
        <div
          v-if="tipsVisible"
          class="pointer-events-auto w-[240px] max-w-[78vw] rounded-2xl bg-white shadow-hf border border-surface-border px-4 py-4"
        >
          <div class="flex items-center gap-2 mb-2.5">
            <span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-sem-blue-bg text-sem-blue">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </span>
            <h4 class="text-sm font-semibold text-gray-800">小贴士</h4>
            <button
              class="ml-auto w-6 h-6 rounded-lg flex items-center justify-center text-gray-400 hover:text-sem-blue hover:bg-sem-blue-bg transition-colors"
              @click="tipsVisible = false"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <p class="text-sm leading-relaxed text-gray-600">
            选择志愿专业，创建志愿表导出 xlsx 与生成 AI 智能分析报告
          </p>
          <p class="mt-2 text-xs leading-relaxed text-gray-400">
            查询默认按当前档案的选科自动匹配，可在筛选面板中进一步限定必须学科
          </p>
        </div>
      </Transition>
    </div>

    <!-- 防掉档诊断补充档案弹窗：字段逐项 hover 说明，保存后重查专业组 -->
    <DiagnosisDialog
      v-model:visible="diagnosisVisible"
      :archive="archive"
      @saved="onDiagnosisSaved"
    />

    <!-- 招生大类多候选：让用户选一个真实专业再跳转详情 -->
    <el-dialog
      v-model="majorPickVisible"
      :title="`「${majorPickSource}」包含以下专业`"
      width="420px"
      align-center
    >
      <p class="text-xs text-gray-500 mb-3">该招生大类并非标准专业，请选择一个具体专业查看详情</p>
      <el-radio-group v-model="majorPickSelected" class="flex flex-col gap-2">
        <el-radio
          v-for="opt in majorPickCandidates"
          :key="opt"
          :value="opt"
          class="!h-auto !items-start !py-1.5"
        >
          {{ opt }}
        </el-radio>
      </el-radio-group>
      <template #footer>
        <el-button @click="majorPickVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmMajorPick">查看详情</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
/* 安全系数档位卡片：白底发丝边 + 彩色小球；选中态橙描边 + 浅橙底 */
.safety-card {
  display: block;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: #fff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03), 0 2px 8px rgba(15, 23, 42, 0.03);
  cursor: pointer;
  transition: transform 0.22s cubic-bezier(0.32, 0.72, 0, 1), border-color 0.22s ease, box-shadow 0.22s ease, background-color 0.22s ease;
}
.safety-card:hover {
  transform: translateY(-2px);
  border-color: rgba(249, 115, 22, 0.35);
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05), 0 8px 20px -6px rgba(249, 115, 22, 0.14);
}
.safety-card.is-active {
  border-color: rgba(249, 115, 22, 0.55);
  background: #fff7ed;
  box-shadow: 0 0 0 1px rgba(249, 115, 22, 0.35), 0 4px 14px rgba(249, 115, 22, 0.16);
}

.vertical-text {
  writing-mode: vertical-rl;
  text-orientation: upright;
  letter-spacing: 2px;
}

/* 回到顶部：仅动画 opacity + transform（合成层安全，不触发文字重采样发糊） */
.backtop-enter-active,
.backtop-leave-active {
  transition: opacity 0.28s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}
.backtop-enter-from,
.backtop-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

.slide-enter-active,
.slide-leave-active {
  transition: all 0.3s ease;
  overflow: hidden;
}
.slide-enter-from,
.slide-leave-to {
  opacity: 0;
  max-height: 0;
  transform: translateY(-10px);
}
.slide-enter-to,
.slide-leave-from {
  opacity: 1;
  max-height: 2000px;
  transform: translateY(0);
}

.list-enter-active,
.list-leave-active {
  transition: all 0.3s ease;
}
.list-enter-from {
  opacity: 0;
  transform: translateY(20px);
}
.list-leave-to {
  opacity: 0;
  transform: translateX(-20px);
}
.list-move {
  transition: transform 0.3s ease;
}

.tips-enter-active,
.tips-leave-active {
  transition: opacity 0.28s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}
.tips-enter-from,
.tips-leave-to {
  opacity: 0;
  transform: translateX(-20px);
}

/* ===== 防掉档诊断引导横幅 ===== */
.diagnosis-banner {
  padding: 14px 20px;
  border-radius: 16px;
  background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%);
  border: 1px solid #fed7aa;
  box-shadow: 0 2px 10px rgba(249, 115, 22, 0.06);
}

.diagnosis-banner-icon {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--brand-orange), #fb923c);
  color: #fff;
  box-shadow: 0 4px 10px rgba(249, 115, 22, 0.25);
}

.diagnosis-banner-icon svg {
  width: 22px;
  height: 22px;
}

.diagnosis-banner-progress {
  width: 170px;
}

.diagnosis-banner-track {
  height: 6px;
  border-radius: 999px;
  background: #ffedd5;
  overflow: hidden;
}

.diagnosis-banner-bar {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--brand-orange), #fb923c);
  transition: width 0.25s ease;
}

@media (max-width: 767px) {
  .diagnosis-banner-progress {
    width: 100%;
  }
}
</style>
