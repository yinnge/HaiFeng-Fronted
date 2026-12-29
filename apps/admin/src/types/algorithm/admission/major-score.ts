export interface AdmissionMajorScoreListVO {
  id: string
  groupId: string
  /** 所属专业组的大学名（联表带出，不持久化） */
  universityName?: string | null
  majorCode: string
  majorName: string
  educationLevel: string | null
  /** 选科要求（由专业明细维护，专业组取并集展示） */
  subjects: string[]
  requirementType: string
  history: Array<{
    year: number
    enrollmentCount: number | null
    admissionCount: number | null
    minScore: number | null
    minRank: number | null
    avgScore: number | null
    avgRank: number | null
    maxScore: number | null
    maxRank: number | null
  }>
  isDeleted: boolean
}

export interface AdmissionMajorScoreDetailVO {
  id: string
  groupId: string
  majorId: string | null
  majorCode: string
  majorName: string
  educationLevel: string | null
  duration: string | null
  /** 学费（人民币元/年，非负整数；null 表示未提供） */
  tuition: number | null
  description: string | null
  subjects: string[]
  requirementType: string
  history: Array<{
    year: number
    enrollmentCount: number | null
    admissionCount: number | null
    minScore: number | null
    minRank: number | null
    avgScore: number | null
    avgRank: number | null
    maxScore: number | null
    maxRank: number | null
  }>
  constraints: string[]
  isDeleted: boolean
  createdAt: string
  updatedAt: string
}

export interface AdmissionMajorScoreQueryDTO {
  page: number
  size: number
  groupId?: number
  universityName?: string
  majorCode?: string
  majorName?: string
  educationLevel?: string
  requirementType?: string
  isDeleted?: boolean
}

export interface ScoreHistoryItem {
  year: number
  enrollmentCount: number | null
  admissionCount: number | null
  minScore: number | null
  minRank: number | null
  avgScore: number | null
  avgRank: number | null
  maxScore: number | null
  maxRank: number | null
}

export interface AdmissionMajorScoreAddDTO {
  groupId: string
  year: number | null
  majorId?: number
  majorCode: string
  majorName: string
  educationLevel?: string
  duration?: string
  /** 学费（人民币元/年，非负整数；不填时省略，0 表示免学费） */
  tuition?: number | null
  description?: string
  subjects?: string[]
  requirementType?: string
  admissionCount?: number
  /** 计划招生人数（区别于实际录取人数 admissionCount） */
  enrollmentCount?: number
  minScore?: number
  minRank?: number
  avgScore?: number
  avgRank?: number
  maxScore?: number
  maxRank?: number
  constraints?: string[]
  /** 多年度分数数组（优先于平铺分数字段），新增整体写入 / 修改整体替换 */
  history?: ScoreHistoryItem[]
}

export interface AdmissionMajorScoreUpdateDTO extends AdmissionMajorScoreAddDTO {}
