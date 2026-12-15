import request from '@haifeng/shared/utils/request'
import type { R } from '@haifeng/shared'

const PREFIX = '/api/v1/app/gaokao'
const CONSTRAINT_PREFIX = '/api/v1/app/constraint'
const ADMISSION_PREFIX = '/api/v1/app/admission'

// ========== 约束相关类型 ==========

export interface ConstraintItem {
  code: string
  name: string
  category: string
  description: string
  severity: 'HARD' | 'SOFT'
}

export interface ConstraintConflict {
  code: string
  name: string
  description: string
}

export interface ConstraintCheckResult {
  isPass: boolean
  hardConflicts: ConstraintConflict[]
  softConflicts: ConstraintConflict[]
}

// ========== 录取查询相关类型 ==========

export interface YearScoreVO {
  year: number
  minScore: number
  minRank: number
  avgScore: number
  avgRank: number
  maxScore: number
  maxRank: number
  admissionCount: number
}

export interface AdmissionGroupVO {
  id: string
  masked: boolean
  /** 安全系数；历史数据不足时为 null（levelShort = "缺"） */
  safetyLevel: number | null
  levelShort: string
  safetyDescription: string
  universityName: string
  /** 院校 logo；null 或图片加载失败时前端回退为校名首字 */
  universityImageUrl?: string | null
  // ===== 按 universityId 从院校主表补齐的院校属性，供按院校条件筛选专业组（后续接入） =====
  /** 省份（DB 裸值，如 北京 / 广西） */
  provinceName?: string | null
  /** 院校类别（单值，如 综合 / 理工） */
  category?: string | null
  /** 院校性质（公办 / 民办 / 中外合作） */
  nature?: string | null
  /** 推免率（百分比） */
  recommendationRate?: number | null
  hasDoctorate?: boolean | null
  hasMaster?: boolean | null
  /** 隶属部门 */
  department?: string | null
  tags?: string[] | null
  /** 知名联盟（可多值） */
  famousUnion?: string[] | null
  cityName: string
  enrollmentCode: string
  groupCode: string
  groupName: string
  subjects: string[]
  requirementType: string
  description: string
  majorCount: number
  categoryCount: number
  subjectMatch: boolean
  subjectMatchReason: string | null
  historyScores: YearScoreVO[]
}

export interface AdmissionMajorVO {
  id: string
  /** 安全系数；历史数据不足时为 null（levelShort = "缺"） */
  safetyLevel: number | null
  levelShort: string
  safetyDescription: string
  majorCode: string
  majorName: string
  educationLevel: string
  duration: string
  tuition: string
  description: string
  constraints: string[]
  historyScores: YearScoreVO[]
}

export interface PageResult<T> {
  records: T[]
  total: number
  size: number
  current: number
  pages: number
}

export interface ReformModelData {
  reformModel: string
  subjects: {
    first: string[]
    second?: string[]
  }
}

export interface RankData {
  rank: number
  sameScoreCount: number
  dataYear?: number
}

export interface BatchLine {
  batch: string
  scoreLine: number
  rankLine: number
}

export interface BatchLinesData {
  dataYear: number
  isCurrentYear: boolean
  batches: BatchLine[]
}

export interface GaokaoArchiveForm {
  gaokaoYear: number
  gaokaoProvince: string
  score: number
  rank: number
  subjectType: string
  secondSubjectType?: string
  thirdSubjectType?: string
  batch: string
  batchDataYear: number
  batchLineScore: number
  // 性别（男/女，可选）
  gender?: string
  scoreChinese?: number
  scoreMath?: number
  scoreEnglish?: number
  foreignLanguage?: string
  // 选考科目分数（命名字段，直接对应 DB 列）
  scorePhysics?: number
  scoreChemistry?: number
  scoreBiology?: number
  scorePolitics?: number
  scoreHistory?: number
  scoreGeography?: number
  isColorBlind?: boolean
  isColorWeak?: boolean
  visionLeft?: number
  visionRight?: number
  hasSmellDisorder?: boolean
  heightCm?: number
  weightKg?: number
  isLeftHanded?: boolean
  hasTattoo?: boolean
  hasScar?: boolean
  hasStutter?: boolean
  isFreshGraduate?: boolean
  politicalStatus?: string
  householdType?: string
  isPovertyCounty?: boolean
}

export interface GaokaoArchiveVO extends GaokaoArchiveForm {
  id: string
  reformModel: string
  scoreAboveLine: number
}

export const getReformModel = (params: { province: string; year: number }) =>
  request.get<R<ReformModelData>>(`${PREFIX}/reform-model`, { params })

export const getGaokaoYears = () =>
  request.get<R<number[]>>(`${PREFIX}/years`)

export const getRank = (params: {
  province: string
  year: number
  subjectType: string
  score: number
}) => request.get<R<RankData>>(`${PREFIX}/rank`, { params })

export const getBatchLines = (params: {
  province: string
  year: number
  subjectType: string
}) => request.get<R<BatchLinesData>>(`${PREFIX}/batch-lines`, { params })

export const saveArchive = (data: GaokaoArchiveForm) =>
  request.post<R<number>>(`${PREFIX}/archive`, data)

export const getArchive = () =>
  request.get<R<GaokaoArchiveVO | null>>(`${PREFIX}/archive`)

// ========== 约束接口 ==========

export const matchConstraints = () =>
  request.get<R<{ constraintCodes: string[] }>>(`${CONSTRAINT_PREFIX}/match`)

export const getConstraintDetails = (codes: string[]) =>
  request.post<R<{ constraints: ConstraintItem[] }>>(`${CONSTRAINT_PREFIX}/details`, { codes })

export const checkGroupConstraint = (groupId: string) =>
  request.post<R<ConstraintCheckResult>>(`${CONSTRAINT_PREFIX}/check-group`, { groupId })

// ========== 录取查询接口 ==========

/**
 * 游客档案参数：`admission/*` 接口免登录，但后端仍需高考档案做选科过滤与安全系数计算。
 * 未登录用户把浏览器本地档案随查询上行，后端组装成临时档案（不落库）。
 */
export interface GuestArchiveParams {
  gaokaoProvince?: string
  gaokaoYear?: number
  score?: number
  rank?: number
  subjectType?: string
  secondSubjectType?: string
  thirdSubjectType?: string
  batchLineScore?: number
}

export const getGroupPage = (params: {
  batch: string
  universityName?: string
  cityName?: string
  groupName?: string
  enrollmentCode?: string
  subjectFilter?: boolean
  minSafetyLevel?: number
  maxSafetyLevel?: number
  page?: number
  size?: number
} & GuestArchiveParams) => request.get<R<PageResult<AdmissionGroupVO>>>(`${ADMISSION_PREFIX}/group/page`, { params })

/**
 * 我的收藏专业组：后端按当前登录用户查收藏表并复用档案计算安全系数，按收藏时间倒序。
 * 无需 batch/筛选条件；需登录（收藏视图切换用）。
 */
/** 我的收藏专业组返回体：groups=仍有效的组，invalidIds=后台已下架/删除的收藏 id */
export interface FavoriteGroupsVO {
  groups: AdmissionGroupVO[]
  /** 失效收藏的 targetId（json-bigint 下 Long 解析为 string） */
  invalidIds: string[]
}

export const getFavoriteGroups = (params: GuestArchiveParams) =>
  request.get<R<FavoriteGroupsVO>>(`${ADMISSION_PREFIX}/group/favorites`, { params })

export const getMajorPage = (params: {
  groupId: string
  majorName?: string
  majorCode?: string
  page?: number
  size?: number
} & GuestArchiveParams) => request.get<R<PageResult<AdmissionMajorVO>>>(`${ADMISSION_PREFIX}/major/page`, { params })

// 批量校验专业组是否仍存在于目录，返回仍有效的组 id 列表（已删除/禁用的不会返回）
export const checkGroupsExist = (ids: string[]) =>
  request.get<R<number[]>>(`${ADMISSION_PREFIX}/group/exists`, { params: { ids: ids.join(',') } })
