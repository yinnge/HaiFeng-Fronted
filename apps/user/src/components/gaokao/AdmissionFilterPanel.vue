<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getSubjectEvaluationOptions,
  getSubjectFilterOptions,
  getUniversityFilterOptions,
  type GuestArchiveParams,
  type SubjectEvaluationOptionsVO,
  type SubjectFilterOptionsVO,
  type UniversityFilterOptionsVO,
} from '@/api/gaokao'
import { getMajorCategoryStats, getMajorOptions, type MajorOptionVO } from '@/api/major'
import type { MajorCategoryStatVO } from '@/types/major'
import {
  SORT_OPTIONS,
  TUITION_PRESETS,
  resetAdmissionFilters,
  type AdmissionFilterState,
  type AdmissionQueryMode,
  type AdmissionSearchTarget,
} from '@/types/gaokao/admissionFilter'

const props = defineProps<{
  model: AdmissionFilterState
  mode: AdmissionQueryMode
  planTypeOptions: string[]
  archiveParams: GuestArchiveParams
}>()

const emit = defineEmits<{
  (e: 'update:mode', mode: AdmissionQueryMode): void
  (e: 'change'): void
}>()

type PanelKey = 'mode' | 'university' | 'major' | 'searchTarget' | 'enroll' | 'sort'
const activePanel = ref<PanelKey | null>(null)
/** 弹层内勾选时只记脏，待整个下拉框关闭后再统一刷新列表 */
const dirtyPanels = new Set<PanelKey>()
function markPanelDirty(key: PanelKey) {
  dirtyPanels.add(key)
}

function handlePanelVisible(key: PanelKey, visible: boolean) {
  if (visible) {
    activePanel.value = key
    return
  }
  if (dirtyPanels.delete(key)) emitChangeImmediate()
  if (activePanel.value === key) activePanel.value = null
}
function closePanel() {
  const key = activePanel.value
  activePanel.value = null
  if (key && dirtyPanels.delete(key)) emitChangeImmediate()
}

// ==================== 动态选项 ====================
const emptyUniversityOptions = (): UniversityFilterOptionsVO => ({
  locations: [],
  tags: [],
  famousUnion: [],
  nature: [],
  educationLevel: [],
  category: [],
  department: [],
})
const universityOptions = ref<UniversityFilterOptionsVO>(emptyUniversityOptions())
const universityOptionsLoading = ref(false)
const evaluationOptions = ref<SubjectEvaluationOptionsVO | null>(null)
const subjectOptions = ref<SubjectFilterOptionsVO | null>(null)
const subjectOptionsLoading = ref(false)

async function loadUniversityOptions() {
  universityOptionsLoading.value = true
  try {
    const res = await getUniversityFilterOptions()
    const data = res.data.data
    universityOptions.value = data
      ? {
          locations: data.locations || [],
          tags: data.tags || [],
          famousUnion: data.famousUnion || [],
          nature: data.nature || [],
          educationLevel: data.educationLevel || [],
          category: data.category || [],
          department: data.department || [],
        }
      : emptyUniversityOptions()
  } catch {
    universityOptions.value = emptyUniversityOptions()
  } finally {
    universityOptionsLoading.value = false
  }
}

async function loadSubjectOptions() {
  subjectOptionsLoading.value = true
  try {
    const res = await getSubjectFilterOptions(props.archiveParams)
    subjectOptions.value = res.data.data || null
  } catch {
    subjectOptions.value = null
  } finally {
    subjectOptionsLoading.value = false
  }
  // 档案变化后剔除已不存在的必选科目勾选
  const available = subjectOptions.value?.requiredSubjects || []
  const before = props.model.requiredSubjects.length
  props.model.requiredSubjects = props.model.requiredSubjects.filter((s) => available.includes(s))
  if (props.model.requiredSubjects.length !== before) emitChangeImmediate()
}

async function loadEvaluationOptions() {
  try {
    const res = await getSubjectEvaluationOptions()
    evaluationOptions.value = res.data.data || null
  } catch {
    evaluationOptions.value = null
  }
}

// ==================== 查询触发 ====================
let debounceTimer: ReturnType<typeof setTimeout> | null = null
function emitChangeImmediate() {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  emit('change')
}
function emitChangeDebounced() {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    emit('change')
  }, 280)
}

// ==================== 模式 ====================
function selectMode(mode: AdmissionQueryMode) {
  closePanel()
  if (props.mode === mode) return
  emit('update:mode', mode)
}
const modeLabel = computed(() => (props.mode === 'group' ? '院校优先' : '专业优先'))

// ==================== 所在地区（省份别名合并） ====================
interface RawLocation {
  provinceName: string
  cities: string[]
}
interface MergedProvince {
  key: string
  displayName: string
  rawNames: string[]
  rawLocations: RawLocation[]
  cities: string[]
}

/** 去掉省份行政后缀，用于合并 “北京/北京市”“四川/四川省” 等数据库别名。 */
function normalizeProvinceName(name: string): string {
  return name
    .trim()
    .replace(/壮族自治区$|回族自治区$|维吾尔自治区$|特别行政区$|自治区$|省$|市$/g, '')
}

const mergedProvinces = computed<MergedProvince[]>(() => {
  const map = new Map<string, MergedProvince>()
  for (const loc of universityOptions.value.locations) {
    const key = normalizeProvinceName(loc.provinceName)
    if (!key) continue
    let merged = map.get(key)
    if (!merged) {
      merged = { key, displayName: key, rawNames: [], rawLocations: [], cities: [] }
      map.set(key, merged)
    }
    if (!merged.rawNames.includes(loc.provinceName)) merged.rawNames.push(loc.provinceName)
    merged.rawLocations.push({ provinceName: loc.provinceName, cities: loc.cities || [] })
    for (const city of loc.cities || []) {
      if (!merged.cities.includes(city)) merged.cities.push(city)
    }
  }
  return [...map.values()]
})

function findMergedProvince(key: string) {
  return mergedProvinces.value.find((p) => p.key === key)
}

function removeRawLocations(rawNames: string[]) {
  for (let i = props.model.locations.length - 1; i >= 0; i -= 1) {
    if (rawNames.includes(props.model.locations[i].provinceName)) {
      props.model.locations.splice(i, 1)
    }
  }
}

interface MergedSelection {
  selected: boolean
  whole: boolean
  cities: string[]
}
function getMergedSelection(merged: MergedProvince): MergedSelection {
  const entries = props.model.locations.filter((l) => merged.rawNames.includes(l.provinceName))
  if (!entries.length) return { selected: false, whole: false, cities: [] }
  const whole = entries.some((l) => !l.cities || l.cities.length === 0)
  if (whole) return { selected: true, whole: true, cities: [...merged.cities] }
  const cities = new Set<string>()
  entries.forEach((l) => (l.cities || []).forEach((c) => cities.add(c)))
  return { selected: true, whole: false, cities: [...cities] }
}

function applyMergedSelection(merged: MergedProvince, cities: Set<string> | 'all' | null) {
  removeRawLocations(merged.rawNames)
  if (cities === 'all') {
    for (const rawName of merged.rawNames) {
      props.model.locations.push({ provinceName: rawName, cities: [] })
    }
  } else if (cities && cities.size > 0) {
    // 同组原始省名统一写入所选城市；某原始省若无该城市不会命中，不影响其它别名命中。
    for (const rawName of merged.rawNames) {
      props.model.locations.push({ provinceName: rawName, cities: [...cities] })
    }
  }
  markPanelDirty('university')
}

const activeProvinceKey = ref('')
const citySearch = ref('')

const activeMergedProvince = computed(() => findMergedProvince(activeProvinceKey.value))
const currentCities = computed(() => activeMergedProvince.value?.cities || [])

watch(
  mergedProvinces,
  (list) => {
    if (!list.length) {
      activeProvinceKey.value = ''
      return
    }
    if (!list.some((p) => p.key === activeProvinceKey.value)) {
      activeProvinceKey.value = list[0].key
    }
  },
  { immediate: true }
)

function isProvinceAll(key: string): boolean {
  const merged = findMergedProvince(key)
  if (!merged) return false
  const sel = getMergedSelection(merged)
  return sel.selected && sel.whole
}
function isCityChecked(key: string, city: string): boolean {
  const merged = findMergedProvince(key)
  if (!merged) return false
  const sel = getMergedSelection(merged)
  if (!sel.selected) return false
  return sel.whole || sel.cities.includes(city)
}
function provinceSelectedCount(key: string): number {
  const merged = findMergedProvince(key)
  if (!merged) return 0
  const sel = getMergedSelection(merged)
  if (!sel.selected) return 0
  return sel.whole ? merged.cities.length || 1 : sel.cities.length
}
function clearLocations() {
  if (!props.model.locations.length) return
  props.model.locations.splice(0, props.model.locations.length)
  markPanelDirty('university')
}
function toggleProvinceAll(key: string) {
  const merged = findMergedProvince(key)
  if (!merged) return
  const sel = getMergedSelection(merged)
  applyMergedSelection(merged, sel.selected && sel.whole ? null : 'all')
}
function toggleCity(key: string, city: string) {
  const merged = findMergedProvince(key)
  if (!merged) return
  const sel = getMergedSelection(merged)
  const next = new Set(sel.selected ? (sel.whole ? merged.cities : sel.cities) : [])
  if (next.has(city)) next.delete(city)
  else next.add(city)
  if (next.size === 0) applyMergedSelection(merged, null)
  else if (next.size >= merged.cities.length) applyMergedSelection(merged, 'all')
  else applyMergedSelection(merged, next)
}

interface CityMatch {
  provinceKey: string
  provinceName: string
  city: string
}
const cityMatches = computed<CityMatch[]>(() => {
  const q = citySearch.value.trim()
  if (!q) return []
  const scored: { match: CityMatch; score: number }[] = []
  for (const merged of mergedProvinces.value) {
    for (const city of merged.cities) {
      let score = -1
      if (city === q) score = 0
      else if (city.startsWith(q)) score = 1
      else if (city.includes(q)) score = 2
      if (score >= 0) {
        scored.push({
          match: { provinceKey: merged.key, provinceName: merged.displayName, city },
          score,
        })
      }
    }
  }
  return scored
    .sort((a, b) => a.score - b.score || a.match.city.localeCompare(b.match.city, 'zh'))
    .slice(0, 12)
    .map((s) => s.match)
})
function pickCityMatch(match: CityMatch) {
  activeProvinceKey.value = match.provinceKey
  if (!isCityChecked(match.provinceKey, match.city)) {
    toggleCity(match.provinceKey, match.city)
  }
  citySearch.value = ''
}

// ==================== 院校类型多选 ====================
const universitySubTab = ref<'location' | 'university'>('location')

function toggleOption(list: string[], value: string, max?: number, maxTip?: string): boolean {
  const idx = list.indexOf(value)
  if (idx >= 0) {
    list.splice(idx, 1)
    return true
  }
  if (max != null && list.length >= max) {
    if (maxTip) ElMessage.warning(maxTip)
    return false
  }
  list.push(value)
  return true
}
function toggleModelOption(
  field:
    | 'tags'
    | 'famousUnion'
    | 'category'
    | 'nature'
    | 'educationLevel'
    | 'department'
    | 'evaluationGrades'
    | 'planTypes'
    | 'requiredSubjects',
  value: string
) {
  const list = props.model[field]
  const limit = field === 'evaluationGrades' ? 9 : field === 'requiredSubjects' ? 3 : undefined
  const tip =
    field === 'evaluationGrades'
      ? '学科评估最多选择 9 个等级'
      : field === 'requiredSubjects'
        ? '必须学科最多选择 3 门'
        : undefined
  if (toggleOption(list, value, limit, tip)) {
    const panel: PanelKey =
      field === 'evaluationGrades' ? 'major'
        : field === 'planTypes' || field === 'requiredSubjects' ? 'enroll'
          : 'university'
    markPanelDirty(panel)
  }
}

// ==================== 专业面板 ====================
type CatalogMajorType = '本科' | '职业本科'
const majorType = ref<CatalogMajorType>('本科')
const categoriesByType = reactive<Record<string, MajorCategoryStatVO[]>>({})
const categoriesLoading = ref(false)
const activeCategory = ref('')
const majorKeyword = ref('')
const majorOptions = ref<MajorOptionVO[]>([])
const majorOptionsLoading = ref(false)
let majorOptionsSeq = 0

async function ensureMajorCategories(type: CatalogMajorType) {
  if (categoriesByType[type]) return
  categoriesLoading.value = true
  try {
    const res = await getMajorCategoryStats(type)
    categoriesByType[type] = res.data.data || []
  } catch {
    categoriesByType[type] = []
  } finally {
    categoriesLoading.value = false
  }
}

async function fetchMajorOptions() {
  const keyword = majorKeyword.value.trim()
  if (!activeCategory.value && !keyword) {
    majorOptions.value = []
    return
  }
  const seq = ++majorOptionsSeq
  majorOptionsLoading.value = true
  try {
    const res = await getMajorOptions({
      majorType: majorType.value,
      // 输入关键词时在整类目录中检索；否则按当前类别列出
      majorCategory: keyword ? undefined : activeCategory.value || undefined,
      keyword: keyword || undefined,
    })
    if (seq !== majorOptionsSeq) return
    majorOptions.value = res.data.data || []
  } catch {
    if (seq !== majorOptionsSeq) return
    majorOptions.value = []
  } finally {
    if (seq === majorOptionsSeq) majorOptionsLoading.value = false
  }
}

async function switchMajorType(type: CatalogMajorType) {
  if (majorType.value === type && (categoriesByType[type] || activeCategory.value)) return
  majorType.value = type
  majorKeyword.value = ''
  await ensureMajorCategories(type)
  const list = categoriesByType[type] || []
  activeCategory.value = list[0]?.majorCategory || ''
  await fetchMajorOptions()
}

async function selectMajorCategory(category: string) {
  activeCategory.value = category
  await fetchMajorOptions()
}

let keywordTimer: ReturnType<typeof setTimeout> | null = null
function onMajorKeywordInput() {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(() => {
    keywordTimer = null
    fetchMajorOptions()
  }, 260)
}

function isMajorSelected(id: string): boolean {
  return props.model.catalogMajorIds.includes(id)
}
function toggleMajorOption(opt: { id: string | number; majorName: string }) {
  const id = String(opt.id)
  const idx = props.model.catalogMajorIds.indexOf(id)
  if (idx >= 0) {
    props.model.catalogMajorIds.splice(idx, 1)
    delete props.model.catalogMajorNames[id]
  } else {
    if (props.model.catalogMajorIds.length >= 100) {
      ElMessage.warning('专业最多选择 100 个')
      return
    }
    props.model.catalogMajorIds.push(id)
    props.model.catalogMajorNames[id] = opt.majorName
  }
  markPanelDirty('major')
}

const currentCategories = computed(() => categoriesByType[majorType.value] || [])

// ==================== 招生分类 / 学费 ====================
const tuitionError = computed(() => {
  if (props.model.minTuition == null || props.model.maxTuition == null) return ''
  return props.model.minTuition > props.model.maxTuition ? '最低学费不能高于最高学费' : ''
})

function isTuitionPresetActive(key: string) {
  return props.model.tuitionKey === key
}
function selectTuitionPreset(key: string) {
  if (props.model.tuitionKey === key) {
    props.model.tuitionKey = null
    props.model.minTuition = null
    props.model.maxTuition = null
  } else {
    const preset = TUITION_PRESETS.find((p) => p.key === key)
    if (!preset) return
    props.model.tuitionKey = preset.key
    props.model.minTuition = preset.min
    props.model.maxTuition = preset.max
  }
  markPanelDirty('enroll')
}
function selectCustomTuition() {
  if (props.model.tuitionKey === 'custom') return
  props.model.tuitionKey = 'custom'
  props.model.minTuition = null
  props.model.maxTuition = null
  markPanelDirty('enroll')
}
function onTuitionInput(which: 'minTuition' | 'maxTuition', event: Event) {
  const raw = (event.target as HTMLInputElement).value
  if (raw === '') {
    props.model[which] = null
  } else {
    const num = Math.floor(Number(raw))
    props.model[which] = Number.isFinite(num) && num >= 0 ? num : null
  }
  markPanelDirty('enroll')
}

// ==================== 模糊搜索（院校名称 / 专业名称，默认院校） ====================
const searchPlaceholder = computed(() =>
  props.model.searchTarget === 'major' ? '搜索专业名称' : '搜索院校名称'
)
function onSearchTargetChange(target: AdmissionSearchTarget) {
  if (props.model.searchTarget === target) return
  props.model.searchTarget = target
  emitChangeImmediate()
}
function onSearchButtonClick() {
  emitChangeImmediate()
}
function clearSearchKeyword() {
  props.model.searchKeyword = ''
  emitChangeImmediate()
}

// ==================== 摘要与已选条件 chips ====================
const universityFilterCount = computed(() => {
  const m = props.model
  const provinceKeys = new Set<string>()
  for (const loc of m.locations) {
    const key = normalizeProvinceName(loc.provinceName)
    if (key) provinceKeys.add(key)
  }
  return (
    provinceKeys.size +
    m.tags.length +
    m.famousUnion.length +
    m.category.length +
    m.nature.length +
    m.educationLevel.length +
    m.department.length
  )
})
const majorFilterCount = computed(
  () => props.model.catalogMajorIds.length + props.model.evaluationGrades.length
)
const enrollFilterCount = computed(() => {
  const m = props.model
  return m.planTypes.length + (m.tuitionKey ? 1 : 0) + m.requiredSubjects.length
})
function countSummary(count: number): string {
  return count > 0 ? `已选 ${count} 项` : '不限'
}
const currentSortLabel = computed(
  () => SORT_OPTIONS.find((o) => o.value === props.model.sort)?.label || '概率从低到高'
)

type ChipGroupKey = 'university' | 'major' | 'enroll'
interface SelectedChip {
  group: ChipGroupKey
  key: string
  label: string
  remove: () => void
}

function removeSingle(list: string[], value: string) {
  const idx = list.indexOf(value)
  if (idx >= 0) list.splice(idx, 1)
  emitChangeImmediate()
}

const selectedChips = computed<SelectedChip[]>(() => {
  const m = props.model
  const chips: SelectedChip[] = []
  const push = (group: ChipGroupKey, key: string, label: string, remove: () => void) =>
    chips.push({ group, key, label, remove })

  // 模糊搜索关键词
  const keyword = m.searchKeyword.trim()
  if (keyword) {
    const isMajor = m.searchTarget === 'major'
    push(isMajor ? 'major' : 'university', 'search-keyword',
      `${isMajor ? '专业名称' : '院校名称'}：${keyword}`, clearSearchKeyword)
  }
  // 所在地区：按合并后的省份汇总展示
  for (const merged of mergedProvinces.value) {
    const sel = getMergedSelection(merged)
    if (!sel.selected) continue
    const suffix = sel.whole ? '（全省）' : `·${sel.cities.join('、')}`
    push('university', `loc-${merged.key}`, `所在地区：${merged.displayName}${suffix}`, () => {
      removeRawLocations(merged.rawNames)
      emitChangeImmediate()
    })
  }
  for (const tag of m.tags) {
    push('university', `tag-${tag}`, `院校属性：${tag}`, () => removeSingle(m.tags, tag))
  }
  for (const union of m.famousUnion) {
    push('university', `union-${union}`, `知名联盟：${union}`, () => removeSingle(m.famousUnion, union))
  }
  for (const value of m.category) {
    push('university', `category-${value}`, `院校类型：${value}`, () => removeSingle(m.category, value))
  }
  for (const value of m.nature) {
    push('university', `nature-${value}`, `办学性质：${value}`, () => removeSingle(m.nature, value))
  }
  for (const value of m.educationLevel) {
    push('university', `edu-${value}`, `院校层次：${value}`, () => removeSingle(m.educationLevel, value))
  }
  for (const value of m.department) {
    push('university', `dept-${value}`, `院校隶属：${value}`, () => removeSingle(m.department, value))
  }
  for (const id of m.catalogMajorIds) {
    push('major', `major-${id}`, `专业：${m.catalogMajorNames[id] || id}`, () => {
      const idx = m.catalogMajorIds.indexOf(id)
      if (idx >= 0) m.catalogMajorIds.splice(idx, 1)
      delete m.catalogMajorNames[id]
      emitChangeImmediate()
    })
  }
  for (const grade of m.evaluationGrades) {
    push('major', `eval-${grade}`, `学科评估：${grade}`, () => removeSingle(m.evaluationGrades, grade))
  }
  for (const type of m.planTypes) {
    push('enroll', `plan-${type}`, `招生类别：${type}`, () => removeSingle(m.planTypes, type))
  }
  if (m.tuitionKey === 'custom') {
    const minText = m.minTuition == null ? '不限' : String(m.minTuition)
    const maxText = m.maxTuition == null ? '不限' : String(m.maxTuition)
    push('enroll', 'tuition-custom', `学费：${minText}~${maxText}`, () => {
      m.tuitionKey = null
      m.minTuition = null
      m.maxTuition = null
      emitChangeImmediate()
    })
  } else if (m.tuitionKey) {
    const preset = TUITION_PRESETS.find((p) => p.key === m.tuitionKey)
    if (preset) {
      push('enroll', `tuition-${preset.key}`, `学费：${preset.label}`, () => {
        m.tuitionKey = null
        m.minTuition = null
        m.maxTuition = null
        emitChangeImmediate()
      })
    }
  }
  for (const subject of m.requiredSubjects) {
    push('enroll', `required-${subject}`, `必须学科：${subject}`, () => removeSingle(m.requiredSubjects, subject))
  }
  return chips
})

const selectedChipGroups = computed(() =>
  ([
    { key: 'university' as const, title: '院校', chips: selectedChips.value.filter((c) => c.group === 'university') },
    { key: 'major' as const, title: '专业', chips: selectedChips.value.filter((c) => c.group === 'major') },
    { key: 'enroll' as const, title: '招生分类', chips: selectedChips.value.filter((c) => c.group === 'enroll') },
  ]).filter((g) => g.chips.length > 0)
)

/** 招生类别中「普通」表示默认普遍招生，不作为筛选项展示 */
const visiblePlanTypeOptions = computed(() => props.planTypeOptions.filter((item) => item !== '普通'))

function clearAllConditions() {
  resetAdmissionFilters(props.model)
  citySearch.value = ''
  emitChangeImmediate()
}

const subjectChipList = computed(() => subjectOptions.value?.requiredSubjects || [])

// ==================== 生命周期 ====================
watch(
  () => JSON.stringify(props.archiveParams),
  () => {
    loadSubjectOptions()
  }
)

onMounted(() => {
  loadUniversityOptions()
  loadEvaluationOptions()
  loadSubjectOptions()
  switchMajorType('本科')
})

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
  if (keywordTimer) clearTimeout(keywordTimer)
})
</script>

<template>
  <section class="admission-filter-bar rounded-2xl mb-4">
    <!-- 顶部紧凑筛选栏：模式 / 院校 / 专业 / 搜索 / 招生分类 / 排序 -->
    <div class="flex items-center gap-2 flex-wrap px-3 py-3">
      <!-- 模式 -->
      <el-popover
        :visible="activePanel === 'mode'"
        trigger="click"
        placement="bottom-start"
        :width="170"
        :show-arrow="false"
        :offset="8"
        popper-class="admission-filter-popper"
        @update:visible="(v: boolean) => handlePanelVisible('mode', v)"
      >
        <template #reference>
          <button
            type="button"
            class="filter-trigger has-value"
            :class="{ 'is-open': activePanel === 'mode' }"
            :aria-expanded="activePanel === 'mode'"
          >
            <span class="trigger-label">模式</span>
            <span class="trigger-value">{{ modeLabel }}</span>
            <svg class="trigger-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </template>
        <div class="panel-menu">
          <button
            type="button"
            class="panel-menu-item"
            :class="{ 'is-active': mode === 'group' }"
            @click="selectMode('group')"
          >
            <span>院校优先</span>
            <svg v-if="mode === 'group'" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </button>
          <button
            type="button"
            class="panel-menu-item"
            :class="{ 'is-active': mode === 'major' }"
            @click="selectMode('major')"
          >
            <span>专业优先</span>
            <svg v-if="mode === 'major'" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </button>
        </div>
      </el-popover>

      <!-- 院校 -->
      <el-popover
        :visible="activePanel === 'university'"
        trigger="click"
        placement="bottom-start"
        :width="640"
        :show-arrow="false"
        :offset="8"
        popper-class="admission-filter-popper"
        @update:visible="(v: boolean) => handlePanelVisible('university', v)"
      >
        <template #reference>
          <button
            type="button"
            class="filter-trigger"
            :class="{ 'is-open': activePanel === 'university', 'has-value': universityFilterCount > 0 }"
            :aria-expanded="activePanel === 'university'"
          >
            <span class="trigger-label">院校</span>
            <span class="trigger-value">{{ countSummary(universityFilterCount) }}</span>
            <svg class="trigger-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </template>
        <div class="w-full">
          <div class="flex items-center gap-1 border-b border-slate-200 mb-3">
            <button
              type="button"
              class="sub-tab-btn"
              :class="{ 'is-active': universitySubTab === 'location' }"
              @click="universitySubTab = 'location'"
            >所在地区</button>
            <button
              type="button"
              class="sub-tab-btn"
              :class="{ 'is-active': universitySubTab === 'university' }"
              @click="universitySubTab = 'university'"
            >院校类型</button>
          </div>

          <!-- 所在地区 -->
          <div v-if="universitySubTab === 'location'">
            <div class="flex items-center gap-3 mb-3 flex-wrap">
              <button
                type="button"
                class="pill-btn"
                :class="{ 'is-active': model.locations.length === 0 }"
                @click="clearLocations"
              >全部省份</button>
              <div class="relative w-60 max-w-full">
                <el-input v-model="citySearch" placeholder="输入城市名快速定位" clearable>
                  <template #prefix>
                    <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    </svg>
                  </template>
                </el-input>
                <div v-if="cityMatches.length" class="city-suggest">
                  <button
                    v-for="m in cityMatches"
                    :key="`${m.provinceKey}-${m.city}`"
                    type="button"
                    class="city-suggest-item"
                    @click="pickCityMatch(m)"
                  >
                    <span class="font-medium text-slate-700">{{ m.city }}</span>
                    <span class="text-sm text-slate-400 ml-2">{{ m.provinceName }}</span>
                  </button>
                </div>
                <p v-else-if="citySearch.trim()" class="absolute left-0 top-full mt-1 px-2 py-1 rounded-md bg-white shadow text-sm text-slate-400 border border-slate-100 z-20">
                  未找到匹配城市
                </p>
              </div>
              <span v-if="universityOptionsLoading" class="text-sm text-slate-400">加载选项...</span>
            </div>

            <div class="flex gap-3 min-h-[260px]">
              <div class="w-32 shrink-0 max-h-[300px] overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/60 p-1.5 space-y-1">
                <button
                  v-for="loc in mergedProvinces"
                  :key="loc.key"
                  type="button"
                  class="province-btn"
                  :class="{ 'is-active': activeProvinceKey === loc.key }"
                  @click="activeProvinceKey = loc.key"
                >
                  <span>{{ loc.displayName }}</span>
                  <span v-if="provinceSelectedCount(loc.key)" class="province-count">
                    {{ provinceSelectedCount(loc.key) }}
                  </span>
                </button>
                <p v-if="!mergedProvinces.length && !universityOptionsLoading" class="px-2 py-3 text-sm text-slate-400">
                  暂无地区选项
                </p>
              </div>

              <div class="flex-1 min-w-0 max-h-[300px] overflow-y-auto pr-1">
                <template v-if="activeMergedProvince">
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                    <label class="check-item font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        class="check-box"
                        :checked="isProvinceAll(activeProvinceKey)"
                        @change="toggleProvinceAll(activeProvinceKey)"
                      />
                      <span>全选（{{ activeMergedProvince.displayName }}全省）</span>
                    </label>
                    <label
                      v-for="city in currentCities"
                      :key="city"
                      class="check-item"
                    >
                      <input
                        type="checkbox"
                        class="check-box"
                        :checked="isCityChecked(activeProvinceKey, city)"
                        @change="toggleCity(activeProvinceKey, city)"
                      />
                      <span>{{ city }}</span>
                    </label>
                  </div>
                </template>
                <p v-else class="text-sm text-slate-400 py-8 text-center">请选择左侧省份查看城市</p>
              </div>
            </div>
          </div>

          <!-- 院校类型：5 组平级多选 -->
          <div v-else class="space-y-4 max-h-[340px] overflow-y-auto pr-1">
            <div>
              <div class="section-title">院校属性 · 标签</div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="tag in universityOptions.tags"
                  :key="tag"
                  type="button"
                  class="pill-btn"
                  :class="{ 'is-active': model.tags.includes(tag) }"
                  @click="toggleModelOption('tags', tag)"
                >{{ tag }}</button>
                <span v-if="!universityOptions.tags.length" class="text-sm text-slate-400">暂无标签选项</span>
              </div>
            </div>
            <div>
              <div class="section-title">院校属性 · 知名联盟</div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="union in universityOptions.famousUnion"
                  :key="union"
                  type="button"
                  class="pill-btn"
                  :class="{ 'is-active': model.famousUnion.includes(union) }"
                  @click="toggleModelOption('famousUnion', union)"
                >{{ union }}</button>
                <span v-if="!universityOptions.famousUnion.length" class="text-sm text-slate-400">暂无知名联盟选项</span>
              </div>
            </div>
            <div>
              <div class="section-title">院校类型</div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="item in universityOptions.category"
                  :key="item"
                  type="button"
                  class="pill-btn"
                  :class="{ 'is-active': model.category.includes(item) }"
                  @click="toggleModelOption('category', item)"
                >{{ item }}</button>
              </div>
            </div>
            <div>
              <div class="section-title">办学性质</div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="item in universityOptions.nature"
                  :key="item"
                  type="button"
                  class="pill-btn"
                  :class="{ 'is-active': model.nature.includes(item) }"
                  @click="toggleModelOption('nature', item)"
                >{{ item }}</button>
              </div>
            </div>
            <div>
              <div class="section-title">院校层次</div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="item in universityOptions.educationLevel"
                  :key="item"
                  type="button"
                  class="pill-btn"
                  :class="{ 'is-active': model.educationLevel.includes(item) }"
                  @click="toggleModelOption('educationLevel', item)"
                >{{ item }}</button>
              </div>
            </div>
            <div>
              <div class="section-title">院校隶属</div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="item in universityOptions.department"
                  :key="item"
                  type="button"
                  class="pill-btn"
                  :class="{ 'is-active': model.department.includes(item) }"
                  @click="toggleModelOption('department', item)"
                >{{ item }}</button>
              </div>
            </div>
          </div>
        </div>
      </el-popover>

      <!-- 专业 -->
      <el-popover
        :visible="activePanel === 'major'"
        trigger="click"
        placement="bottom-start"
        :width="760"
        :show-arrow="false"
        :offset="8"
        popper-class="admission-filter-popper"
        @update:visible="(v: boolean) => handlePanelVisible('major', v)"
      >
        <template #reference>
          <button
            type="button"
            class="filter-trigger"
            :class="{ 'is-open': activePanel === 'major', 'has-value': majorFilterCount > 0 }"
            :aria-expanded="activePanel === 'major'"
          >
            <span class="trigger-label">专业</span>
            <span class="trigger-value">{{ countSummary(majorFilterCount) }}</span>
            <svg class="trigger-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </template>
        <div class="w-full">
          <div class="flex items-center gap-2 flex-wrap">
            <div class="mode-switch">
              <button
                type="button"
                class="mode-btn"
                :class="{ 'is-active': majorType === '本科' }"
                @click="switchMajorType('本科')"
              >本科</button>
              <button
                type="button"
                class="mode-btn"
                :class="{ 'is-active': majorType === '职业本科' }"
                @click="switchMajorType('职业本科')"
              >职业本科</button>
            </div>
            <div class="w-60 max-w-full">
              <el-input
                v-model="majorKeyword"
                placeholder="输入专业名称关键词"
                clearable
                @input="onMajorKeywordInput"
                @clear="fetchMajorOptions"
                @keyup.enter="fetchMajorOptions"
              >
                <template #prefix>
                  <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </template>
              </el-input>
            </div>
            <span class="text-sm text-slate-400 ml-auto">已选 {{ model.catalogMajorIds.length }}/100</span>
          </div>

          <div class="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
            <span v-if="categoriesLoading" class="text-sm text-slate-400">加载类别...</span>
            <button
              v-for="item in currentCategories"
              :key="item.majorCategory"
              type="button"
              class="pill-btn shrink-0"
              :class="{ 'is-active': activeCategory === item.majorCategory }"
              @click="selectMajorCategory(item.majorCategory)"
            >{{ item.majorCategory }}（{{ item.count }}）</button>
            <span v-if="!categoriesLoading && !currentCategories.length" class="text-sm text-slate-400">暂无专业类别</span>
          </div>

          <div class="mt-3 max-h-[300px] overflow-y-auto pr-1">
            <div v-if="majorOptionsLoading" class="text-sm text-slate-400 py-4 text-center">加载专业中...</div>
            <div v-else-if="majorOptions.length" class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1">
              <label
                v-for="opt in majorOptions"
                :key="String(opt.id)"
                class="check-item py-2.5 rounded-lg px-3 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  class="check-box"
                  :checked="isMajorSelected(String(opt.id))"
                  @change="toggleMajorOption(opt)"
                />
                <span class="min-w-0">
                  <span class="block text-[15px] text-slate-700 truncate">{{ opt.majorName }}</span>
                  <span class="block text-sm text-slate-400">{{ opt.majorCategory }}</span>
                </span>
              </label>
            </div>
            <p v-else class="text-sm text-slate-400 py-6 text-center">
              {{ activeCategory || majorKeyword.trim() ? '未找到匹配专业' : '请选择专业类别或输入关键词' }}
            </p>
          </div>

          <div class="mt-3 pt-3 border-t border-slate-200/70">
            <div class="section-title">
              学科评估
              <span v-if="evaluationOptions?.evaluationRound" class="text-xs font-normal text-slate-400 ml-1">
                {{ evaluationOptions.evaluationRound }}
              </span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="grade in evaluationOptions?.evaluationGrades || []"
                :key="grade"
                type="button"
                class="pill-btn"
                :class="{ 'is-active': model.evaluationGrades.includes(grade) }"
                @click="toggleModelOption('evaluationGrades', grade)"
              >{{ grade }}</button>
              <span v-if="!(evaluationOptions?.evaluationGrades || []).length" class="text-sm text-slate-400">
                当前轮次暂无学科评估等级
              </span>
            </div>
          </div>
        </div>
      </el-popover>

      <!-- 搜索目标（院校 / 专业，默认院校）+ 模糊搜索框 -->
      <el-popover
        :visible="activePanel === 'searchTarget'"
        trigger="click"
        placement="bottom-start"
        :width="130"
        :show-arrow="false"
        :offset="8"
        popper-class="admission-filter-popper"
        @update:visible="(v: boolean) => handlePanelVisible('searchTarget', v)"
      >
        <template #reference>
          <button
            type="button"
            class="filter-trigger has-value search-target-trigger"
            :class="{ 'is-open': activePanel === 'searchTarget' }"
            :aria-expanded="activePanel === 'searchTarget'"
          >
            <span class="trigger-value">{{ model.searchTarget === 'major' ? '专业' : '院校' }}</span>
            <svg class="trigger-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </template>
        <div class="panel-menu">
          <button
            type="button"
            class="panel-menu-item"
            :class="{ 'is-active': model.searchTarget === 'university' }"
            @click="onSearchTargetChange('university'); closePanel()"
          >
            <span>院校</span>
            <svg v-if="model.searchTarget === 'university'" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </button>
          <button
            type="button"
            class="panel-menu-item"
            :class="{ 'is-active': model.searchTarget === 'major' }"
            @click="onSearchTargetChange('major'); closePanel()"
          >
            <span>专业</span>
            <svg v-if="model.searchTarget === 'major'" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </button>
        </div>
      </el-popover>

      <div class="search-box relative">
        <svg class="search-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          v-model="model.searchKeyword"
          type="text"
          class="search-input"
          :placeholder="searchPlaceholder"
          @input="emitChangeDebounced"
          @keyup.enter="onSearchButtonClick"
        />
        <button
          v-if="model.searchKeyword"
          type="button"
          class="search-clear"
          :aria-label="`清空${model.searchTarget === 'major' ? '专业' : '院校'}名称`"
          @click="clearSearchKeyword"
        >
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        <button type="button" class="search-btn" @click="onSearchButtonClick">搜索</button>
      </div>

      <!-- 招生分类 -->
      <el-popover
        :visible="activePanel === 'enroll'"
        trigger="click"
        placement="bottom-start"
        :width="460"
        :show-arrow="false"
        :offset="8"
        popper-class="admission-filter-popper"
        @update:visible="(v: boolean) => handlePanelVisible('enroll', v)"
      >
        <template #reference>
          <button
            type="button"
            class="filter-trigger"
            :class="{ 'is-open': activePanel === 'enroll', 'has-value': enrollFilterCount > 0 }"
            :aria-expanded="activePanel === 'enroll'"
          >
            <span class="trigger-label">招生分类</span>
            <span class="trigger-value">{{ countSummary(enrollFilterCount) }}</span>
            <svg class="trigger-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </template>
        <div class="space-y-4">
          <div>
            <div class="section-title">招生类别</div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="item in visiblePlanTypeOptions"
                :key="item"
                type="button"
                class="pill-btn"
                :class="{ 'is-active': model.planTypes.includes(item) }"
                @click="toggleModelOption('planTypes', item)"
              >{{ item }}</button>
              <span v-if="!visiblePlanTypeOptions.length" class="text-sm text-slate-400">暂无招生类别选项</span>
            </div>
          </div>

          <div>
            <div class="section-title">学费（元/年）</div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="preset in TUITION_PRESETS"
                :key="preset.key"
                type="button"
                class="pill-btn"
                :class="{ 'is-active': isTuitionPresetActive(preset.key) }"
                @click="selectTuitionPreset(preset.key)"
              >{{ preset.label }}</button>
              <button
                type="button"
                class="pill-btn"
                :class="{ 'is-active': model.tuitionKey === 'custom' }"
                @click="selectCustomTuition"
              >自定义</button>
            </div>
            <div v-if="model.tuitionKey === 'custom'" class="mt-3 flex items-center gap-2 flex-wrap">
              <input
                type="number"
                min="0"
                step="100"
                class="tuition-input"
                placeholder="最低学费"
                :value="model.minTuition ?? ''"
                @input="onTuitionInput('minTuition', $event)"
              />
              <span class="text-slate-400">~</span>
              <input
                type="number"
                min="0"
                step="100"
                class="tuition-input"
                placeholder="最高学费（可不填）"
                :value="model.maxTuition ?? ''"
                @input="onTuitionInput('maxTuition', $event)"
              />
              <span class="text-sm text-slate-400">留空表示不限</span>
            </div>
            <p v-if="tuitionError" class="mt-2 text-sm text-rose-600">{{ tuitionError }}</p>
          </div>

          <div>
            <div class="section-title">
              选课要求限制 · 必须学科
              <span class="text-xs font-normal text-slate-400 ml-1">最多 3 门，且均为专业组明确必选</span>
            </div>
            <div v-if="subjectOptionsLoading" class="text-sm text-slate-400">加载科目选项...</div>
            <div v-else-if="subjectChipList.length" class="flex flex-wrap gap-2">
              <button
                v-for="subject in subjectChipList"
                :key="subject"
                type="button"
                class="pill-btn"
                :class="{ 'is-active': model.requiredSubjects.includes(subject) }"
                @click="toggleModelOption('requiredSubjects', subject)"
              >{{ subject }}</button>
            </div>
            <p v-else class="text-sm text-slate-400">当前档案暂无可选的必选科目</p>
          </div>
        </div>
      </el-popover>

      <!-- 排序 -->
      <el-popover
        :visible="activePanel === 'sort'"
        trigger="click"
        placement="bottom-start"
        :width="230"
        :show-arrow="false"
        :offset="8"
        popper-class="admission-filter-popper"
        @update:visible="(v: boolean) => handlePanelVisible('sort', v)"
      >
        <template #reference>
          <button
            type="button"
            class="filter-trigger has-value"
            :class="{ 'is-open': activePanel === 'sort' }"
            :aria-expanded="activePanel === 'sort'"
          >
            <span class="trigger-label">排序</span>
            <span class="trigger-value">{{ currentSortLabel }}</span>
            <svg class="trigger-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </template>
        <div class="panel-menu">
          <button
            v-for="opt in SORT_OPTIONS"
            :key="opt.value"
            type="button"
            class="panel-menu-item"
            :class="{ 'is-active': model.sort === opt.value }"
            @click="model.sort = opt.value; emitChangeImmediate(); closePanel()"
          >
            <span>
              {{ opt.label }}
              <span v-if="opt.hint" class="text-xs font-normal opacity-70 ml-1">（{{ opt.hint }}）</span>
            </span>
            <svg v-if="model.sort === opt.value" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </button>
        </div>
      </el-popover>
    </div>

    <!-- 已选条件 chips（横条，有选中才显示） -->
    <div v-if="selectedChips.length" class="selected-bar">
      <span class="shrink-0 text-sm font-semibold text-slate-600 pt-1">已选条件</span>
      <div class="flex-1 min-w-0 flex flex-col gap-2">
        <div v-for="group in selectedChipGroups" :key="group.key" class="chip-group">
          <span class="chip-group-title">{{ group.title }}</span>
          <div class="flex flex-wrap gap-2">
            <span v-for="chip in group.chips" :key="chip.key" class="selected-chip">
              <span class="min-w-0 break-words">{{ chip.label }}</span>
              <button
                type="button"
                class="chip-remove"
                :aria-label="`移除 ${chip.label}`"
                @click="chip.remove()"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          </div>
        </div>
      </div>
      <button
        type="button"
        class="shrink-0 text-sm font-medium text-[#C2410C] hover:text-[#9A3412]"
        @click="clearAllConditions"
      >清空全部</button>
    </div>
  </section>
</template>

<style>
/* 下拉浮层挂载到 body，必须使用非 scoped 样式 */
.admission-filter-popper.el-popover.el-popper {
  max-width: calc(100vw - 24px);
  padding: 14px !important;
  border-radius: 14px !important;
  border: 1px solid rgba(15, 23, 42, 0.06) !important;
  box-shadow: 0 10px 30px -6px rgba(15, 23, 42, 0.14), 0 2px 8px rgba(15, 23, 42, 0.04) !important;
  font-size: 14px;
}
.admission-filter-popper .el-input__wrapper {
  min-height: 38px;
}
.admission-filter-popper .el-input__inner {
  font-size: 14px;
}
</style>

<style scoped>
.admission-filter-bar {
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: #ffffff;
  box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02);
}

.filter-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  font-size: 15px;
  line-height: 1;
  transition: border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease;
}
.search-target-trigger {
  padding: 0 10px;
  gap: 4px;
  flex-shrink: 0;
}
.filter-trigger:hover {
  border-color: rgba(249, 115, 22, 0.45);
  background: #fff7ed;
}
.filter-trigger.is-open {
  border-color: #f97316;
  background: #fff7ed;
  box-shadow: 0 0 0 2px rgba(249, 115, 22, 0.12);
}
.trigger-label {
  color: #1e293b;
  font-weight: 600;
  white-space: nowrap;
}
.trigger-value {
  color: #64748b;
  font-weight: 500;
  white-space: nowrap;
}
.filter-trigger.has-value .trigger-value {
  color: #c2410c;
  font-weight: 600;
}
.trigger-chevron {
  width: 16px;
  height: 16px;
  color: #94a3b8;
  transition: transform 0.18s ease, color 0.18s ease;
}
.filter-trigger.is-open .trigger-chevron {
  color: #c2410c;
  transform: rotate(180deg);
}

/* 搜索框 + 橙色搜索按钮 */
.search-box {
  display: flex;
  align-items: center;
  height: 44px;
  min-width: 260px;
  flex: 1 1 260px;
  max-width: 360px;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}
.search-box:focus-within {
  border-color: #f97316;
  box-shadow: 0 0 0 2px rgba(249, 115, 22, 0.12);
}
.search-icon {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  margin-left: 12px;
  color: #94a3b8;
}
.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 10px;
  border: none;
  outline: none;
  background: transparent;
  font-size: 15px;
  color: #1e293b;
}
.search-input::placeholder {
  color: #94a3b8;
}
.search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  color: #94a3b8;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.search-clear:hover {
  background: #f1f5f9;
  color: #475569;
}
.search-btn {
  flex-shrink: 0;
  height: 36px;
  padding: 0 18px;
  margin-right: 4px;
  border-radius: 8px;
  background: #f97316;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  transition: background-color 0.18s ease;
}
.search-btn:hover {
  background: #ea580c;
}

/* 已选条件横条（按归属分组） */
.selected-bar {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px 14px;
  border-top: 1px solid #f1f5f9;
}
.chip-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.chip-group-title {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 6px;
  background: #f1f5f9;
  font-size: 13px;
  font-weight: 600;
  color: #475569;
}
.selected-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 5px 8px 5px 12px;
  border-radius: 8px;
  border: 1px solid rgba(249, 115, 22, 0.22);
  background: #fff7ed;
  font-size: 14px;
  line-height: 1.4;
  color: #9a3412;
}
.chip-remove {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 4px;
  color: #c2410c;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.chip-remove:hover {
  background: #ffedd5;
  color: #9a3412;
}

/* 面板内部通用 */
.section-title {
  margin-bottom: 10px;
  font-size: 15px;
  font-weight: 600;
  color: #334155;
}

.panel-menu {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.panel-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 11px 12px;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 500;
  color: #334155;
  text-align: left;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.panel-menu-item:hover {
  background: #fff7ed;
  color: #c2410c;
}
.panel-menu-item.is-active {
  background: #fff7ed;
  color: #c2410c;
  font-weight: 600;
}

.sub-tab-btn {
  position: relative;
  padding: 9px 16px 10px;
  font-size: 15px;
  font-weight: 600;
  color: #64748b;
  transition: color 0.18s ease;
}
.sub-tab-btn:hover {
  color: #c2410c;
}
.sub-tab-btn.is-active {
  color: #c2410c;
}
.sub-tab-btn.is-active::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: #f97316;
}

.mode-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: #fff7ed;
}
.mode-btn {
  padding: 7px 14px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #64748b;
  transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}
.mode-btn.is-active {
  background: #ffffff;
  color: #c2410c;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}

.pill-btn {
  display: inline-flex;
  align-items: center;
  padding: 7px 14px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  font-size: 14px;
  font-weight: 500;
  color: #475569;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}
.pill-btn:hover {
  border-color: rgba(249, 115, 22, 0.45);
  color: #c2410c;
  background: #fff7ed;
}
.pill-btn.is-active {
  border-color: rgba(249, 115, 22, 0.55);
  background: #fff7ed;
  color: #c2410c;
  font-weight: 600;
}

.province-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 15px;
  color: #475569;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.province-btn:hover {
  background: #ffffff;
  color: #c2410c;
}
.province-btn.is-active {
  background: #ffffff;
  color: #c2410c;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
}
.province-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: #fff7ed;
  color: #c2410c;
  font-size: 12px;
  font-weight: 600;
}

.check-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 15px;
  color: #475569;
  cursor: pointer;
}
.check-box {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  accent-color: #f97316;
  cursor: pointer;
}

.city-suggest {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  z-index: 30;
  max-height: 240px;
  overflow-y: auto;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.1);
  padding: 4px;
}
.city-suggest-item {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 9px 12px;
  border-radius: 7px;
  font-size: 15px;
  text-align: left;
  transition: background-color 0.15s ease;
}
.city-suggest-item:hover {
  background: #fff7ed;
}

.tuition-input {
  width: 145px;
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  font-size: 15px;
  color: #334155;
  outline: none;
}
.tuition-input:focus {
  border-color: #f97316;
  box-shadow: 0 0 0 2px rgba(249, 115, 22, 0.12);
}

@media (max-width: 768px) {
  .search-box {
    max-width: none;
    flex-basis: 100%;
  }
}
</style>
