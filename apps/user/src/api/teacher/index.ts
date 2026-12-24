// apps/user/src/api/teacher/index.ts
// 教师代填志愿：学生管理 + 学生志愿表接口（对齐后端 controller/algorithm/teacher）
import request from '@haifeng/shared/utils/request'
import type { R, PageResult } from '@haifeng/shared/types/api'
import type { GaokaoArchiveForm, GaokaoArchiveVO } from '@/api/gaokao'
import type {
  WishPlanAddMajorsDTO,
  WishPlanExportFileVO,
  WishPlanGroupVO,
  WishPlanListVO,
  WishPlanMajorVO,
} from '@/api/wish-plan'

const PREFIX = '/api/v1/app/teacher/students'

// ========== 类型定义 ==========

/** 学生列表摘要（TeacherStudentListVO） */
export interface TeacherStudentListVO {
  id: string
  name: string
  gaokaoProvince: string
  gaokaoYear: number
  score: number
  subjectType: string
  hasArchive: boolean
  hasPlan: boolean
}

/** 学生完整档案（TeacherStudentVO = name + 高考档案） */
export interface TeacherStudentVO extends GaokaoArchiveVO {
  id: string
  name: string
}

/** 创建学生（name + 高考档案） */
export interface TeacherStudentAddDTO extends GaokaoArchiveForm {
  name: string
}

/** 更新学生（可选改名 + 高考档案） */
export interface TeacherStudentUpdateDTO extends GaokaoArchiveForm {
  name?: string
}

/** 学生列表查询参数（BasePageQueryDTO: size 10~100） */
export interface TeacherStudentQueryDTO {
  page: number
  size: number
  name?: string
}

/** 已选专业组回显项（TeacherSelectionMapVO） */
export interface TeacherSelectionMapVO {
  groupId: number
  groupName: string
  majorCodes: string[]
}

/** 加专业请求（复用后端 WishPlanAddMajorsDTO） */
export type TeacherAddMajorsDTO = WishPlanAddMajorsDTO

// ========== 学生管理接口 ==========

/** 创建学生（姓名 + 完整高考档案） */
export const createStudent = (data: TeacherStudentAddDTO) =>
  request.post<R<string>>(PREFIX, data)

/** 学生列表（分页 + 可选姓名模糊） */
export const getStudentPage = (params: TeacherStudentQueryDTO) =>
  request.get<R<PageResult<TeacherStudentListVO>>>(PREFIX, { params })

/** 学生详情（姓名 + 档案） */
export const getStudentDetail = (studentId: string) =>
  request.get<R<TeacherStudentVO>>(`${PREFIX}/${studentId}`)

/** 更新档案 / 改名 */
export const updateStudent = (studentId: string, data: TeacherStudentUpdateDTO) =>
  request.put<R<void>>(`${PREFIX}/${studentId}`, data)

/** 物理删除学生，并连带清空其志愿表 */
export const deleteStudent = (studentId: string) =>
  request.delete<R<void>>(`${PREFIX}/${studentId}`)

// ========== 学生志愿表接口 ==========

/** 给学生添加专业到志愿表（以学生档案计算安全系数） */
export const addStudentMajors = (studentId: string, data: TeacherAddMajorsDTO) =>
  request.post<R<WishPlanListVO>>(`${PREFIX}/${studentId}/majors`, data)

/** 学生已选专业集合（回显选中态，后端快照为唯一事实源） */
export const getStudentSelectionMap = (studentId: string) =>
  request.get<R<TeacherSelectionMapVO[]>>(`${PREFIX}/${studentId}/selection-map`)

/** 重新填报：清空学生已选专业（档案保留） */
export const refillStudent = (studentId: string) =>
  request.post<R<void>>(`${PREFIX}/${studentId}/refill`)

/** 分页查询学生志愿表的专业组 */
export const getStudentPlanGroups = (
  studentId: string,
  params?: { page?: number; size?: number }
) => request.get<R<PageResult<WishPlanGroupVO>>>(`${PREFIX}/${studentId}/plan/groups`, { params })

/** 分页查询学生志愿表某专业组的专业明细 */
export const getStudentPlanGroupMajors = (
  studentId: string,
  groupSnapshotId: string,
  params?: { page?: number; size?: number }
) => request.get<R<PageResult<WishPlanMajorVO>>>(
  `${PREFIX}/${studentId}/plan/groups/${groupSnapshotId}/majors`,
  { params }
)

/** 生成学生志愿表导出文件（VIP） */
export const generateStudentExport = (studentId: string, planId: string) =>
  request.post<R<WishPlanExportFileVO>>(`${PREFIX}/${studentId}/export/generate`, null, {
    params: { planId },
  })

/** 下载学生志愿表导出文件（VIP） */
export const downloadStudentExport = (studentId: string, planId: string, file: string) =>
  request.get(`${PREFIX}/${studentId}/export/download`, {
    params: { planId, file },
    responseType: 'blob',
    // 覆盖实例级 jsonBigParser transformResponse，避免二进制 xlsx 被 JSON 解析损坏
    transformResponse: [(data: any) => data],
  })
