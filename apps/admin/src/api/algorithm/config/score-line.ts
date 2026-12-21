import request from '@haifeng/shared/utils/request'
import type { R, PageResult } from '@haifeng/shared'
import type {
  ScoreLineListVO,
  ScoreLineDetailVO,
  ScoreLineQueryDTO,
  ScoreLineAddDTO,
  ImportResultVO,
} from '@/types/algorithm/config'
import type { AxiosResponse } from 'axios'

const PREFIX = '/api/v1/admin/algorithm/config/score-line'

export const getScoreLinePage = (params: ScoreLineQueryDTO): Promise<AxiosResponse<R<PageResult<ScoreLineListVO>>>> =>
  request.get(`${PREFIX}/page`, { params })

export const getScoreLineDetail = (id: string): Promise<AxiosResponse<R<ScoreLineDetailVO>>> =>
  request.get(`${PREFIX}/${id}`)

export const addScoreLine = (data: ScoreLineAddDTO): Promise<AxiosResponse<R<string>>> =>
  request.post(PREFIX, data)

export const updateScoreLine = (id: string, data: ScoreLineAddDTO): Promise<AxiosResponse<R<void>>> =>
  request.put(`${PREFIX}/${id}`, data)

export const updateScoreLineStatus = (id: string, isDeleted: boolean): Promise<AxiosResponse<R<void>>> =>
  request.put(`${PREFIX}/${id}/status`, null, { params: { isDeleted } })

export const deleteScoreLine = (id: string): Promise<AxiosResponse<R<void>>> =>
  request.delete(`${PREFIX}/${id}`)

export const hardDeleteScoreLine = (id: string): Promise<AxiosResponse<R<void>>> =>
  request.delete(`${PREFIX}/${id}/hard`)

export const batchDeleteScoreLine = (ids: string[]): Promise<AxiosResponse<R<void>>> =>
  request.post(`${PREFIX}/batch-delete`, ids)

export const batchHardDeleteScoreLine = (ids: string[]): Promise<AxiosResponse<R<void>>> =>
  request.post(`${PREFIX}/batch-hard-delete`, ids)

export const importScoreLine = (file: File): Promise<AxiosResponse<R<ImportResultVO>>> => {
  const formData = new FormData()
  formData.append('file', file)
  return request.post(`${PREFIX}/import`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
