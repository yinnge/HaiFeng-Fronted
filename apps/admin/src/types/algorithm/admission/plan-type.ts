export interface PlanTypeDictListVO {
  id: string
  planType: string
  sortOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface PlanTypeDictAddDTO {
  planType: string
  sortOrder?: number
  isActive?: boolean
}

export interface PlanTypeDictQueryDTO {
  page: number
  size: number
  planType?: string
  isActive?: boolean
}
