import request from '@haifeng/shared/utils/request'
import type { R, PageResult } from '@haifeng/shared'
import type {
  GaokaoBatchListVO,
  GaokaoBatchDetailVO,
  GaokaoBatchQueryDTO,
  GaokaoBatchAddDTO,
  ImportResultVO,
} from '@/types/algorithm/config'
import type { AxiosResponse } from 'axios'

const PREFIX = '/api/v1/admin/algorithm/config/batch'

export const getBatchPage = (params: GaokaoBatchQueryDTO): Promise<AxiosResponse<R<PageResult<GaokaoBatchListVO>>>> =>
  request.get(`${PREFIX}/page`, { params })

export const getBatchDetail = (id: string): Promise<AxiosResponse<R<GaokaoBatchDetailVO>>> =>
  request.get(`${PREFIX}/${id}`)

export const addBatch = (data: GaokaoBatchAddDTO): Promise<AxiosResponse<R<string>>> =>
  request.post(PREFIX, data)

export const updateBatch = (id: string, data: GaokaoBatchAddDTO): Promise<AxiosResponse<R<void>>> =>
  request.put(`${PREFIX}/${id}`, data)

export const updateBatchStatus = (id: string, isDeleted: boolean): Promise<AxiosResponse<R<void>>> =>
  request.put(`${PREFIX}/${id}/status`, null, { params: { isDeleted } })

export const deleteBatch = (id: string): Promise<AxiosResponse<R<void>>> =>
  request.delete(`${PREFIX}/${id}`)

export const hardDeleteBatch = (id: string): Promise<AxiosResponse<R<void>>> =>
  request.delete(`${PREFIX}/${id}/hard`)

export const batchDeleteBatch = (ids: string[]): Promise<AxiosResponse<R<void>>> =>
  request.post(`${PREFIX}/batch-delete`, ids)

export const batchHardDeleteBatch = (ids: string[]): Promise<AxiosResponse<R<void>>> =>
  request.post(`${PREFIX}/batch-hard-delete`, ids)

export const importBatch = (file: File): Promise<AxiosResponse<R<ImportResultVO>>> => {
  const formData = new FormData()
  formData.append('file', file)
  return request.post(`${PREFIX}/import`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
