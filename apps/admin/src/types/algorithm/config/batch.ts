import type { BasePageQuery } from '@haifeng/shared'

export interface GaokaoBatchListVO {
  id: string
  province: string
  year: number
  batchCode: string
  stage: string | null
  batchName: string
  volunteerMode: string
  groupCount: number | null
  eligibilityLineType: string
  sortNo: number | null
  isDeleted: boolean
}

export interface GaokaoBatchDetailVO {
  id: string
  province: string
  year: number
  batchCode: string
  stage: string | null
  batchName: string
  volunteerMode: string
  groupCount: number | null
  eligibilityLineType: string
  sortNo: number | null
  isDeleted: boolean
  createdAt: string
  updatedAt: string | null
}

export interface GaokaoBatchQueryDTO extends BasePageQuery {
  province?: string
  year?: number
  batchCode?: string
  stage?: string
  batchName?: string
  volunteerMode?: string
  eligibilityLineType?: string
  isDeleted?: boolean | null
}

export interface GaokaoBatchAddDTO {
  province: string
  year: number
  batchCode: string
  stage?: string | null
  batchName: string
  volunteerMode: string
  groupCount?: number | null
  eligibilityLineType: string
  sortNo?: number | null
}
