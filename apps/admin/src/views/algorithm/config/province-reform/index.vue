<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import {
  getProvinceReformPage,
  getProvinceReformDetail,
  addProvinceReform,
  updateProvinceReform,
  updateProvinceReformStatus,
  batchUpdateProvinceReformStatus,
} from '@/api/algorithm/config/province-reform'
import type {
  ProvinceReformListVO,
  ProvinceReformDetailVO,
  ProvinceReformQueryDTO,
  ProvinceReformAddDTO,
} from '@/types/algorithm/config'
import { ELECTIVE_SUBJECT_OPTIONS, DEFAULT_TOTAL_SCORE } from '@/types/algorithm/config'
import type { AxiosResponse } from 'axios'
import type { R } from '@haifeng/shared'

const loading = ref(false)
const tableData = ref<ProvinceReformListVO[]>([])
const total = ref(0)
const selectedIds = ref<string[]>([])

const provinceOptions = [
  '北京','天津','河北','山西','内蒙古','辽宁','吉林','黑龙江','上海','江苏',
  '浙江','安徽','福建','江西','山东','河南','湖北','湖南','广东','广西',
  '海南','重庆','四川','贵州','云南','西藏','陕西','甘肃','青海','宁夏','新疆',
]
const reformModelOptions = ['3+3', '3+1+2', '传统文理']

const queryParams = reactive<ProvinceReformQueryDTO>({
  page: 1,
  size: 10,
  isDeleted: null,
})

const dialogVisible = ref(false)
const dialogMode = ref<'detail' | 'add' | 'edit'>('detail')
const dialogTitle = ref('')
const formLoading = ref(false)
const currentId = ref<string | null>(null)
const detailData = ref<ProvinceReformDetailVO | null>(null)

const formData = reactive<ProvinceReformAddDTO>({
  province: '',
  reformYear: null,
  reformModel: null,
  totalScore: DEFAULT_TOTAL_SCORE,
  scoreStandardized: false,
  subjectPool: [],
})

const fetchData = async () => {
  loading.value = true
  try {
    const res = await getProvinceReformPage({ page: queryParams.page, size: queryParams.size, isDeleted: queryParams.isDeleted })
    if (res.data.code === 200) {
      tableData.value = res.data.data.records
      total.value = res.data.data.total
    } else {
      ElMessage.error(res.data.msg || '获取列表失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '获取列表失败')
  } finally {
    loading.value = false
  }
}

const handlePageChange = (page: number) => {
  queryParams.page = page
  fetchData()
}

const handleSizeChange = (size: number) => {
  queryParams.size = size
  queryParams.page = 1
  fetchData()
}

const handleSelectionChange = (selection: ProvinceReformListVO[]) => {
  selectedIds.value = selection.map((item) => item.id)
}

const resetFormData = () => {
  formData.province = ''
  formData.reformYear = null
  formData.reformModel = null
  formData.totalScore = DEFAULT_TOTAL_SCORE
  formData.scoreStandardized = false
  formData.subjectPool = []
}

/** 科目池展示：空 = 默认六科 */
const formatSubjectPool = (pool: string[] | null | undefined) =>
  pool && pool.length > 0 ? pool.join('、') : '默认六科'

const openDialog = async (mode: 'detail' | 'add' | 'edit', id?: string) => {
  dialogMode.value = mode
  currentId.value = id || null

  if (mode === 'add') {
    dialogTitle.value = '新增省份配置'
    resetFormData()
    detailData.value = null
  } else if ((mode === 'edit' || mode === 'detail') && id) {
    formLoading.value = true
    try {
      const res = await getProvinceReformDetail(id)
      if (res.data.code === 200) {
        const d = res.data.data
        if (mode === 'edit') {
          dialogTitle.value = '修改省份配置'
          formData.province = d.province
          formData.reformYear = d.reformYear
          formData.reformModel = d.reformModel
          formData.totalScore = d.totalScore ?? DEFAULT_TOTAL_SCORE
          formData.scoreStandardized = d.scoreStandardized === true
          formData.subjectPool = d.subjectPool ? [...d.subjectPool] : []
        } else {
          dialogTitle.value = '省份配置详情'
          detailData.value = d
        }
      }
    } catch (e: any) {
      ElMessage.error(e?.response?.data?.msg || e?.message || '获取详情失败')
    } finally {
      formLoading.value = false
    }
  }

  dialogVisible.value = true
}

const handleSubmit = async () => {
  if (!formData.province) {
    ElMessage.warning('请填写省份')
    return
  }
  const pool = formData.subjectPool || []
  if (pool.length > 0 && pool.length < 3) {
    ElMessage.warning('选考科目池至少选择 3 门，或清空以使用默认六科')
    return
  }

  // 弹窗打开时已从详情完整回填，这里三项都显式提交；科目池空数组 = 恢复默认六科
  const payload: ProvinceReformAddDTO = {
    province: formData.province,
    reformYear: formData.reformYear || null,
    reformModel: formData.reformModel || null,
    totalScore: formData.totalScore || DEFAULT_TOTAL_SCORE,
    scoreStandardized: formData.scoreStandardized === true,
    subjectPool: pool,
  }

  try {
    let res: any
    if (dialogMode.value === 'add') {
      res = await addProvinceReform(payload)
    } else if (dialogMode.value === 'edit' && currentId.value) {
      res = await updateProvinceReform(currentId.value, payload)
    } else {
      return
    }

    if (res.data.code === 200) {
      ElMessage.success(dialogMode.value === 'add' ? '新增成功' : '修改成功')
      dialogVisible.value = false
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch (err: any) {
    ElMessage.error(err?.message || '操作失败')
  }
}

const handleToggleStatus = async (row: ProvinceReformListVO) => {
  const isCurrentlyDisabled = row.isDeleted === true
  const newStatus = !isCurrentlyDisabled
  const actionText = newStatus ? '禁用' : '启用'
  try {
    await ElMessageBox.confirm(`确定要${actionText}该记录吗？`, '提示')
    const res = await updateProvinceReformStatus(row.id, newStatus)
    if (res.data.code === 200) {
      ElMessage.success(`${actionText}成功`)
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch {
    // cancel
  }
}

const handleBatchStatus = async (isDeleted: boolean) => {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请先选择要操作的记录')
    return
  }
  const actionText = isDeleted ? '禁用' : '启用'
  try {
    await ElMessageBox.confirm(`确定要批量${actionText}选中的 ${selectedIds.value.length} 条记录吗？`, '提示')
    const res = await batchUpdateProvinceReformStatus({ ids: selectedIds.value, isDeleted })
    if (res.data.code === 200) {
      ElMessage.success(`批量${actionText}成功`)
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch {
    // cancel
  }
}

const handleFilter = () => {
  queryParams.page = 1
  fetchData()
}

const formatReformModel = (model: string | null) => {
  if (!model) return '未改革'
  return model
}

const tableRowClassName = ({ row }: { row: ProvinceReformListVO }) => {
  if (row.isDeleted === true) {
    return 'disabled-row'
  }
  return ''
}

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="page-wrap">
    <!-- 水印 -->
    <div class="watermark-left"><img src="@/assets/images/logo-main.png" alt="" /></div>
    <div class="watermark-right"><img src="@/assets/images/logo-main.png" alt="" /></div>

    <!-- 页面标题 -->
    <div class="page-header">
      <div class="page-title">省份改革配置管理</div>
      <div class="page-subtitle">管理各省份高考改革模式与年份配置</div>
    </div>

    <!-- 筛选栏 -->
    <div class="filter-card">
      <div class="filter-body">
        <span class="pill-label">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/>
            <line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>
            <line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/>
            <line x1="17" y1="16" x2="23" y2="16"/>
          </svg>
          状态
        </span>
        <el-select v-model="queryParams.isDeleted" placeholder="全部" clearable style="width: 130px;" @change="handleFilter">
          <el-option label="全部" :value="null as any" />
          <el-option label="启用" :value="false" />
          <el-option label="禁用" :value="true" />
        </el-select>
      </div>
    </div>

    <!-- 操作栏 -->
    <div class="action-bar">
      <button type="button" class="add-btn" @click="openDialog('add')">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"/>
          <line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        新增
      </button>
      <button type="button" class="batch-disable-btn" :disabled="selectedIds.length === 0" @click="handleBatchStatus(true)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
        </svg>
        批量禁用
      </button>
      <button type="button" class="batch-enable-btn" :disabled="selectedIds.length === 0" @click="handleBatchStatus(false)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
          <polyline points="22 4 12 14.01 9 11.01"/>
        </svg>
        批量启用
      </button>
      <div class="action-bar-spacer" />
      <button type="button" class="refresh-btn" @click="fetchData">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="23 4 23 10 17 10"/>
          <polyline points="1 20 1 14 7 14"/>
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
        </svg>
        刷新
      </button>
    </div>

    <!-- 表格卡片 -->
    <div class="table-card">
      <div class="custom-table">
        <el-table :data="tableData" v-loading="loading" stripe @selection-change="handleSelectionChange" :row-class-name="tableRowClassName">
          <el-table-column type="selection" width="50" />
          <el-table-column prop="province" label="省份" min-width="120" />
          <el-table-column label="改革年份" min-width="120">
            <template #default="{ row }">
              <span class="code-text">{{ row.reformYear ?? '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="改革模式" min-width="150">
            <template #default="{ row }">
              <span v-if="row.reformModel" class="status-tag status-on">{{ row.reformModel }}</span>
              <span v-else class="desc-text">传统文理</span>
            </template>
          </el-table-column>
          <el-table-column label="满分" min-width="90" align="center">
            <template #default="{ row }">
              <span class="code-text">{{ row.totalScore ?? DEFAULT_TOTAL_SCORE }}</span>
            </template>
          </el-table-column>
          <el-table-column label="单科标准分" min-width="100" align="center">
            <template #default="{ row }">
              <span v-if="row.scoreStandardized" class="status-tag status-on">是</span>
              <span v-else class="desc-text">否</span>
            </template>
          </el-table-column>
          <el-table-column label="选考科目池" min-width="200">
            <template #default="{ row }">
              <span :class="row.subjectPool && row.subjectPool.length ? '' : 'desc-text'">
                {{ formatSubjectPool(row.subjectPool) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <span v-if="row.isDeleted === true" class="status-tag status-off">禁用</span>
              <span v-else class="status-tag status-on">启用</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="220" align="center" fixed="right">
            <template #default="{ row }">
              <div class="action-group">
                <button type="button" class="action-btn action-detail" @click="openDialog('detail', row.id)">详情</button>
                <button type="button" class="action-btn action-edit" @click="openDialog('edit', row.id)">修改</button>
                <button
                  type="button"
                  :class="['action-btn', row.isDeleted === true ? 'action-enable' : 'action-disable']"
                  @click="handleToggleStatus(row)"
                >
                  {{ row.isDeleted === true ? '启用' : '禁用' }}
                </button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="custom-pagination">
        <el-pagination
          v-model:current-page="queryParams.page"
          v-model:page-size="queryParams.size"
          :page-sizes="[10, 20, 30, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next"
          @current-change="handlePageChange"
          @size-change="handleSizeChange"
        />
      </div>
    </div>

    <!-- 弹窗 -->
    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="600px" :close-on-click-modal="false" class="uni-dialog">
      <div v-loading="formLoading">
        <template v-if="dialogMode === 'detail' && detailData">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="ID" :span="2">{{ detailData.id }}</el-descriptions-item>
            <el-descriptions-item label="省份">{{ detailData.province }}</el-descriptions-item>
            <el-descriptions-item label="改革年份">{{ detailData.reformYear ?? '尚未改革' }}</el-descriptions-item>
            <el-descriptions-item label="改革模式" :span="2">{{ formatReformModel(detailData.reformModel) }}</el-descriptions-item>
            <el-descriptions-item label="高考满分">{{ detailData.totalScore ?? DEFAULT_TOTAL_SCORE }}</el-descriptions-item>
            <el-descriptions-item label="单科标准分">{{ detailData.scoreStandardized ? '是（单科 60–300，单科约束不生效）' : '否' }}</el-descriptions-item>
            <el-descriptions-item label="选考科目池" :span="2">{{ formatSubjectPool(detailData.subjectPool) }}</el-descriptions-item>
            <el-descriptions-item label="创建时间" :span="2">{{ detailData.createdAt }}</el-descriptions-item>
          </el-descriptions>
        </template>

        <template v-if="dialogMode !== 'detail'">
          <el-form :model="formData" label-width="100px" class="dialog-form">
            <el-form-item label="省份" required>
              <el-select v-model="formData.province" placeholder="请选择省份" filterable style="width: 100%;">
                <el-option v-for="p in provinceOptions" :key="p" :label="p" :value="p" />
              </el-select>
            </el-form-item>
            <el-form-item label="改革年份">
              <el-input-number v-model="formData.reformYear" :min="2000" :max="2100" :step="1" controls-position="right" style="width: 100%;" placeholder="选填" />
            </el-form-item>
            <el-form-item label="改革模式">
              <el-select v-model="formData.reformModel" placeholder="请选择（选填）" clearable style="width: 100%;">
                <el-option v-for="m in reformModelOptions" :key="m" :label="m" :value="m" />
              </el-select>
            </el-form-item>
            <el-form-item label="高考满分">
              <el-input-number v-model="formData.totalScore" :min="100" :max="1000" :step="10" controls-position="right" style="width: 100%;" />
              <div class="form-tip">海南 900（标准分）、上海 660，其余 750。仅用于输入校验，不参与安全系数计算</div>
            </el-form-item>
            <el-form-item label="单科标准分">
              <el-switch v-model="formData.scoreStandardized" />
              <div class="form-tip">海南开启：单科按 60–300 校验，引用单科成绩的约束一律不生效</div>
            </el-form-item>
            <el-form-item label="选考科目池">
              <el-select v-model="formData.subjectPool" multiple clearable placeholder="不选 = 默认六科" style="width: 100%;">
                <el-option v-for="s in ELECTIVE_SUBJECT_OPTIONS" :key="s" :label="s" :value="s" />
              </el-select>
              <div class="form-tip">仅 3+3 省份生效；浙江为 7 选 3（含技术）。至少 3 门，清空恢复默认六科</div>
            </el-form-item>
          </el-form>
        </template>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <button type="button" class="exit-btn" @click="dialogVisible = false">
            {{ dialogMode === 'detail' ? '关闭' : '取消' }}
          </button>
          <button v-if="dialogMode !== 'detail'" type="button" class="save-btn" @click="handleSubmit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
              <polyline points="17 21 17 13 7 13 7 21"/>
              <polyline points="7 3 7 8 15 8"/>
            </svg>
            确定
          </button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-wrap {
  background: linear-gradient(180deg, rgba(255, 247, 237, 0.5) 0%, #fff 100%);
  min-height: calc(100vh - 60px);
  padding: 24px;
  position: relative;
  overflow: hidden;
}

/* 水印 */
.watermark-left,
.watermark-right {
  position: absolute;
  opacity: 0.05;
  pointer-events: none;
  z-index: 0;
}
.watermark-left {
  top: -60px;
  right: 40px;
  transform: rotate(18deg);
}
.watermark-right {
  bottom: -40px;
  left: 30px;
  transform: rotate(-12deg);
}
.watermark-left img,
.watermark-right img {
  width: 180px;
  height: auto;
}

/* 页面标题 */
.page-header {
  position: relative;
  z-index: 1;
  margin-bottom: 24px;
}
/* 筛选栏 */
.filter-card {
  position: relative;
  z-index: 1;
  background: #fff;
  border-radius: 12px;
  padding: 16px 24px;
  margin-bottom: 20px;
  border: 1px solid rgba(249, 115, 22, 0.1);
  border-top: 3px solid #F97316;
  border-bottom: 3px solid #FB923C;
  transition: all 0.3s ease;
}
.filter-card:hover {
  box-shadow: 0 4px 16px rgba(249, 115, 22, 0.08);
}
.filter-body {
  display: flex;
  align-items: center;
  gap: 12px;
}
.filter-body :deep(.el-select .el-select__wrapper) {
  border-radius: 8px;
  transition: all 0.25s ease;
}
.filter-body :deep(.el-select .el-select__wrapper:hover) {
  box-shadow: 0 0 0 1px rgba(249, 115, 22, 0.3) inset;
}
.filter-body :deep(.el-select .el-select__wrapper.is-focused) {
  box-shadow: 0 0 0 1px #F97316 inset;
}

.pill-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 14px;
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.page-title {
  font-size: 22px;
  font-weight: 700;
  color: #1f2937;
  margin-bottom: 4px;
}
.page-subtitle {
  font-size: 13px;
  color: #9ca3af;
}

/* 操作栏 */
.action-bar {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}
.action-bar-spacer {
  flex: 1;
}

.add-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 20px;
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
  border: none;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3);
  white-space: nowrap;
}
.add-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(249, 115, 22, 0.4);
}
.add-btn:active {
  transform: translateY(0);
}

.batch-disable-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 20px;
  background: linear-gradient(135deg, #EF4444, #F87171);
  color: #fff;
  border: none;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.3);
  white-space: nowrap;
}
.batch-disable-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.4);
}
.batch-disable-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.batch-enable-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 20px;
  background: linear-gradient(135deg, #10b981, #34d399);
  color: #fff;
  border: none;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  box-shadow: 0 2px 8px rgba(16, 185, 129, 0.3);
  white-space: nowrap;
}
.batch-enable-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
}
.batch-enable-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 20px;
  background: #fff;
  color: #6b7280;
  border: 1px solid #d1d5db;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.25s ease;
  white-space: nowrap;
}
.refresh-btn:hover {
  color: #374151;
  border-color: #9ca3af;
  background: #f9fafb;
}

/* 表格卡片 */
.table-card {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  border: 1px solid rgba(249, 115, 22, 0.1);
  border-top: 3px solid #F97316;
  border-bottom: 3px solid #FB923C;
  transition: all 0.3s ease;
}
.table-card:hover {
  box-shadow: 0 4px 16px rgba(249, 115, 22, 0.08);
}

.custom-table :deep(.el-table) {
  --el-table-border-color: #f3f4f6;
  --el-table-header-bg-color: transparent;
  border-radius: 8px;
  overflow: hidden;
}

.custom-table :deep(.el-table__header th) {
  background: linear-gradient(180deg, #fff7ed, #ffedd5) !important;
  color: #1f2937 !important;
  font-weight: 600;
  font-size: 14px;
  border-bottom: 2px solid #F97316 !important;
  padding: 14px 0;
}

.custom-table :deep(.el-table__header th .cell) {
  color: #1f2937;
}

.custom-table :deep(.el-table__body tr) {
  transition: background-color 0.2s ease;
}

.custom-table :deep(.el-table__body tr:hover > td) {
  background: linear-gradient(90deg, rgba(249, 115, 22, 0.03), rgba(251, 146, 60, 0.07)) !important;
}

.custom-table :deep(.el-table__body td) {
  border-bottom: 1px solid #f3f4f6;
  padding: 12px 0;
}

.custom-table :deep(.el-table--striped .el-table__body tr.el-table__row--striped td) {
  background: rgba(255, 247, 237, 0.3);
}

.custom-table :deep(.el-table__empty-block) {
  min-height: 200px;
}

.code-text {
  font-family: 'SF Mono', 'Consolas', 'Liberation Mono', monospace;
  font-size: 13px;
  color: #6b7280;
}

.desc-text {
  font-size: 13px;
  color: #9ca3af;
}

/* 状态标签 */
.status-tag {
  display: inline-flex;
  align-items: center;
  padding: 3px 12px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
}
.status-on {
  background: linear-gradient(135deg, #10b981, #34d399);
  color: #fff;
}
.status-off {
  background: #f3f4f6;
  color: #6b7280;
  border: 1px solid #e5e7eb;
}

/* 操作按钮组 */
.action-group {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  padding: 3px 12px;
  border: none;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.action-detail {
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
}
.action-detail:hover {
  box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3);
  transform: translateY(-1px);
}

.action-edit {
  background: linear-gradient(135deg, #3B82F6, #60A5FA);
  color: #fff;
}
.action-edit:hover {
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
  transform: translateY(-1px);
}

.action-disable {
  background: linear-gradient(135deg, #ef4444, #f87171);
  color: #fff;
}
.action-disable:hover {
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.3);
  transform: translateY(-1px);
}

.action-enable {
  background: linear-gradient(135deg, #10b981, #34d399);
  color: #fff;
}
.action-enable:hover {
  box-shadow: 0 2px 8px rgba(16, 185, 129, 0.3);
  transform: translateY(-1px);
}

/* 分页 */
.custom-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #f3f4f6;
}

.custom-pagination :deep(.el-pagination) {
  --el-pagination-hover-color: #F97316;
}

.custom-pagination :deep(.el-pager li) {
  border-radius: 8px;
  transition: all 0.2s ease;
  font-weight: 500;
}

.custom-pagination :deep(.el-pager li:hover) {
  color: #F97316;
}

.custom-pagination :deep(.el-pager li.is-active) {
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
}

.custom-pagination :deep(.el-pagination__sizes .el-select .el-select__wrapper) {
  border-radius: 8px;
}

.custom-pagination :deep(.el-pagination__sizes .el-select .el-select__wrapper:hover) {
  box-shadow: 0 0 0 1px rgba(249, 115, 22, 0.3) inset;
}

.custom-pagination :deep(.el-pagination__sizes .el-select .el-select__wrapper.is-focused) {
  box-shadow: 0 0 0 1px #F97316 inset;
}

.custom-pagination :deep(.btn-prev),
.custom-pagination :deep(.btn-next) {
  border-radius: 8px;
}

.custom-pagination :deep(.btn-prev:hover),
.custom-pagination :deep(.btn-next:hover) {
  color: #F97316;
}

/* 弹窗 */
.uni-dialog :deep(.el-dialog) {
  border-radius: 12px;
  overflow: hidden;
}

.uni-dialog :deep(.el-dialog__header) {
  border-bottom: 2px solid rgba(249, 115, 22, 0.15);
  padding: 20px 24px;
  margin: 0;
}

.uni-dialog :deep(.el-dialog__title) {
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
}

.uni-dialog :deep(.el-dialog__body) {
  padding: 24px;
}

.uni-dialog :deep(.el-dialog__footer) {
  border-top: 1px solid #f3f4f6;
  padding: 16px 24px;
}

.uni-dialog :deep(.el-descriptions__label) {
  background: rgba(249, 115, 22, 0.06);
  font-weight: 500;
}

/* 弹窗表单 */
.dialog-form :deep(.el-form-item) {
  margin-bottom: 18px;
}

.dialog-form :deep(.el-input__wrapper),
.dialog-form :deep(.el-select__wrapper) {
  border-radius: 8px;
  transition: all 0.25s ease;
}

.dialog-form :deep(.el-input__wrapper:hover),
.dialog-form :deep(.el-select__wrapper:hover) {
  box-shadow: 0 0 0 1px rgba(249, 115, 22, 0.3) inset;
}

.dialog-form :deep(.el-input__wrapper.is-focus),
.dialog-form :deep(.el-select__wrapper.is-focused) {
  box-shadow: 0 0 0 1px #F97316 inset;
}

.form-tip {
  width: 100%;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: #9ca3af;
}

/* 弹窗底部按钮 */
.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

.exit-btn {
  display: inline-flex;
  align-items: center;
  padding: 8px 20px;
  background: #fff;
  color: #6b7280;
  border: 1px solid #d1d5db;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.25s ease;
}
.exit-btn:hover {
  color: #374151;
  border-color: #9ca3af;
  background: #f9fafb;
}

.save-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 24px;
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
  border: none;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3);
}
.save-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(249, 115, 22, 0.4);
}
.save-btn:active {
  transform: translateY(0);
}

.custom-table :deep(.disabled-row) {
  opacity: 0.6;
  background: rgba(156, 163, 175, 0.05) !important;
}
.custom-table :deep(.disabled-row:hover > td) {
  background: rgba(156, 163, 175, 0.1) !important;
}
</style>
