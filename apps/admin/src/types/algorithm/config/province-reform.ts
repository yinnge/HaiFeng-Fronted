import type { BasePageQuery } from '@haifeng/shared'

/** 选考科目池可选科目（浙江 7 选 3 多一门「技术」） */
export const ELECTIVE_SUBJECT_OPTIONS = ['物理', '化学', '生物', '政治', '历史', '地理', '技术'] as const

/** 未配置满分时的默认值（全国卷 750） */
export const DEFAULT_TOTAL_SCORE = 750

export interface ProvinceReformListVO {
  id: string
  province: string
  reformYear: number | null
  reformModel: string | null
  /** 高考总分满分（海南 900 / 上海 660 / 默认 750） */
  totalScore: number | null
  /** 单科成绩是否为标准分（海南） */
  scoreStandardized: boolean | null
  /** 3+3 选考科目池；null = 默认六科 */
  subjectPool: string[] | null
  isDeleted: boolean | null
}

export interface ProvinceReformDetailVO {
  id: string
  province: string
  reformYear: number | null
  reformModel: string | null
  totalScore: number | null
  scoreStandardized: boolean | null
  subjectPool: string[] | null
  createdAt: string
}

export interface ProvinceReformQueryDTO extends BasePageQuery {
  isDeleted?: boolean | null
}

export interface ProvinceReformAddDTO {
  province: string
  reformYear?: number | null
  reformModel?: string | null
  /** 满分；不传：新增默认 750、修改保持原值 */
  totalScore?: number | null
  /** 单科为标准分；不传：新增默认 false、修改保持原值 */
  scoreStandardized?: boolean
  /** 科目池；不传保持原值，传空数组恢复默认六科 */
  subjectPool?: string[] | null
}

export interface ProvinceReformUpdateDTO extends ProvinceReformAddDTO {
}

export interface ProvinceReformBatchStatusDTO {
  ids: string[]
  isDeleted: boolean
}
