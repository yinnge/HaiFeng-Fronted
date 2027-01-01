<script setup lang="ts">
// apps/user/src/components/teacher/TeacherStudentFormDialog.vue
// 教师新建/编辑学生弹窗：姓名 + 高考档案（教师代填场景省份/年份/科目/批次均不锁定）
import { reactive, ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getReformModel,
  getRank,
  getBatchLines,
  getGaokaoYears,
  DEFAULT_TOTAL_SCORE,
  type BatchLine,
  type ReformModelData,
  type GaokaoArchiveForm,
} from '@/api/gaokao'
import {
  createStudent,
  updateStudent,
  getStudentSelectionMap,
  type TeacherStudentVO,
} from '@/api/teacher'
import ProvincePicker from '@/components/gaokao/ProvincePicker.vue'
import { FIXED_PROVINCE } from '@/composables/useProvinceLock'
import { FIXED_GAOKAO_YEAR } from '@/composables/useGaokaoYearLock'

const props = defineProps<{
  visible: boolean
  /** null = 新建学生 */
  student: TeacherStudentVO | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', val: boolean): void
  (e: 'saved'): void
}>()

interface StudentForm extends GaokaoArchiveForm {
  name: string
}

const form = reactive<StudentForm>({
  name: '',
  gaokaoYear: FIXED_GAOKAO_YEAR,
  gaokaoProvince: FIXED_PROVINCE,
  score: 0,
  rank: 0,
  subjectType: '',
  secondSubjectType: undefined,
  thirdSubjectType: undefined,
  batch: '',
  batchDataYear: FIXED_GAOKAO_YEAR,
  batchLineScore: 0,
  policyBonus: 0,
})

const reformModel = ref<ReformModelData | null>(null)
const modelLoading = ref(false)
const batchList = ref<BatchLine[]>([])
const batchLoading = ref(false)
const saving = ref(false)
const secondSubjects = ref<string[]>([])
const firstSubjects = ref<string[]>([])
const yearOptions = ref<number[]>([])

function buildLocalYears() {
  const current = new Date().getFullYear()
  return Array.from({ length: 5 }, (_, i) => current - 4 + i)
}

async function loadYears() {
  try {
    const res = await getGaokaoYears()
    const years = (Array.isArray(res.data.data) ? res.data.data : [])
      .filter((y: number) => Number.isFinite(y))
      .sort((a: number, b: number) => a - b)
    const base = years.length ? years : buildLocalYears()
    yearOptions.value = Array.from(new Set([...base, FIXED_GAOKAO_YEAR])).sort((a, b) => a - b)
  } catch {
    yearOptions.value = Array.from(new Set([...buildLocalYears(), FIXED_GAOKAO_YEAR])).sort((a, b) => a - b)
  }
}
void loadYears()

const modelType = computed(() => {
  const m = reformModel.value?.reformModel
  return m === '3+3' || m === '3+1+2' || m === '传统文理' ? m : null
})
const maxScore = computed(() => reformModel.value?.totalScore || DEFAULT_TOTAL_SCORE)

const ALL_SUBJECT_FIELDS = [
  { name: '物理', field: 'scorePhysics' },
  { name: '化学', field: 'scoreChemistry' },
  { name: '生物', field: 'scoreBiology' },
  { name: '政治', field: 'scorePolitics' },
  { name: '历史', field: 'scoreHistory' },
  { name: '地理', field: 'scoreGeography' },
  { name: '技术', field: 'scoreTechnology' },
] as const

type SubjectField = (typeof ALL_SUBJECT_FIELDS)[number]['field']
const subjectFieldMap = new Map<string, SubjectField>(
  ALL_SUBJECT_FIELDS.map((s) => [s.name, s.field]),
)

function getSubjectTypeForAPI(subject: string): string {
  if (subject === '物理') return '物理类'
  if (subject === '历史') return '历史类'
  return subject
}

function clearSubjectScore(name: string) {
  const field = subjectFieldMap.get(name)
  if (field) (form as unknown as Record<string, unknown>)[field] = undefined
}

function resetSubjects() {
  form.subjectType = ''
  secondSubjects.value = []
  firstSubjects.value = []
  ALL_SUBJECT_FIELDS.forEach(({ field }) => {
    (form as unknown as Record<string, unknown>)[field] = undefined
  })
}

function restoreSubjects(data: StudentForm) {
  if (data.subjectType) form.subjectType = data.subjectType
  const byScore = ALL_SUBJECT_FIELDS.filter(
    (s) => (data as unknown as Record<string, unknown>)[s.field] != null,
  ).map((s) => s.name)
  const model = reformModel.value?.reformModel
  if (model === '3+1+2') {
    const seconds = [data.secondSubjectType, data.thirdSubjectType].filter((s): s is string => !!s)
    secondSubjects.value = seconds.length ? seconds : byScore.filter((s) => s !== form.subjectType)
  } else if (model === '3+3') {
    const subs = [form.subjectType, data.secondSubjectType, data.thirdSubjectType].filter((s): s is string => !!s)
    firstSubjects.value = subs.length ? subs : byScore
  } else if (form.subjectType === '物理' || form.subjectType === '历史') {
    secondSubjects.value = byScore.filter((s) => s !== form.subjectType)
  } else if (byScore.length > 0) {
    firstSubjects.value = byScore
  }
}

function selectSubject(name: string) {
  form.subjectType = name
}

function toggleSecondSubject(name: string) {
  const idx = secondSubjects.value.indexOf(name)
  if (idx >= 0) {
    secondSubjects.value = secondSubjects.value.filter((s) => s !== name)
  } else if (secondSubjects.value.length < 2) {
    secondSubjects.value = [...secondSubjects.value, name]
  } else {
    ElMessage.warning('再选科目最多选择 2 个')
  }
}

function toggleFirstSubject(name: string) {
  const idx = firstSubjects.value.indexOf(name)
  if (idx >= 0) {
    firstSubjects.value = firstSubjects.value.filter((s) => s !== name)
  } else if (firstSubjects.value.length < 3) {
    firstSubjects.value = [...firstSubjects.value, name]
  } else {
    ElMessage.warning('选考科目最多选择 3 个')
  }
}

let reformGeneration = 0
async function loadReform(restoreData?: StudentForm | null) {
  if (!form.gaokaoProvince || !form.gaokaoYear) return
  const generation = ++reformGeneration
  modelLoading.value = true
  try {
    const res = await getReformModel({ province: form.gaokaoProvince, year: form.gaokaoYear })
    if (generation !== reformGeneration) return
    reformModel.value = res.data.data
    if (restoreData) restoreSubjects(restoreData)
    else resetSubjects()
    if (!modelType.value) {
      ElMessage.warning(`${form.gaokaoProvince}暂未配置高考改革模式`)
    }
  } catch (e: any) {
    if (generation !== reformGeneration) return
    reformModel.value = null
    ElMessage.error(e?.message || '获取改革模式失败')
  } finally {
    if (generation === reformGeneration) modelLoading.value = false
  }
}

function clearBatchOnRegionChange() {
  batchList.value = []
  form.batch = ''
  form.batchLineScore = 0
}

function onProvinceChange(val: string) {
  form.gaokaoProvince = val
  clearBatchOnRegionChange()
  void loadReform()
}

function onYearChange(val: number) {
  form.gaokaoYear = val
  form.batchDataYear = val
  clearBatchOnRegionChange()
  void loadReform()
}

let rankTimer: ReturnType<typeof setTimeout> | null = null
watch(
  () => [form.gaokaoProvince, form.gaokaoYear, form.subjectType, form.score, form.policyBonus] as const,
  ([province, year, subjectType, score, policyBonus]) => {
    if (rankTimer) clearTimeout(rankTimer)
    if (!province || !year || !subjectType || !score) return
    rankTimer = setTimeout(async () => {
      try {
        const res = await getRank({
          province,
          year,
          subjectType: getSubjectTypeForAPI(subjectType),
          score,
          policyBonus: policyBonus || 0,
        })
        const data = res.data.data
        if (data?.lookupStatus === 'FOUND' && data.rank != null) {
          form.rank = data.rank
        }
      } catch {
        // 自动查位次失败允许手填
      }
    }, 500)
  },
)

watch(
  () => [form.gaokaoProvince, form.gaokaoYear, form.subjectType] as const,
  async ([province, year, subjectType]) => {
    if (!province || !year || !subjectType) {
      batchList.value = []
      return
    }
    batchLoading.value = true
    try {
      const res = await getBatchLines({
        province,
        year,
        subjectType: getSubjectTypeForAPI(subjectType),
      })
      batchList.value = res.data.data?.batches || []
      form.batchDataYear = res.data.data?.dataYear || year
    } catch {
      batchList.value = []
    } finally {
      batchLoading.value = false
    }
  },
)

watch(
  () => form.batch,
  (batch) => {
    const found = batchList.value.find((b) => b.batch === batch)
    if (found) form.batchLineScore = found.scoreLine
  },
)

watch(firstSubjects, (vals, oldVals) => {
  form.subjectType = vals[0] || ''
  oldVals?.forEach((name) => {
    if (!vals.includes(name)) clearSubjectScore(name)
  })
})

watch(secondSubjects, (vals, oldVals) => {
  oldVals?.forEach((name) => {
    if (!vals.includes(name)) clearSubjectScore(name)
  })
})

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    const s = props.student
    Object.assign(form, {
      name: s?.name || '',
      gaokaoYear: s?.gaokaoYear || FIXED_GAOKAO_YEAR,
      gaokaoProvince: s?.gaokaoProvince || FIXED_PROVINCE,
      score: s?.score || 0,
      rank: s?.rank || 0,
      subjectType: s?.subjectType || '',
      secondSubjectType: undefined,
      thirdSubjectType: undefined,
      batch: s?.batch || '',
      batchDataYear: s?.batchDataYear || s?.gaokaoYear || FIXED_GAOKAO_YEAR,
      batchLineScore: s?.batchLineScore || 0,
      policyBonus: s?.policyBonus || 0,
    })
    const snapshot: StudentForm = { ...form }
    void loadReform(s ? snapshot : null)
  },
  { immediate: true },
)

function buildSubjectTypes() {
  form.secondSubjectType = undefined
  form.thirdSubjectType = undefined
  const model = reformModel.value?.reformModel
  if (model === '3+1+2') {
    if (secondSubjects.value.length > 0) form.secondSubjectType = secondSubjects.value[0]
    if (secondSubjects.value.length > 1) form.thirdSubjectType = secondSubjects.value[1]
  } else if (model === '3+3') {
    if (firstSubjects.value.length > 1) form.secondSubjectType = firstSubjects.value[1]
    if (firstSubjects.value.length > 2) form.thirdSubjectType = firstSubjects.value[2]
  }
}

function validate(): boolean {
  if (!form.name.trim()) {
    ElMessage.warning('请填写学生姓名')
    return false
  }
  if (!form.score || form.score <= 0 || form.score > maxScore.value) {
    ElMessage.warning(`请填写正确的高考总分（满分 ${maxScore.value}）`)
    return false
  }
  if (!form.subjectType) {
    ElMessage.warning('请选择科目')
    return false
  }
  if (!form.rank || form.rank <= 0) {
    ElMessage.warning('请填写正确的位次')
    return false
  }
  if (!form.batch) {
    ElMessage.warning('请选择填报批次')
    return false
  }
  return true
}

const ARCHIVE_KEY_FIELDS = [
  'gaokaoProvince',
  'gaokaoYear',
  'subjectType',
  'secondSubjectType',
  'thirdSubjectType',
  'batch',
] as const

/** 关键档案字段是否变更（影响已保存的志愿表快照口径） */
function archiveKeyChanged(): boolean {
  const s = props.student
  if (!s) return false
  return ARCHIVE_KEY_FIELDS.some((key) => {
    const current = (form as unknown as Record<string, unknown>)[key]
    const origin = (s as unknown as Record<string, unknown>)[key]
    return current !== origin && !(current == null && origin == null)
  })
}

async function handleSave() {
  if (!validate()) return
  saving.value = true
  try {
    buildSubjectTypes()
    const payload: StudentForm = { ...form, name: form.name.trim() }
    if (props.student) {
      const keyChanged = archiveKeyChanged()
      await updateStudent(String(props.student.id), payload)
      let hasPlan = false
      if (keyChanged) {
        try {
          const res = await getStudentSelectionMap(String(props.student.id))
          hasPlan = (res.data.data?.length || 0) > 0
        } catch {
          hasPlan = false
        }
      }
      if (hasPlan) {
        ElMessage.warning('档案已变更，已保存的志愿表快照不会同步更新，建议重新填报')
      } else {
        ElMessage.success('学生档案已更新')
      }
    } else {
      await createStudent(payload)
      ElMessage.success('学生创建成功')
    }
    emit('update:visible', false)
    emit('saved')
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    :title="student ? '编辑学生档案' : '新建学生'"
    width="min(620px, calc(100vw - 24px))"
    top="5vh"
    append-to-body
    :close-on-click-modal="false"
    class="teacher-student-dialog"
    @close="emit('update:visible', false)"
  >
    <div class="space-y-4">
      <!-- 学生姓名 -->
      <div class="ts-field">
        <label class="ts-label">学生姓名 <span class="ts-required">*</span></label>
        <el-input v-model="form.name" maxlength="50" placeholder="请输入学生姓名" clearable />
      </div>

      <!-- 省份 / 年份（教师代填：按学生实际自由选择，不锁定） -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="ts-field">
          <label class="ts-label">高考省份 <span class="ts-required">*</span></label>
          <ProvincePicker
            :model-value="form.gaokaoProvince"
            variant="form"
            placeholder="请选择省份"
            @update:model-value="onProvinceChange"
          />
        </div>
        <div class="ts-field">
          <label class="ts-label">高考年份 <span class="ts-required">*</span></label>
          <el-select v-model="form.gaokaoYear" placeholder="请选择年份" class="!w-full" @change="onYearChange">
            <el-option v-for="y in yearOptions" :key="y" :label="`${y}年`" :value="y" />
          </el-select>
        </div>
      </div>

      <!-- 选科 -->
      <div class="ts-field">
        <label class="ts-label">
          高考科目 <span class="ts-required">*</span>
        </label>
        <div v-if="modelLoading" class="ts-placeholder">正在加载科目配置…</div>
        <div v-else-if="!modelType" class="ts-placeholder">该省份暂未配置高考改革模式</div>
        <div v-else class="space-y-2.5">
          <div v-if="modelType === '传统文理'" class="flex flex-wrap gap-2">
            <button
              v-for="s in ['文科', '理科']"
              :key="s"
              type="button"
              class="ts-subject-btn"
              :class="{ 'is-selected': form.subjectType === s }"
              @click="selectSubject(s)"
            >{{ s }}</button>
          </div>

          <div v-else-if="modelType === '3+1+2'" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p class="ts-sub-label">首选科目</p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="sub in reformModel!.subjects.first"
                  :key="sub"
                  type="button"
                  class="ts-subject-btn"
                  :class="{ 'is-selected': form.subjectType === sub }"
                  @click="selectSubject(sub)"
                >{{ sub }}</button>
              </div>
            </div>
            <div>
              <p class="ts-sub-label">再选科目（2 个）</p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="sub in reformModel!.subjects.second"
                  :key="sub"
                  type="button"
                  class="ts-subject-btn"
                  :class="{ 'is-selected': secondSubjects.includes(sub) }"
                  @click="toggleSecondSubject(sub)"
                >{{ sub }}</button>
              </div>
            </div>
          </div>

          <div v-else-if="modelType === '3+3'">
            <p class="ts-sub-label">选考科目（3 个）</p>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="sub in reformModel!.subjects.first"
                :key="sub"
                type="button"
                class="ts-subject-btn"
                :class="{ 'is-selected': firstSubjects.includes(sub) }"
                  @click="toggleFirstSubject(sub)"
              >{{ sub }}</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 分数 / 位次 -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="ts-field">
          <label class="ts-label">高考总分 <span class="ts-required">*</span></label>
          <el-input-number v-model="form.score" :min="0" :max="maxScore" :controls="false" class="!w-full" placeholder="请输入分数" />
        </div>
        <div class="ts-field">
          <label class="ts-label">对应位次 <span class="ts-required">*</span></label>
          <el-input-number v-model="form.rank" :min="0" :controls="false" class="!w-full" placeholder="填分后自动查询，可手填" />
        </div>
      </div>

      <!-- 填报批次：无省控线数据时允许手填批次与省控线 -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="ts-field">
          <label class="ts-label">
            填报批次 <span class="ts-required">*</span>
            <span v-if="form.batch && form.batchLineScore" class="ts-hint-inline">
              省控线 {{ form.batchLineScore }} 分（{{ form.batchDataYear }}年）
            </span>
          </label>
          <el-select
            v-model="form.batch"
            placeholder="选择或输入批次"
            filterable
            allow-create
            default-first-option
            class="!w-full"
          >
            <el-option v-for="b in batchList" :key="b.batch" :label="b.batch" :value="b.batch" />
          </el-select>
        </div>
        <div class="ts-field">
          <label class="ts-label">批次省控线（选填）</label>
          <el-input-number
            v-model="form.batchLineScore"
            :min="0"
            :max="maxScore"
            :controls="false"
            class="!w-full"
            placeholder="无省控线数据可手填"
          />
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <el-button @click="emit('update:visible', false)">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">
          {{ student ? '保存修改' : '创建学生' }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.ts-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ts-label {
  font-size: 13px;
  font-weight: 700;
  color: #374151;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.ts-required {
  color: #f97316;
}
.ts-hint-inline {
  font-size: 12px;
  font-weight: 400;
  color: #f97316;
  margin-left: 6px;
}
.ts-sub-label {
  font-size: 12px;
  font-weight: 600;
  color: #6b7280;
  margin: 0 0 6px;
}
.ts-placeholder {
  padding: 12px;
  border-radius: 10px;
  background: #f9fafb;
  color: #9ca3af;
  font-size: 13px;
  text-align: center;
}
.ts-subject-btn {
  min-width: 74px;
  padding: 7px 14px;
  border-radius: 10px;
  border: 1px solid #e5e7eb;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}
.ts-subject-btn:hover:not(:disabled) {
  border-color: #fb923c;
  color: #f97316;
  background: #fff7ed;
}
.ts-subject-btn.is-selected,
.ts-subject-btn.is-selected:hover:not(:disabled) {
  border-color: #f97316;
  background: #fff7ed;
  color: #f97316;
}
.ts-subject-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}
</style>
