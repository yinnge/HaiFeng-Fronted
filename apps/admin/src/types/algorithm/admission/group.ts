/** 专业组科类（与位次表 / 批次线同一口径）；艺体不分首选科目时为「不分文理」 */
export const GROUP_SUBJECT_TYPE_OPTIONS = ['物理类', '历史类', '文科', '理科', '不分文理'] as const

/** 选科要求可选科目：7 门选考科目（含浙江「技术」）；传统文理属于「科类 subjectType」，不属于选科科目 */
export const GROUP_SUBJECT_OPTIONS = ['物理', '化学', '生物', '历史', '地理', '政治', '技术'] as const

/** 选科要求类型（与后端 AdmissionSubjectRequirementValidator.VALID_REQUIREMENT_TYPES 一致） */
export const REQUIREMENT_TYPE_OPTIONS = ['不限', '2选1', '3选1', '必选1', '必选2', '必选3'] as const

/** 选科类型 → 所需科目数（与后端 AdmissionSubjectRequirementValidator 一致；不限不限制数量） */
export const REQUIREMENT_TYPE_SUBJECT_COUNT: Record<string, number> = {
  '不限': 0,
  '必选1': 1,
  '2选1': 2,
  '必选2': 2,
  '3选1': 3,
  '必选3': 3,
}

export interface AdmissionGroupListVO {
  id: string
  universityId: string
  universityName: string
  cityName: string
  year: number
  province: string
  batch: string
  /** 科类：物理类 / 历史类 / 文科 / 理科 / 不分文理 */
  subjectType: string | null
  enrollmentCode: string | null
  groupCode: string
  groupName: string | null
  planType: string | null
  subjects: string[]
  requirementType: string
  majorCount: number
  categoryCount: number
  admissionCount: number | null
  minScore: number | null
  minRank: number | null
  avgScore: number | null
  isDeleted: boolean
}

export interface AdmissionGroupDetailVO {
  id: string
  universityId: string
  universityName: string
  cityName: string
  year: number
  province: string
  batch: string
  subjectType: string | null
  enrollmentCode: string | null
  groupCode: string
  groupName: string | null
  planType: string | null
  subjects: string[]
  requirementType: string
  description: string | null
  majorCount: number
  categoryCount: number
  admissionCount: number | null
  minScore: number | null
  minRank: number | null
  avgScore: number | null
  avgRank: number | null
  maxScore: number | null
  maxRank: number | null
  history: Array<{
    year: number
    admissionCount: number | null
    minScore: number | null
    minRank: number | null
    avgScore: number | null
    avgRank: number | null
    maxScore: number | null
    maxRank: number | null
  }>
  isDeleted: boolean
  createdAt: string
  updatedAt: string
}

export interface AdmissionGroupQueryDTO {
  page: number
  size: number
  universityName?: string
  year?: number
  province?: string
  /** 科类筛选 */
  subjectType?: string
  requirementType?: string
  enrollmentCode?: string
  groupCode?: string
  groupName?: string
  /** 招生类型（精确匹配） */
  planType?: string
  isDeleted?: boolean
}

export interface AdmissionGroupAddDTO {
  universityName: string
  year: number
  province: string
  batch: string
  /** 科类（必填，后端按省份改革模式校验） */
  subjectType: string
  enrollmentCode?: string
  groupCode: string
  groupName?: string
  /** 招生类型（必填，必须是启用中的字典值） */
  planType: string
  description?: string
}

export interface AdmissionGroupUpdateDTO extends AdmissionGroupAddDTO {}
