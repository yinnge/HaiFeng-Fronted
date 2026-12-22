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
  /** 招生人数（计划招生）：与录取人数逐年对比用，旧数据无此字段 */
  enrollmentCount?: number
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
  /** 科类：物理类 / 历史类 / 文科 / 理科 / 不分文理（列表已按考生科类过滤） */
  subjectType?: string | null
  groupCode: string
  groupName: string
  /** 招生类型（字典中文值；“普通”由前端决定是否隐藏） */
  planType?: string | null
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
  /** 招生大类包含的真实专业名（标准名）；非空时点名弹窗选一个跳详情 */
  extraMajorNames: string[]
  educationLevel: string
  duration: string
  tuition: string
  description: string
  constraints: string[]
  /** 明细级选科要求（独立于专业组并集） */
  subjects: string[]
  requirementType: string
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
  /** 可选科目；3+3 按省份科目池返回（浙江 7 选 3 含「技术」） */
  subjects: {
    first: string[]
    second?: string[]
  }
  /** 高考总分满分（海南 900 / 上海 660 / 默认 750），用作总分输入上限 */
  totalScore?: number
  /** 单科成绩是否为标准分（海南），为 true 时提示考生按标准分填写 */
  scoreStandardized?: boolean
}

/** 未配置满分时的兜底（全国卷 750） */
export const DEFAULT_TOTAL_SCORE = 750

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
  /** 技术分数（浙江 7 选 3） */
  scoreTechnology?: number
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

export const getGroupPage = (
  params: {
    batch: string
    universityName?: string
    cityName?: string
    groupName?: string
    enrollmentCode?: string
    /** 按专业名查组：需先解析成专业目录 ID 列表再传入（雪花 ID 用 string 避免精度丢失） */
    catalogMajorIds?: (number | string)[]
    /** 招生类型多选：同一字段内任一命中（OR），与其它条件 AND */
    planTypes?: string[]
    minSafetyLevel?: number
    maxSafetyLevel?: number
    page?: number
    size?: number
  } & GuestArchiveParams,
  signal?: AbortSignal
) => request.get<R<PageResult<AdmissionGroupVO>>>(`${ADMISSION_PREFIX}/group/page`, {
  params,
  signal,
  // 数组参数使用重复 key（planTypes=A&planTypes=B），避免 Spring 无法绑定 [] 后缀
  paramsSerializer: { indexes: null },
})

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

/** 招生类型筛选下拉选项：后端返回启用中的字典值（按 sort_order 排序） */
export const getPlanTypeOptions = () =>
  request.get<R<string[]>>(`${ADMISSION_PREFIX}/plan-type-options`)

export const getMajorPage = (
  params: {
    groupId: string
    majorName?: string
    majorCode?: string
    page?: number
    size?: number
  } & GuestArchiveParams,
  signal?: AbortSignal
) => request.get<R<PageResult<AdmissionMajorVO>>>(`${ADMISSION_PREFIX}/major/page`, { params, signal })

// 批量校验专业组是否仍存在于目录，返回仍有效的组 id 列表（已删除/禁用的不会返回）
export const checkGroupsExist = (ids: string[]) =>
  request.get<R<number[]>>(`${ADMISSION_PREFIX}/group/exists`, { params: { ids: ids.join(',') } })
