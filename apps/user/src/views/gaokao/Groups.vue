<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useUserStore } from '@/store/modules/user'
import { useSelectionStore } from '@/store/modules/selection'
import {
  getGroupPage,
  getMajorPage,
  getFavoriteGroups,
  type AdmissionGroupVO,
  type AdmissionMajorVO,
  type GaokaoArchiveVO,
} from '@/api/gaokao'
import { addFavorite, removeFavorite, getFavoriteStatus } from '@/api/favorite'
import { getMajorBriefByName } from '@/api/gaokao/brief'
import { loadArchiveSmart } from '@/utils/gaokaoArchive'
import { isLoggedIn } from '@haifeng/shared/utils/auth'
import { confirmLogin } from '@/utils/loginGuide'
import GroupRow from '@/components/gaokao/GroupRow.vue'
import MajorRow from '@/components/gaokao/MajorRow.vue'
import BriefInfoDrawer from '@/components/gaokao/BriefInfoDrawer.vue'
import ArchiveBar from '@/components/gaokao/ArchiveBar.vue'
import { getLevelDict, getMyPlans, type SafetyLevelDictVO } from '@/api/wish-plan'
import { useRechargeDialog } from '@/composables/useRechargeDialog'
import type { BriefDrawerData } from '@/types/gaokao/brief'

const router = useRouter()
const userStore = useUserStore()
const selectionStore = useSelectionStore()
const recharge = useRechargeDialog()

// 档案吸附条（本页共享组件）：顶部/悬浮「修改档案」按钮直接调用其弹窗，不再跳转 gaokao 页
const archiveBarRef = ref<InstanceType<typeof ArchiveBar> | null>(null)

// 档案数据
const archive = ref<GaokaoArchiveVO | null>(null)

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
    rank: a.rank,
    subjectType: a.subjectType,
    secondSubjectType: a.secondSubjectType,
    thirdSubjectType: a.thirdSubjectType,
    batchLineScore: a.batchLineScore,
  }
})

// 搜索条件
const searchForm = reactive({
  universityName: '',
  cityName: '',
  groupName: '',
  enrollmentCode: '',
  majorName: '',
})

// 专业名 -> 专业目录 ID：输入标准专业名后解析，非标准名（大类/试验班）提示改用标准名。
// 解析结果随查询一起上行，翻页复用（只在 handleSearch 重置时解析一次）。
const resolvedCatalogMajorIds = ref<(number | string)[] | null>(null)

async function resolveMajorName(): Promise<boolean> {
  const name = searchForm.majorName.trim()
  if (!name) {
    resolvedCatalogMajorIds.value = null
    return true
  }
  try {
    const res = await getMajorBriefByName(name)
    const id = res.data.data?.id
    if (id == null) throw new Error('no id')
    // 雪花 ID 是 string（json-bigint），保持原样传，避免 Number 丢精度
    resolvedCatalogMajorIds.value = [id]
    return true
  } catch {
    resolvedCatalogMajorIds.value = null
    ElMessage.warning('请输入标准专业名（大类/试验班名称请填写其包含的具体专业）')
    return false
  }
}

// 无限滚动分批加载：每批拉取的条数（后端 size 上限 300）
// 20 条 ≈ 首屏可视区域，翻页更快、单次请求算的安全系数也少一个数量级
const PAGE_SIZE = 20
// pagination 仅记录加载进度：page = 已加载批次数，total = 后端返回的匹配总数
const pagination = reactive({
  page: 1,
  size: PAGE_SIZE,
  total: 0,
})
// 触底加载状态
const loadingMore = ref(false)
const loadMoreTarget = ref<HTMLElement | null>(null)
let loadMoreObserver: IntersectionObserver | null = null
// 是否还有更多可加载
const hasMore = computed(() => groups.value.length < pagination.total)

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
 * 退出回到常规查询（loadGroups 重新按 searchForm 加载）。
 */
async function toggleFavOnly() {
  if (!favOnly.value && !(await requireLogin())) return
  favOnly.value = !favOnly.value
  if (!favOnly.value) invalidFavIds.value = []
  await loadGroups(true)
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

// 加载专业组。reset=true 表示新一轮查询（搜索/切档/换档案），清空后从第一页重载；
// reset=false 表示触底加载下一批，结果追加到现有列表。
async function loadGroups(reset = true) {
  if (!archive.value) return
  if (reset) {
    pagination.page = 1
    groups.value = []
    expandedGroupId.value = null
    majors.value = []
  }
  const firstBatch = pagination.page === 1
  if (firstBatch) loading.value = true
  else loadingMore.value = true

  // 取消上一笔列表请求，避免旧响应覆盖新结果
  groupPageAbort?.abort()
  const controller = new AbortController()
  groupPageAbort = controller
  const seq = ++groupPageSeq

  try {
    // 收藏视图：收藏优先级高，忽略 searchForm 筛选与档位，调独立接口一次取全部收藏组
    if (favOnly.value) {
      const res = await getFavoriteGroups({ ...guestArchiveParams.value })
      if (seq !== groupPageSeq) return
      const data = res.data.data
      groups.value = data?.groups || []
      // 后台已下架/删除的组：记录仍在收藏表但查不到，提示用户一键清理
      invalidFavIds.value = (data?.invalidIds || []).map(String)
      pagination.total = groups.value.length
      // 收藏视图的组天然都是已收藏，回填星标
      const next = new Set(favIds.value)
      for (const g of groups.value) next.add(String(g.id))
      favIds.value = next
      return
    }

    const active = safetyLevelOptions.find(o => o.short === activeSafetyShort.value)
    const res = await getGroupPage(
      {
        batch: archive.value.batch,
        universityName: searchForm.universityName || undefined,
        cityName: searchForm.cityName || undefined,
        groupName: searchForm.groupName || undefined,
        enrollmentCode: searchForm.enrollmentCode || undefined,
        catalogMajorIds: resolvedCatalogMajorIds.value ?? undefined,
        minSafetyLevel: active?.min,
        maxSafetyLevel: active?.max,
        page: pagination.page,
        size: pagination.size,
        ...guestArchiveParams.value,
      },
      controller.signal
    )
    // 期间已有更新的查询发出，本批结果作废
    if (seq !== groupPageSeq) return
    const data = res.data.data
    const newRecords = data.records || []
    // 追加而非替换：实现"一直往下滑"的连续浏览体验
    groups.value.push(...newRecords)
    // 后端只在第一页统计总数（total = -1 表示本批未统计），后续页沿用首页拿到的 total
    if (typeof data.total === 'number' && data.total >= 0) {
      pagination.total = data.total
    }
    // 本批没有新数据说明已经到底，避免 total 过期导致触底无限重试
    if (newRecords.length === 0) {
      pagination.total = groups.value.length
    }
    // 回填本批星标状态（登录用户才查，分批 100 个）
    refreshFavStatus(newRecords)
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
      loadingMore.value = false
    }
  }
}

// 触底加载下一批：由 IntersectionObserver 哨兵触发，加状态锁防止重复/并发加载
async function loadMoreGroups() {
  if (favOnly.value || loading.value || loadingMore.value || !hasMore.value) return
  pagination.page += 1
  await loadGroups(false)
}

// 搜索 / 切档位：重置列表并从第一批重新加载（120ms 去抖，避免连点重复请求）
let searchTimer: ReturnType<typeof setTimeout> | null = null
function handleSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(async () => {
    searchTimer = null
    // 先解析专业名；非标准名直接阻止查询，避免发出一次必然为空的请求
    if (!(await resolveMajorName())) {
      groups.value = []
      majors.value = []
      pagination.total = 0
      expandedGroupId.value = null
      return
    }
    loadGroups(true)
  }, 120)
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

  majorPageAbort?.abort()
  const controller = new AbortController()
  majorPageAbort = controller
  const seq = ++majorPageSeq
  try {
    const res = await getMajorPage(
      {
        groupId,
        page: 1,
        size: 100,
        ...guestArchiveParams.value,
      },
      controller.signal
    )
    // 快速切换组时，旧组的明细不能覆盖新组
    if (seq !== majorPageSeq || expandedGroupId.value !== groupId) return
    majors.value = res.data.data.records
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
        '该专业历史数据不足，无法评估录取概率，是否仍要加入志愿表？',
        '数据不足',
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
    drawerData.value = { type: 'major', name: majorPickSelected.value }
    drawerVisible.value = true
  }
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
  // 进入专业组查询页即清理指向已删除/禁用专业组的孤儿暂存项，使"志愿表"角标计数准确
  selectionStore.pruneInvalidSelections()

  // 触底自动加载：观察列表末尾哨兵，进入视口即拉下一批。
  // rootMargin 提前 200px 触发，滚动更顺滑；哨兵由 v-if 控制显隐，用 watch 重新绑定。
  loadMoreObserver = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) loadMoreGroups()
  }, { rootMargin: '200px' })

  // 回到顶部按钮显隐：passive 监听滚动，进入页面先同步一次位置
  window.addEventListener('scroll', handleScroll, { passive: true })
  handleScroll()
})

// 哨兵元素挂载/卸载时重新绑定观察，确保只有"还有更多"时才触发
watch(loadMoreTarget, (el, oldEl) => {
  if (!loadMoreObserver) return
  if (oldEl) loadMoreObserver.unobserve(oldEl)
  if (el) loadMoreObserver.observe(el)
})

onUnmounted(() => {
  loadMoreObserver?.disconnect()
  loadMoreObserver = null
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

    <main class="flex-1 container mx-auto px-6 py-8 max-w-7xl">
      <!-- 顶部操作栏 -->
      <div class="flex justify-between items-center mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">专业组查询</h1>
          <p class="text-sm text-gray-500 mt-1">根据你的高考档案，智能筛选可报考的专业组</p>
        </div>
        <div class="flex items-center gap-3">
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

      <!-- 搜索栏：收藏视图下隐藏筛选条件（条件值保留在 searchForm，退出即恢复） -->
      <div class="hf-filter-panel rounded-2xl p-6 mb-6">
        <div v-if="!favOnly" class="flex items-end gap-4 flex-wrap">
          <div class="flex-1 min-w-[140px] max-w-[220px]">
            <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">院校名称</label>
            <div class="relative">
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <el-input v-model="searchForm.universityName" placeholder="搜索院校名称" clearable class="pl-10" />
            </div>
          </div>
          <div class="flex-1 min-w-[140px] max-w-[220px]">
            <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">城市</label>
            <div class="relative">
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <el-input v-model="searchForm.cityName" placeholder="搜索城市" clearable class="pl-10" />
            </div>
          </div>
          <div class="flex-1 min-w-[140px] max-w-[220px]">
            <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">专业组名称</label>
            <div class="relative">
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h10" />
              </svg>
              <el-input v-model="searchForm.groupName" placeholder="搜索专业组名称" clearable class="pl-10" />
            </div>
          </div>
          <div class="flex-1 min-w-[140px] max-w-[220px]">
            <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">招生代码</label>
            <div class="relative">
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 20l4-16M17 20l-4-16M3 9h14M3 15h14" />
              </svg>
              <el-input v-model="searchForm.enrollmentCode" placeholder="搜索招生代码" clearable class="pl-10" />
            </div>
          </div>
          <div class="flex-1 min-w-[140px] max-w-[220px]">
            <label class="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">专业名称</label>
            <div class="relative">
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
              <el-input v-model="searchForm.majorName" placeholder="标准专业名，如人工智能" clearable class="pl-10" />
            </div>
          </div>
          <!-- 选科匹配由后端固定按档案选科过滤，不再提供关闭开关 -->
          <!-- 查询按钮：shrink-0 禁止被压缩 -->
          <button
            class="shrink-0 rounded-xl bg-brand-orange px-6 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(249,115,22,0.2)] transition-all hover:bg-brand-orange-dark hover:shadow-[0_6px_16px_rgba(249,115,22,0.26)]"
            @click="handleSearch"
          >
            查询
          </button>
        </div>
        <div class="mt-4 pt-4 border-t border-surface-border flex items-center gap-4 text-sm">
          <span class="inline-flex items-center text-gray-500">
            <svg class="w-4 h-4 mr-1.5 text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            批次：<span class="font-semibold text-gray-700">{{ archive?.batch || '-' }}</span>
          </span>
          <span class="text-gray-300">|</span>
          <span class="inline-flex items-center text-gray-500">
            <svg class="w-4 h-4 mr-1.5 text-sem-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            共 <span class="font-semibold text-gray-700 mx-1">{{ pagination.total }}</span> 个专业组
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
              @click-university="openUniversityDrawer"
              @click-city="openCityDrawer"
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
                  @click-major="openMajorDrawer($event, major.extraMajorNames)"
                />
              </div>
            </Transition>
          </div>
        </TransitionGroup>
      </div>

      <!-- 触底自动加载：哨兵进入视口即加载下一批，无需翻页 -->
      <div v-if="groups.length > 0" class="mt-8 flex flex-col items-center justify-center gap-2 py-2">
        <div v-if="loadingMore" class="flex items-center gap-2 text-sm text-gray-500">
          <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 0ms" />
          <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 150ms" />
          <div class="w-2 h-2 rounded-full bg-sem-blue animate-bounce" style="animation-delay: 300ms" />
          <span class="ml-1">正在加载更多专业组...</span>
        </div>
        <div v-else-if="hasMore" ref="loadMoreTarget" class="h-6" />
        <div v-else class="flex items-center gap-3 text-xs text-gray-400 py-2">
          <span class="w-16 h-px bg-gray-200" />
          <span>已加载全部 {{ groups.length }} 个专业组</span>
          <span class="w-16 h-px bg-gray-200" />
        </div>
      </div>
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
            取消「仅选科匹配」后，查询可能会查到与之不相符的专业
          </p>
        </div>
      </Transition>
    </div>

    <BriefInfoDrawer
      v-model:visible="drawerVisible"
      :data="drawerData"
    />

    <!-- 招生大类多候选：让用户选一个真实专业再打开简要信息抽屉 -->
    <el-dialog
      v-model="majorPickVisible"
      :title="`「${majorPickSource}」包含以下专业`"
      width="420px"
      align-center
    >
      <p class="text-xs text-gray-500 mb-3">该招生大类并非标准专业，请选择一个具体专业查看信息</p>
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
        <el-button type="primary" @click="confirmMajorPick">查看</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
/* 筛选/图例控制面板：冷蓝灰柔光渐变，作为"控制区"与下方纯白列表卡分层。
   品牌橙只留给志愿表 / 回到顶部等核心 CTA，避免整页白色卡片糊成一片。 */
.hf-filter-panel {
  border: 1px solid rgba(59, 130, 246, 0.12);
  background: linear-gradient(135deg, #f8fbff 0%, #f4f8fe 55%, #f8fafc 100%);
  box-shadow: 0 2px 10px rgba(59, 130, 246, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03);
}

/* 「仅选科匹配」开关：跟随品牌橙，与查询 / 志愿表 CTA 同色系 */
.hf-orange-switch {
  --el-switch-on-color: #f97316;
}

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
</style>
