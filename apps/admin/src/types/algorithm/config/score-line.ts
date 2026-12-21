import type { BasePageQuery } from '@haifeng/shared'

export interface ScoreLineListVO {
  id: string
  province: string
  year: number
  subjectType: string
  lineType: string
  score: number
  rankLine: number | null
  caliber: string | null
  isDeleted: boolean
}

export interface ScoreLineDetailVO {
  id: string
  province: string
  year: number
  subjectType: string
  lineType: string
  score: number
  rankLine: number | null
  caliber: string | null
  isDeleted: boolean
  createdAt: string
  updatedAt: string | null
}

export interface ScoreLineQueryDTO extends BasePageQuery {
  province?: string
  year?: number
  subjectType?: string
  lineType?: string
  score?: number
  rankLine?: number
  caliber?: string
  isDeleted?: boolean | null
}

export interface ScoreLineAddDTO {
  province: string
  year: number
  subjectType: string
  lineType: string
  score: number
  rankLine?: number | null
  caliber?: string | null
}
