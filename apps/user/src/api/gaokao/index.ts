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
  /** 6 月等无录取数据时为 null，UI 显示「暂无录取数据」 */
  minScore: number | null
  minRank: number | null
  avgScore: number | null
  avgRank: number | null
  maxScore: number | null
  maxRank: number | null
  admissionCount: number | null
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
  /** 首年招生（无任何历史录取数据）；为 true 时概率不可用 */
  firstYear?: boolean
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
  /** 院校层次，如本科、专科 */
  educationLevel?: string | null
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
  /** 专业组目录来源年份 */
  sourceYear?: number
  /** 目录来源年份实际录取人数 */
  admissionCount?: number | null
  /** 目录来源年份全组计划招生人数 */
  enrollmentCount?: number | null
  /** 早于考生高考年份的目录仅供历史参考 */
  historicalReference?: boolean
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
  /** 首年招生（无任何历史录取数据）；为 true 时概率不可用 */
  firstYear?: boolean
  majorCode: string
  majorName: string
  /** 招生大类包含的真实专业名（标准名）；非空时点名弹窗选一个跳详情 */
  extraMajorNames: string[]
  educationLevel: string | null
  duration: string | null
  /** 年学费（元/年）；null 表示未知，0 表示免学费 */
  tuition: number | null
  description: string | null
  constraints: string[]
  /** 明细级选科要求（独立于专业组并集） */
  subjects: string[]
  requirementType: string | null
  historyScores: YearScoreVO[]
}

export interface AdmissionMajorSearchVO extends AdmissionMajorVO {
  groupId: number
  universityId: string
  universityName: string
  groupCode: string
  groupName: string
  planType?: string | null
  enrollmentCode?: string | null
  batch: string
  sourceYear: number
  historicalReference: boolean
  admissionCount?: number | null
  enrollmentCount?: number | null
  recommendationRate?: number | null
}

export interface AdmissionLocationFilter {
  provinceName: string
  /** 为空数组表示整省全部城市 */
  cities?: string[]
}

export type AdmissionGroupSortValue =
  | 'SAFETY_ASC'
  | 'SAFETY_DESC'
  | 'ENROLLMENT_COUNT_ASC'
  | 'ENROLLMENT_COUNT_DESC'
  | 'RECOMMENDATION_RATE_ASC'
  | 'RECOMMENDATION_RATE_DESC'

export interface UniversityFilterOptionsVO {
  locations: { provinceName: string; cities: string[] }[]
  tags: string[]
  famousUnion: string[]
  nature: string[]
  educationLevel: string[]
  category: string[]
  department: string[]
}

export interface SubjectFilterOptionsVO {
  reformModel: string
  subjectCategory: string
  requiredSubjects: string[]
}

export interface SubjectEvaluationOptionsVO {
  evaluationRound: string
  evaluationGrades: string[]
}

export interface PageResult<T> {
  records: T[]
  /** 匹配总数；部分接口仅在首页或带安全系数区间时返回精确值，后续页可能为 -1 */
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
  /** 查询三态；非 FOUND 时 rank 为 null，概率不可用 */
  lookupStatus?: 'FOUND' | 'NOT_FOUND' | 'OUT_OF_RANGE'
  /** 非 FOUND 时的提示文案 */
  message?: string
  rank: number | null
  sameScoreCount: number
  dataYear?: number
  /** 含政策加分后的投档总分（后端回显） */
  totalScore?: number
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

/**
 * 高考档案表单（与后端 GaokaoArchiveSaveDTO / MemberGaokao / GaokaoArchiveVO 对齐）
 * score 为文化总分（不含政策性照顾加分）；投档总分 = score + policyBonus。
 * 全部补充字段均为选填，留空即不采集。
 */
export interface GaokaoArchiveForm {
  // ===== 基础档案（创建档案时填写） =====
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

  // ===== 加分与位次来源 =====
  /** 政策性照顾加分（0~50，默认 0；一分一段与线差均按含加分总分口径） */
  policyBonus?: number
  /** 位次来源：系统查询 / 用户自定义 */
  rankSource?: string

  // ===== 各科成绩 =====
  scoreChinese?: number
  scoreMath?: number
  /** 外语成绩（日语等小语种同样存此列） */
  scoreForeignLanguage?: number
  scorePhysics?: number
  scoreChemistry?: number
  scoreBiology?: number
  scorePolitics?: number
  scoreHistory?: number
  scoreGeography?: number
  /** 技术分数（浙江 7 选 3） */
  scoreTechnology?: number

  // ===== 外语与视力 =====
  foreignLanguage?: string
  /** 外语口试等级：优 / 良 / 合格 / 不合格 / 未考 */
  oralExamLevel?: string
  /** 视力类型：裸眼 / 矫正 */
  visionType?: string
  isColorBlind?: boolean
  isColorWeak?: boolean
  /** 能否准确识别红黄绿蓝紫任一颜色 */
  isSingleColorRecognizable?: boolean
  visionLeft?: number
  visionRight?: number
  hasSmellDisorder?: boolean
  /** 听力状况：正常 / 听力异常 / 听力障碍 */
  hearing?: string
  /** 传染病：无 / 乙肝 / 结核 / 其他 */
  infectiousDisease?: string

  // ===== 身体指标与体能测评 =====
  heightCm?: number
  weightKg?: number
  isLeftHanded?: boolean
  hasTattoo?: boolean
  hasScar?: boolean
  hasStutter?: boolean
  fitness50m?: number
  fitnessLongJump?: number
  fitness1000m?: number
  fitnessPullup?: number

  // ===== 身份与专项 =====
  isFreshGraduate?: boolean
  /** 民族代码（GB 3304 两位数字，如 01 汉族） */
  ethnicity?: string
  /** 出生日期 YYYY-MM-DD */
  birthDate?: string
  /** 婚姻状况：未婚 / 已婚 */
  maritalStatus?: string
  /** 政治面貌：党员 / 预备党员 / 团员 / 群众 */
  politicalStatus?: string
  /** 户籍类型：农村户籍 / 城镇户籍 */
  householdType?: string
  isPovertyCounty?: boolean
  /** 户籍县行政区划代码（GB/T 2260 六位） */
  householdCountyCode?: string
  /** 学籍县行政区划代码（GB/T 2260 六位） */
  schoolCountyCode?: string
  /** 本地实际就读年限（0~12） */
  localStudyYears?: number
  guardianHouseholdSame?: boolean
  /** 高校专项报名审核状态：未报名 / 待审核 / 通过 / 不通过 */
  specialPlanSignupStatus?: string

  // ===== 考生画像与偏好（原 PDF 画像 15 项） =====
  gender?: string
  otherHealthConditions?: string
  /** 政审情况：合格 / 不合格 / 未政审 */
  politicalReviewStatus?: string
  personalityTraits?: string
  acceptGrassroot?: boolean
  acceptShiftWork?: boolean
  acceptNightWork?: boolean
  acceptBusinessTrip?: boolean
  acceptRelocation?: boolean
  interestDirection?: string
  rejectedIndustries?: string
  /** 学费承受度（元/年，0~500000） */
  tuitionAffordability?: number
  stayInProvince?: boolean
  familyResources?: string
  careerDevPath?: string
  rejectedDirection?: string

  // ===== AI 画像补充 =====
  intendedMajor?: string
  targetCity?: string
  /** 四年总预算（元，0~2000000） */
  budgetTotal?: number
  acceptAbroad?: boolean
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
  /** 政策性照顾加分（0~50，默认 0；查一分一段表用 score + policyBonus） */
  policyBonus?: number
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
  /** 政策性照顾加分（游客档案上行后按含加分总分口径算线差） */
  policyBonus?: number
  rank?: number
  subjectType?: string
  secondSubjectType?: string
  thirdSubjectType?: string
  batchLineScore?: number
  /** 教师代填场景：当前学生 ID（后端按 teacherId 校验归属，优先用该学生档案） */
  studentId?: string
}

/** 招生查询公共筛选参数（院校优先 / 专业优先共用）。 */
export interface AdmissionQueryFilters {
  batch: string
  universityName?: string
  /** 专业名称模糊查询：院校优先命中组内任一专业，专业优先命中当前明细行 */
  majorName?: string
  /** 所选专业目录 ID（雪花 ID 用 string 避免精度丢失），同字段内 OR，最多 100 个 */
  catalogMajorIds?: (number | string)[]
  /** 招生类型多选：同一字段内任一命中（OR），与其他条件 AND */
  planTypes?: string[]
  /** 院校所在地：省份多选，cities 为空数组表示整省 */
  locations?: AdmissionLocationFilter[]
  tags?: string[]
  famousUnion?: string[]
  nature?: string[]
  educationLevel?: string[]
  category?: string[]
  department?: string[]
  /** 学科评估等级（当前轮次），同字段内 OR，最多 9 个 */
  evaluationGrades?: string[]
  /** 年学费上下限（元/年，含），min <= max */
  minTuition?: number
  maxTuition?: number
  /** 必须学科：所列科目必须全部是专业组/明细明确要求必选的科目 */
  requiredSubjects?: string[]
  /** 排序；不传时后端默认 SAFETY_ASC */
  sort?: AdmissionGroupSortValue
  minSafetyLevel?: number
  maxSafetyLevel?: number
  page?: number
  size?: number
}

/**
 * 招生查询参数序列化：
 * - 普通数组使用重复 key（planTypes=A&planTypes=B），适配 Spring 绑定；
 * - locations 使用嵌套索引（locations[0].provinceName=浙江&locations[0].cities[0]=杭州）。
 */
function serializeAdmissionParams(params: Record<string, unknown>): string {
  const parts: string[] = []
  const add = (key: string, value: unknown) => {
    if (value === undefined || value === null || value === '') return
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return
    if (key === 'locations' && Array.isArray(value)) {
      value.forEach((raw, index) => {
        const loc = raw as AdmissionLocationFilter
        if (!loc?.provinceName) return
        add(`locations[${index}].provinceName`, loc.provinceName)
        if (Array.isArray(loc.cities) && loc.cities.length > 0) {
          loc.cities.forEach((city, cityIndex) => add(`locations[${index}].cities[${cityIndex}]`, city))
        }
      })
      return
    }
    if (Array.isArray(value)) {
      value.forEach((item) => add(key, item))
      return
    }
    add(key, value)
  })
  return parts.join('&')
}

const admissionRequestConfig = {
  paramsSerializer: (params: Record<string, unknown>) => serializeAdmissionParams(params),
}

export const getGroupPage = (
  params: AdmissionQueryFilters & GuestArchiveParams,
  signal?: AbortSignal
) => request.get<R<PageResult<AdmissionGroupVO>>>(`${ADMISSION_PREFIX}/group/page`, {
  params,
  signal,
  ...admissionRequestConfig,
})

/** 专业优先：每条结果为跨组招生的专业明细，沿用同一套筛选条件与排序。 */
export const getMajorSearchPage = (
  params: AdmissionQueryFilters & GuestArchiveParams,
  signal?: AbortSignal
) => request.get<R<PageResult<AdmissionMajorSearchVO>>>(`${ADMISSION_PREFIX}/major/search/page`, {
  params,
  signal,
  ...admissionRequestConfig,
})

/** 院校筛选动态选项（已发布院校的并集，公开接口）。 */
export const getUniversityFilterOptions = () =>
  request.get<R<UniversityFilterOptionsVO>>('/api/v1/app/university/filter-options')

/** 按当前高考档案动态返回可选「必须学科」选项。 */
export const getSubjectFilterOptions = (params: GuestArchiveParams) =>
  request.get<R<SubjectFilterOptionsVO>>(`${ADMISSION_PREFIX}/subject-filter-options`, { params })

/** 当前轮次实际存在的学科评估等级（不依赖档案）。 */
export const getSubjectEvaluationOptions = () =>
  request.get<R<SubjectEvaluationOptionsVO>>(`${ADMISSION_PREFIX}/subject-evaluation-options`)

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
    groupId: number | string
    majorName?: string
    majorCode?: string
    page?: number
    /** 后端 BasePageQueryDTO：10 ~ 100 */
    size?: number
  } & GuestArchiveParams,
  signal?: AbortSignal
) => request.get<R<PageResult<AdmissionMajorVO>>>(`${ADMISSION_PREFIX}/major/page`, { params, signal })

// 批量校验专业组是否仍存在于目录，返回仍有效的组 id 列表（已删除/禁用的不会返回）
export const checkGroupsExist = (ids: string[]) =>
  request.get<R<number[]>>(`${ADMISSION_PREFIX}/group/exists`, { params: { ids: ids.join(',') } })
