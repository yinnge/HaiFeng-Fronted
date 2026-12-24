import type { AdmissionGroupSortValue, AdmissionLocationFilter } from '@/api/gaokao'

export type AdmissionQueryMode = 'group' | 'major'
/** 模糊搜索目标：院校名称 / 专业名称 */
export type AdmissionSearchTarget = 'university' | 'major'

export interface TuitionPreset {
  key: string
  label: string
  min: number | null
  max: number | null
}

export const TUITION_PRESETS: TuitionPreset[] = [
  { key: 'free', label: '免学费', min: 0, max: 0 },
  { key: '0-5000', label: '0~5000', min: 0, max: 5000 },
  { key: '5000-10000', label: '5000~10000', min: 5000, max: 10000 },
  { key: '10000-20000', label: '10000~20000', min: 10000, max: 20000 },
  { key: '20000-plus', label: '20000以上', min: 20000, max: null },
]

export const SORT_OPTIONS: { value: AdmissionGroupSortValue; label: string; hint?: string }[] = [
  { value: 'SAFETY_ASC', label: '概率从低到高', hint: '默认' },
  { value: 'SAFETY_DESC', label: '概率从高到低' },
  { value: 'ENROLLMENT_COUNT_DESC', label: '招生人数从高到低' },
  { value: 'ENROLLMENT_COUNT_ASC', label: '招生人数从低到高' },
  { value: 'RECOMMENDATION_RATE_DESC', label: '保研率从高到低' },
]

export interface AdmissionFilterState {
  /** 模糊搜索关键词，按 searchTarget 决定作用于院校名称还是专业名称 */
  searchKeyword: string
  searchTarget: AdmissionSearchTarget
  sort: AdmissionGroupSortValue
  locations: AdmissionLocationFilter[]
  tags: string[]
  famousUnion: string[]
  category: string[]
  nature: string[]
  educationLevel: string[]
  department: string[]
  catalogMajorIds: string[]
  catalogMajorNames: Record<string, string>
  evaluationGrades: string[]
  planTypes: string[]
  /** 学费预设 key；'custom' 表示自定义区间；null 表示不限 */
  tuitionKey: string | null
  minTuition: number | null
  maxTuition: number | null
  requiredSubjects: string[]
}

export function createAdmissionFilterState(): AdmissionFilterState {
  return {
    searchKeyword: '',
    searchTarget: 'university',
    sort: 'SAFETY_ASC',
    locations: [],
    tags: [],
    famousUnion: [],
    category: [],
    nature: [],
    educationLevel: [],
    department: [],
    catalogMajorIds: [],
    catalogMajorNames: {},
    evaluationGrades: [],
    planTypes: [],
    tuitionKey: null,
    minTuition: null,
    maxTuition: null,
    requiredSubjects: [],
  }
}

/** 清空所有筛选条件（保留排序方式）。 */
export function resetAdmissionFilters(state: AdmissionFilterState): void {
  const sort = state.sort
  Object.assign(state, createAdmissionFilterState(), { sort })
}
