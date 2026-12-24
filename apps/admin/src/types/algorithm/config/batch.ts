import type { BasePageQuery } from '@haifeng/shared'

export interface GaokaoBatchListVO {
  id: string
  province: string
  year: number
  batchName: string
  eligibilityLineType: string
  isDeleted: boolean
}

export interface GaokaoBatchDetailVO {
  id: string
  province: string
  year: number
  batchName: string
  eligibilityLineType: string
  isDeleted: boolean
  createdAt: string
  updatedAt: string | null
}

export interface GaokaoBatchQueryDTO extends BasePageQuery {
  province?: string
  year?: number
  batchName?: string
  eligibilityLineType?: string
  isDeleted?: boolean | null
}

export interface GaokaoBatchAddDTO {
  province: string
  year: number
  batchName: string
  eligibilityLineType: string
}
