import request from '@haifeng/shared/utils/request'
import type { R, PageResult } from '@haifeng/shared'
import type {
  PlanTypeDictListVO,
  PlanTypeDictAddDTO,
  PlanTypeDictQueryDTO,
} from '@/types/algorithm/admission'
import type { AxiosResponse } from 'axios'

const PREFIX = '/api/v1/admin/algorithm/admission/plan-type'

export const getPlanTypePage = (params: PlanTypeDictQueryDTO): Promise<AxiosResponse<R<PageResult<PlanTypeDictListVO>>>> =>
  request.get(`${PREFIX}/page`, { params })

export const getPlanTypeOptions = (): Promise<AxiosResponse<R<PlanTypeDictListVO[]>>> =>
  request.get(`${PREFIX}/options`)

export const getPlanTypeDetail = (id: string): Promise<AxiosResponse<R<PlanTypeDictListVO>>> =>
  request.get(`${PREFIX}/${id}`)

export const addPlanType = (data: PlanTypeDictAddDTO): Promise<AxiosResponse<R<void>>> =>
  request.post(PREFIX, data)

export const updatePlanType = (id: string, data: PlanTypeDictAddDTO): Promise<AxiosResponse<R<void>>> =>
  request.put(`${PREFIX}/${id}`, data)

export const togglePlanTypeStatus = (id: string): Promise<AxiosResponse<R<void>>> =>
  request.put(`${PREFIX}/${id}/toggle`)

export const deletePlanType = (id: string): Promise<AxiosResponse<R<void>>> =>
  request.delete(`${PREFIX}/${id}`)
