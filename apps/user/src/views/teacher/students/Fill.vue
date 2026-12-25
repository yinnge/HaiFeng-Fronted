<script setup lang="ts">
// apps/user/src/views/teacher/students/Fill.vue
// 教师代填：按当前学生档案筛选专业组，点选专业明细即落库（后端快照为唯一事实源）
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getGroupPage,
  getMajorPage,
  getPlanTypeOptions,
  type AdmissionGroupVO,
  type AdmissionMajorVO,
  type AdmissionQueryFilters,
  type GuestArchiveParams,
} from '@/api/gaokao'
import {
  getStudentDetail,
  getStudentSelectionMap,
  addStudentMajors,
  refillStudent,
  type TeacherStudentVO,
} from '@/api/teacher'
import { getCityBriefByName, getUniversityBriefByName, getMajorBriefByName } from '@/api/gaokao/brief'
import GroupRow from '@/components/gaokao/GroupRow.vue'
import MajorRow from '@/components/gaokao/MajorRow.vue'
import AdmissionFilterPanel from '@/components/gaokao/AdmissionFilterPanel.vue'
import { createAdmissionFilterState, type AdmissionQueryMode } from '@/types/gaokao/admissionFilter'

const route = useRoute()
const router = useRouter()

const studentId = computed(() => String(route.params.studentId || ''))
const student = ref<TeacherStudentVO | null>(null)
const loadingStudent = ref(false)
const groups = ref<AdmissionGroupVO[]>([])
const majors = ref<AdmissionMajorVO[]>([])
const loading = ref(false)
const majorLoading = ref(false)
const expandedGroupId = ref<string | null>(null)
const planTypeOptions = ref<string[]>([])
const filterState = reactive(createAdmissionFilterState())
const queryMode: AdmissionQueryMode = 'group'
const pagination = reactive({ page: 1, size: 20, total: 0 })

/** 后端快照回填的选中态：groupId -> majorCodes[] */
const selectionMap = ref<Record<string, string[]>>({})
const selectedCount = computed(() =>
  Object.values(selectionMap.value).reduce((sum, codes) => sum + codes.length, 0),
)

/** 学生档案参数：studentId 让后端以该学生档案为唯一口径计算安全系数/选科过滤 */
const archiveParams = computed<GuestArchiveParams>(() => {
  const s = student.value
  if (!s) return { studentId: studentId.value }
  return {
    studentId: studentId.value,
    gaokaoProvince: s.gaokaoProvince,
    gaokaoYear: s.gaokaoYear,
    score: s.score,
    policyBonus: s.policyBonus || 0,
    rank: s.rank,
    subjectType: s.subjectType,
    secondSubjectType: s.secondSubjectType,
    thirdSubjectType: s.thirdSubjectType,
    batchLineScore: s.batchLineScore,
  }
})

function isMajorSelected(groupId: string | number, majorCode: string): boolean {
  return (selectionMap.value[String(groupId)] || []).includes(majorCode)
}

function buildParams(page: number, size: number): AdmissionQueryFilters & GuestArchiveParams {
  const f = filterState
  const params: AdmissionQueryFilters & GuestArchiveParams = {
    batch: student.value?.batch || '',
    sort: f.sort,
    page,
    size,
    ...archiveParams.value,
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
  const tuitionValid = !(f.minTuition != null && f.maxTuition != null && f.minTuition > f.maxTuition)
  if (tuitionValid) {
    if (f.minTuition != null) params.minTuition = f.minTuition
    if (f.maxTuition != null) params.maxTuition = f.maxTuition
  }
  return params
}

let groupAbort: AbortController | null = null
let groupSeq = 0
let majorAbort: AbortController | null = null
let majorSeq = 0

async function refreshSelectionMap() {
  try {
    const res = await getStudentSelectionMap(studentId.value)
    const map: Record<string, string[]> = {}
    for (const item of res.data.data || []) {
      map[String(item.groupId)] = item.majorCodes || []
    }
    selectionMap.value = map
  } catch (e: any) {
    ElMessage.error(e?.message || '加载已选专业失败')
  }
}

async function loadGroups(reset = true, targetPage?: number) {
  if (!student.value) return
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
  groupAbort?.abort()
  const controller = new AbortController()
  groupAbort = controller
  const seq = ++groupSeq
  try {
    const res = await getGroupPage(buildParams(pagination.page, pagination.size), controller.signal)
    if (seq !== groupSeq) return
    const data = res.data.data
    groups.value = data?.records || []
    if (typeof data?.total === 'number' && data.total >= 0) pagination.total = data.total
  } catch (e: any) {
    if (controller.signal.aborted || seq !== groupSeq) return
    ElMessage.error(e?.message || '加载专业组失败')
  } finally {
    if (seq === groupSeq) loading.value = false
  }
}

async function fetchAllGroupMajors(groupId: string, signal: AbortSignal): Promise<AdmissionMajorVO[]> {
  const size = 100
  const first = await getMajorPage(
    { groupId, page: 1, size, ...archiveParams.value },
    signal,
  )
  const firstData = first.data.data
  const records = [...(firstData?.records || [])]
  const total = typeof firstData?.total === 'number' ? firstData.total : records.length
  const pages = Math.min(Math.ceil(total / size), 50)
  for (let p = 2; p <= pages; p++) {
    const res = await getMajorPage(
      { groupId, page: p, size, ...archiveParams.value },
      signal,
    )
    records.push(...(res.data.data?.records || []))
  }
  return records
}

async function toggleExpand(groupId: string) {
  if (expandedGroupId.value === groupId) {
    expandedGroupId.value = null
    majors.value = []
    return
  }
  expandedGroupId.value = groupId
  majorLoading.value = true
  majors.value = []
  majorAbort?.abort()
  const controller = new AbortController()
  majorAbort = controller
  const seq = ++majorSeq
  try {
    const records = await fetchAllGroupMajors(groupId, controller.signal)
    if (seq !== majorSeq || expandedGroupId.value !== groupId) return
    majors.value = records
  } catch (e: any) {
    if (controller.signal.aborted || seq !== majorSeq) return
    ElMessage.error(e?.message || '加载专业明细失败')
  } finally {
    if (seq === majorSeq) majorLoading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
function handleSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchTimer = null
    void loadGroups(true)
  }, 120)
}

// ===== 点击院校/城市/专业名直接跳转详情（带 from=teacher-fill 供详情页返回代填页） =====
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
    void router.push({ path, query: { from: 'teacher-fill', studentId: studentId.value } })
  } catch (e: any) {
    ElMessage.error(e?.message || `获取「${name}」详情失败`)
  }
}

const majorPickVisible = ref(false)
const majorPickSource = ref('')
const majorPickCandidates = ref<string[]>([])
const majorPickSelected = ref('')

function confirmMajorPick() {
  majorPickVisible.value = false
  if (majorPickSelected.value) void navigateToBriefDetail('major', majorPickSelected.value)
}

function goUniversityDetail(name: string) {
  void navigateToBriefDetail('university', name)
}
function goCityDetail(name: string) {
  void navigateToBriefDetail('city', name)
}
/** 大类含多个二级专业时先弹窗选择，选完直跳详情 */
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

/** 勾选专业：直接落库到该学生的志愿表快照（后端为唯一事实源） */
async function toggleMajorSelection(group: AdmissionGroupVO, major: AdmissionMajorVO) {
  if (major.levelShort === '禁') {
    ElMessage.warning('该专业为禁级别，不允许添加')
    return
  }
  const gid = String(group.id)
  if (isMajorSelected(gid, major.majorCode)) {
    ElMessage.info('该专业已加入志愿表；如需移除请点击「重新填报」清空后重选')
    return
  }
  if (major.levelShort === '缺') {
    try {
      await ElMessageBox.confirm(
        major.firstYear
          ? '该专业为首年招生，暂无历史录取数据，是否仍要加入志愿表？'
          : '该专业历史数据不足，无法评估录取概率，是否仍要加入志愿表？',
        major.firstYear ? '首年招生' : '数据不足',
        { type: 'warning', confirmButtonText: '仍要加入', cancelButtonText: '取消' },
      )
    } catch {
      return
    }
  }
  try {
    await addStudentMajors(studentId.value, {
      groupId: group.id,
      majorCodes: [major.majorCode],
    })
    await refreshSelectionMap()
    ElMessage.success(`已加入「${student.value?.name || '学生'}」的志愿表`)
  } catch (e: any) {
    ElMessage.error(e?.message || '添加专业失败')
  }
}

/** 重新填报：清空该学生已选专业，保留档案 */
async function handleRefill() {
  if (selectedCount.value === 0) {
    ElMessage.info('该学生暂无已选专业')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定清空「${student.value?.name || '学生'}」已选的 ${selectedCount.value} 个专业吗？档案信息将保留。`,
      '重新填报',
      { confirmButtonText: '清空重填', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  try {
    await refillStudent(studentId.value)
    await refreshSelectionMap()
    ElMessage.success('已清空，可重新选择专业')
  } catch (e: any) {
    ElMessage.error(e?.message || '重新填报失败')
  }
}

/** 保存：选了专业则已实时落库；未选专业则提示仅保留档案+姓名 */
async function handleSave() {
  if (selectedCount.value === 0) {
    try {
      await ElMessageBox.confirm(
        `「${student.value?.name || '学生'}」尚未选择专业明细，是否仅保存学生姓名和高考档案？`,
        '保存确认',
        { confirmButtonText: '保存档案', cancelButtonText: '继续选专业', type: 'info' },
      )
    } catch {
      return
    }
    ElMessage.success('学生档案已保存，可继续筛选专业组')
    return
  }
  ElMessage.success(`已保存 ${selectedCount.value} 个专业到「${student.value?.name || '学生'}」的志愿表`)
}

function goPlan() {
  router.push(`/teacher/students/${studentId.value}/plan`)
}

function goBack() {
  router.push('/teacher/students')
}

async function init() {
  loadingStudent.value = true
  try {
    const [detailRes, planTypeRes] = await Promise.all([
      getStudentDetail(studentId.value),
      getPlanTypeOptions(),
    ])
    student.value = detailRes.data.data
    planTypeOptions.value = planTypeRes.data.data || []
    await Promise.all([refreshSelectionMap(), loadGroups(true)])
  } catch (e: any) {
    ElMessage.error(e?.message || '加载学生信息失败')
  } finally {
    loadingStudent.value = false
  }
}

onMounted(() => {
  void init()
})

onUnmounted(() => {
  groupAbort?.abort()
  majorAbort?.abort()
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<template>
  <div class="min-h-screen flex flex-col bg-gradient-to-b from-brand-gray-50 to-white">
    <!-- 内容区锁 1200px（含 px-6 两侧留白共 1248px），与 GroupRow 卡片 1200px 对齐 -->
    <main class="flex-1 mx-auto px-6 py-8 w-full max-w-[1248px]">
      <!-- 当前学生信息条 -->
      <div class="rounded-2xl border border-brand-orange/30 bg-white p-5 mb-5 shadow-card">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div v-loading="loadingStudent" class="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div>
              <span class="text-xs text-gray-400">当前填报学生</span>
              <div class="text-xl font-bold text-gray-800 mt-0.5">{{ student?.name || '加载中…' }}</div>
            </div>
            <div class="h-9 w-px bg-gray-200 hidden sm:block" />
            <div class="text-sm text-gray-600">
              <span class="text-gray-400">省份</span>
              <span class="ml-1 font-semibold">{{ student?.gaokaoProvince || '-' }}</span>
            </div>
            <div class="text-sm text-gray-600">
              <span class="text-gray-400">年份</span>
              <span class="ml-1 font-semibold">{{ student?.gaokaoYear || '-' }}</span>
            </div>
            <div class="text-sm text-gray-600">
              <span class="text-gray-400">分数</span>
              <span class="ml-1 font-semibold text-brand-orange">{{ student?.score ?? '-' }}</span>
            </div>
            <div class="text-sm text-gray-600">
              <span class="text-gray-400">位次</span>
              <span class="ml-1 font-semibold">{{ student?.rank ?? '-' }}</span>
            </div>
            <div class="text-sm text-gray-600">
              <span class="text-gray-400">选科</span>
              <span class="ml-1 font-semibold">
                {{ [student?.subjectType, student?.secondSubjectType, student?.thirdSubjectType].filter(Boolean).join('、') || '-' }}
              </span>
            </div>
            <div class="text-sm text-gray-600">
              <span class="text-gray-400">批次</span>
              <span class="ml-1 font-semibold">{{ student?.batch || '-' }}</span>
            </div>
            <span class="inline-flex items-center rounded-full bg-brand-orange/10 px-3 py-1 text-xs font-semibold text-brand-orange">
              已选 {{ selectedCount }} 个专业
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <el-button @click="goBack">返回学生列表</el-button>
            <el-button @click="handleRefill">重新填报</el-button>
            <el-button :disabled="selectedCount === 0" @click="goPlan">查看志愿表</el-button>
            <el-button type="primary" @click="handleSave">保存</el-button>
          </div>
        </div>
      </div>

      <div class="flex items-baseline justify-between gap-4 mb-5">
        <div>
          <h1 class="text-xl font-bold text-gray-800">按学生分数筛选专业组</h1>
          <p class="text-sm text-gray-500 mt-1">
            点选专业明细即自动保存到该学生志愿表，支持在原有基础上继续添加
          </p>
        </div>
        <span class="text-sm text-gray-400">共 {{ pagination.total }} 个专业组</span>
      </div>

      <!-- 复用完整筛选面板（隐藏院校优先/专业优先切换） -->
      <AdmissionFilterPanel
        :model="filterState"
        :mode="queryMode"
        :plan-type-options="planTypeOptions"
        :archive-params="archiveParams"
        :hide-mode-switch="true"
        @change="handleSearch"
      />

      <div v-loading="loading" class="space-y-4">
        <div v-for="group in groups" :key="group.id" class="relative">
          <GroupRow
            :group="group"
            :is-expanded="expandedGroupId === String(group.id)"
            :is-masked="group.masked"
            :hide-favorite="true"
            @toggle-expand="toggleExpand(String(group.id))"
            @click-university="goUniversityDetail"
            @click-city="goCityDetail"
          />

          <Transition name="slide">
            <div v-if="expandedGroupId === String(group.id)" class="ml-14 mt-3 space-y-2">
              <div v-if="majorLoading" class="flex items-center justify-center py-8 gap-2">
                <div v-for="i in 3" :key="i" class="w-2 h-2 rounded-full bg-brand-orange animate-bounce"
                     :style="{ animationDelay: `${(i - 1) * 150}ms` }" />
              </div>
              <MajorRow
                v-for="major in majors"
                :key="major.id"
                :major="major"
                :is-selected="isMajorSelected(group.id, major.majorCode)"
                :is-masked="group.masked"
                @toggle-select="toggleMajorSelection(group, major)"
                @click-major="goMajorDetail($event, major.extraMajorNames)"
              />
            </div>
          </Transition>
        </div>

        <div v-if="!loading && groups.length === 0" class="text-center py-16 text-sm text-gray-400">
          暂无匹配的专业组，请调整筛选条件
        </div>
      </div>

      <div v-if="pagination.total > pagination.size" class="mt-8 flex justify-center">
        <el-pagination
          background
          layout="total, prev, pager, next"
          :current-page="pagination.page"
          :page-size="pagination.size"
          :total="pagination.total"
          @current-change="(p: number) => loadGroups(false, p)"
        />
      </div>
    </main>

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
:deep(.el-pagination.is-background .el-pager li.is-active) {
  background-color: #f97316;
}
</style>
