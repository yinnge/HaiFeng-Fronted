<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import {
  getBatchPage,
  getBatchDetail,
  addBatch,
  updateBatch,
  updateBatchStatus,
  hardDeleteBatch,
  batchDeleteBatch,
  batchHardDeleteBatch,
  importBatch,
} from '@/api/algorithm/config/batch'
import type {
  GaokaoBatchListVO,
  GaokaoBatchDetailVO,
  GaokaoBatchQueryDTO,
  GaokaoBatchAddDTO,
  ImportResultVO,
} from '@/types/algorithm/config'

const loading = ref(false)
const tableData = ref<GaokaoBatchListVO[]>([])
const total = ref(0)
const selectedIds = ref<string[]>([])

const provinceOptions = [
  '北京','天津','河北','山西','内蒙古','辽宁','吉林','黑龙江','上海','江苏',
  '浙江','安徽','福建','江西','山东','河南','湖北','湖南','广东','广西',
  '海南','重庆','四川','贵州','云南','西藏','陕西','甘肃','青海','宁夏','新疆',
]
const volunteerModeOptions = [
  { label: '平行志愿', value: 'PARALLEL' },
  { label: '顺序志愿', value: 'SEQUENTIAL' },
  { label: '单志愿', value: 'SINGLE' },
]
const stageOptions = ['A', 'B', 'C']
const lineTypeOptions = ['本科线', '特控线', '专科线']

const volunteerModeLabel = (value: string) =>
  volunteerModeOptions.find((item) => item.value === value)?.label || value

const queryParams = reactive<GaokaoBatchQueryDTO>({
  page: 1,
  size: 10,
  province: undefined,
  year: undefined,
  batchCode: undefined,
  stage: undefined,
  batchName: undefined,
  volunteerMode: undefined,
  eligibilityLineType: undefined,
  isDeleted: null,
})

const dialogVisible = ref(false)
const dialogMode = ref<'detail' | 'add' | 'edit'>('detail')
const dialogTitle = ref('')
const formLoading = ref(false)
const currentId = ref<string | null>(null)
const detailData = ref<GaokaoBatchDetailVO | null>(null)

const formData = reactive<GaokaoBatchAddDTO>({
  province: '',
  year: new Date().getFullYear(),
  batchCode: '',
  stage: null,
  batchName: '',
  volunteerMode: 'PARALLEL',
  groupCount: null,
  eligibilityLineType: '本科线',
  sortNo: null,
})

const fetchData = async () => {
  loading.value = true
  try {
    const params: Record<string, any> = { page: queryParams.page, size: queryParams.size }
    if (queryParams.province) params.province = queryParams.province
    if (queryParams.year !== undefined && queryParams.year !== null) params.year = queryParams.year
    if (queryParams.batchCode) params.batchCode = queryParams.batchCode
    if (queryParams.stage) params.stage = queryParams.stage
    if (queryParams.batchName) params.batchName = queryParams.batchName
    if (queryParams.volunteerMode) params.volunteerMode = queryParams.volunteerMode
    if (queryParams.eligibilityLineType) params.eligibilityLineType = queryParams.eligibilityLineType
    if (queryParams.isDeleted !== null && queryParams.isDeleted !== undefined) params.isDeleted = queryParams.isDeleted
    const res = await getBatchPage(params as GaokaoBatchQueryDTO)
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

const handleSearch = () => {
  queryParams.page = 1
  fetchData()
}

const handleReset = () => {
  queryParams.province = undefined
  queryParams.year = undefined
  queryParams.batchCode = undefined
  queryParams.stage = undefined
  queryParams.batchName = undefined
  queryParams.volunteerMode = undefined
  queryParams.eligibilityLineType = undefined
  queryParams.isDeleted = null
  queryParams.page = 1
  fetchData()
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

const handleSelectionChange = (selection: GaokaoBatchListVO[]) => {
  selectedIds.value = selection.map((item) => item.id)
}

const resetFormData = () => {
  formData.province = ''
  formData.year = new Date().getFullYear()
  formData.batchCode = ''
  formData.stage = null
  formData.batchName = ''
  formData.volunteerMode = 'PARALLEL'
  formData.groupCount = null
  formData.eligibilityLineType = '本科线'
  formData.sortNo = null
}

const openDialog = async (mode: 'detail' | 'add' | 'edit', id?: string) => {
  dialogMode.value = mode
  currentId.value = id || null

  if (mode === 'add') {
    dialogTitle.value = '新增批次'
    resetFormData()
    detailData.value = null
  } else if ((mode === 'edit' || mode === 'detail') && id) {
    formLoading.value = true
    try {
      const res = await getBatchDetail(id)
      if (res.data.code === 200) {
        const d = res.data.data
        if (mode === 'edit') {
          dialogTitle.value = '修改批次'
          formData.province = d.province
          formData.year = d.year
          formData.batchCode = d.batchCode
          formData.stage = d.stage
          formData.batchName = d.batchName
          formData.volunteerMode = d.volunteerMode
          formData.groupCount = d.groupCount
          formData.eligibilityLineType = d.eligibilityLineType
          formData.sortNo = d.sortNo
        } else {
          dialogTitle.value = '批次详情'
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
  if (!formData.province || !formData.year || !formData.batchCode || !formData.batchName
      || !formData.volunteerMode || !formData.eligibilityLineType) {
    ElMessage.warning('请填写完整信息（带 * 字段）')
    return
  }

  const payload: GaokaoBatchAddDTO = {
    ...formData,
    stage: formData.stage || null,
    groupCount: formData.groupCount ?? null,
    sortNo: formData.sortNo ?? null,
  }

  try {
    let res: any
    if (dialogMode.value === 'add') {
      res = await addBatch(payload)
    } else if (dialogMode.value === 'edit' && currentId.value) {
      res = await updateBatch(currentId.value, payload)
    } else {
      return
    }

    if (res.data.code === 200) {
      ElMessage.success(dialogMode.value === 'add' ? '新增成功' : '修改成功')
      dialogVisible.value = false
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '保存失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '保存失败')
  }
}

const handleToggleStatus = async (row: GaokaoBatchListVO) => {
  const newStatus = !row.isDeleted
  const actionText = newStatus ? '禁用' : '启用'
  try {
    await ElMessageBox.confirm(`确认要${actionText}该批次吗？`, '提示')
  } catch {
    return
  }
  try {
    const res = await updateBatchStatus(row.id, newStatus)
    if (res.data.code === 200) {
      ElMessage.success(`${actionText}成功`)
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '操作失败')
  }
}

const handleHardDelete = async (id: string) => {
  try {
    await ElMessageBox.confirm('确认要硬删除该记录吗？此操作不可恢复', '警告', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    const res = await hardDeleteBatch(id)
    if (res.data.code === 200) {
      ElMessage.success('删除成功')
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '删除失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '删除失败')
  }
}

const handleBatchDelete = async () => {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请先选择要删除的记录')
    return
  }
  try {
    await ElMessageBox.confirm(`确认要删除选中的 ${selectedIds.value.length} 条记录吗？`, '提示')
  } catch {
    return
  }
  try {
    const res = await batchDeleteBatch(selectedIds.value)
    if (res.data.code === 200) {
      ElMessage.success('批量删除成功')
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '操作失败')
  }
}

const handleBatchHardDelete = async () => {
  if (selectedIds.value.length === 0) {
    ElMessage.warning('请先选择要删除的记录')
    return
  }
  try {
    await ElMessageBox.confirm(`确认要硬删除选中的 ${selectedIds.value.length} 条记录吗？此操作不可恢复`, '警告', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    const res = await batchHardDeleteBatch(selectedIds.value)
    if (res.data.code === 200) {
      ElMessage.success('批量硬删除成功')
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '操作失败')
  }
}

const handleImport = async () => {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.xlsx,.xls'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      const res = await importBatch(file)
      if (res.data.code === 200) {
        const result: ImportResultVO = res.data.data
        ElMessage.success(`导入成功：共 ${result.total} 条，新增 ${result.success - result.updated} 条，补空/恢复 ${result.updated} 条`)
        fetchData()
      } else {
        ElMessage.error(res.data.msg || '导入失败')
      }
    } catch (e: any) {
      ElMessage.error(e?.response?.data?.msg || e?.message || '导入失败')
    }
  }
  input.click()
}

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="page-wrap">
    <div class="watermark-left"><img src="@/assets/images/logo-main.png" alt="" /></div>
    <div class="watermark-right"><img src="@/assets/images/logo-main.png" alt="" /></div>

    <div class="page-header">
      <div class="page-title">批次字典管理</div>
      <div class="page-subtitle">维护各省份各年份的高考批次及对应资格线类型</div>
    </div>

    <div class="search-card">
      <div class="section-label">筛选条件</div>
      <el-form :model="queryParams" inline class="search-form">
        <div class="filter-fields">
          <el-form-item label="省份">
            <el-select v-model="queryParams.province" placeholder="全部" clearable filterable style="width: 130px;">
              <el-option v-for="p in provinceOptions" :key="p" :label="p" :value="p" />
            </el-select>
          </el-form-item>
          <el-form-item label="年份">
            <el-input-number v-model="queryParams.year" :min="2000" :max="2100" :step="1" controls-position="right" :value-on-clear="undefined" style="width: 130px;" />
          </el-form-item>
          <el-form-item label="批次编码">
            <el-input v-model="queryParams.batchCode" placeholder="全部" clearable style="width: 140px;" @keyup.enter="handleSearch" />
          </el-form-item>
          <el-form-item label="分段">
            <el-select v-model="queryParams.stage" placeholder="全部" clearable style="width: 100px;">
              <el-option v-for="s in stageOptions" :key="s" :label="s" :value="s" />
            </el-select>
          </el-form-item>
          <el-form-item label="批次名称">
            <el-input v-model="queryParams.batchName" placeholder="全部" clearable style="width: 150px;" @keyup.enter="handleSearch" />
          </el-form-item>
          <el-form-item label="志愿模式">
            <el-select v-model="queryParams.volunteerMode" placeholder="全部" clearable style="width: 130px;">
              <el-option v-for="m in volunteerModeOptions" :key="m.value" :label="m.label" :value="m.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="资格线类型">
            <el-select v-model="queryParams.eligibilityLineType" placeholder="全部" clearable filterable allow-create style="width: 130px;">
              <el-option v-for="t in lineTypeOptions" :key="t" :label="t" :value="t" />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="queryParams.isDeleted" placeholder="全部" clearable style="width: 110px;">
              <el-option label="启用" :value="false" />
              <el-option label="禁用" :value="true" />
            </el-select>
          </el-form-item>
        </div>
        <div class="search-actions">
          <button type="button" class="search-btn" @click="handleSearch">查询</button>
          <button type="button" class="reset-btn" @click="handleReset">重置</button>
        </div>
      </el-form>
    </div>

    <div class="action-bar">
      <button type="button" class="add-btn" @click="openDialog('add')">新增</button>
      <button type="button" class="import-btn" @click="handleImport">导入Excel</button>
      <button type="button" class="batch-delete-btn" :disabled="selectedIds.length === 0" @click="handleBatchDelete">批量删除</button>
      <button type="button" class="batch-hard-delete-btn" :disabled="selectedIds.length === 0" @click="handleBatchHardDelete">批量硬删除</button>
      <div class="action-bar-spacer" />
      <button type="button" class="refresh-btn" @click="fetchData">刷新</button>
    </div>

    <div class="table-card">
      <div class="custom-table">
        <el-table :data="tableData" v-loading="loading" stripe @selection-change="handleSelectionChange">
          <el-table-column type="selection" width="50" />
          <el-table-column prop="province" label="省份" min-width="90" />
          <el-table-column prop="year" label="年份" min-width="80">
            <template #default="{ row }"><span class="code-text">{{ row.year }}</span></template>
          </el-table-column>
          <el-table-column prop="batchCode" label="批次编码" min-width="140" />
          <el-table-column prop="stage" label="分段" min-width="70">
            <template #default="{ row }">{{ row.stage ?? '-' }}</template>
          </el-table-column>
          <el-table-column prop="batchName" label="批次名称" min-width="160" />
          <el-table-column prop="volunteerMode" label="志愿模式" min-width="100">
            <template #default="{ row }">{{ volunteerModeLabel(row.volunteerMode) }}</template>
          </el-table-column>
          <el-table-column prop="groupCount" label="专业组数" min-width="90">
            <template #default="{ row }">{{ row.groupCount ?? '-' }}</template>
          </el-table-column>
          <el-table-column prop="eligibilityLineType" label="资格线类型" min-width="120" />
          <el-table-column prop="sortNo" label="排序" min-width="70">
            <template #default="{ row }">{{ row.sortNo ?? '-' }}</template>
          </el-table-column>
          <el-table-column label="状态" width="90" align="center">
            <template #default="{ row }">
              <span :class="row.isDeleted ? 'status-tag status-disabled' : 'status-tag status-enabled'">
                {{ row.isDeleted ? '禁用' : '启用' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="270" align="center" fixed="right">
            <template #default="{ row }">
              <div class="action-group">
                <button type="button" class="action-btn action-detail" @click="openDialog('detail', row.id)">详情</button>
                <button type="button" class="action-btn action-edit" @click="openDialog('edit', row.id)">修改</button>
                <button type="button" class="action-btn action-toggle" @click="handleToggleStatus(row)">{{ row.isDeleted ? '启用' : '禁用' }}</button>
                <button type="button" class="action-btn action-delete" @click="handleHardDelete(row.id)">硬删</button>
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

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="760px" :close-on-click-modal="false" class="uni-dialog">
      <div v-loading="formLoading">
        <template v-if="dialogMode === 'detail' && detailData">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="ID" :span="2">{{ detailData.id }}</el-descriptions-item>
            <el-descriptions-item label="省份">{{ detailData.province }}</el-descriptions-item>
            <el-descriptions-item label="年份">{{ detailData.year }}</el-descriptions-item>
            <el-descriptions-item label="批次编码">{{ detailData.batchCode }}</el-descriptions-item>
            <el-descriptions-item label="分段">{{ detailData.stage ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="批次名称">{{ detailData.batchName }}</el-descriptions-item>
            <el-descriptions-item label="志愿模式">{{ volunteerModeLabel(detailData.volunteerMode) }}</el-descriptions-item>
            <el-descriptions-item label="专业组数">{{ detailData.groupCount ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="资格线类型">{{ detailData.eligibilityLineType }}</el-descriptions-item>
            <el-descriptions-item label="排序">{{ detailData.sortNo ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="状态">{{ detailData.isDeleted ? '禁用' : '启用' }}</el-descriptions-item>
            <el-descriptions-item label="创建时间" :span="2">{{ detailData.createdAt }}</el-descriptions-item>
          </el-descriptions>
        </template>

        <template v-if="dialogMode !== 'detail'">
          <el-form :model="formData" label-width="110px" class="dialog-form">
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="省份" required>
                  <el-select v-model="formData.province" placeholder="请选择" filterable style="width: 100%;">
                    <el-option v-for="p in provinceOptions" :key="p" :label="p" :value="p" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="年份" required>
                  <el-input-number v-model="formData.year" :min="2000" :max="2100" style="width: 100%;" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="批次编码" required>
                  <el-input v-model="formData.batchCode" placeholder="如 BENKE_TIQIAN" maxlength="30" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="分段">
                  <el-select v-model="formData.stage" placeholder="可选" clearable filterable allow-create style="width: 100%;">
                    <el-option v-for="s in stageOptions" :key="s" :label="s" :value="s" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="批次名称" required>
                  <el-input v-model="formData.batchName" placeholder="请输入批次名称" maxlength="50" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="志愿模式" required>
                  <el-select v-model="formData.volunteerMode" placeholder="请选择" style="width: 100%;">
                    <el-option v-for="m in volunteerModeOptions" :key="m.value" :label="m.label" :value="m.value" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="专业组数">
                  <el-input-number v-model="formData.groupCount" :min="1" :max="9999" :value-on-clear="null" style="width: 100%;" placeholder="可选" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="资格线类型" required>
                  <el-select v-model="formData.eligibilityLineType" placeholder="请选择或输入" filterable allow-create default-first-option style="width: 100%;">
                    <el-option v-for="t in lineTypeOptions" :key="t" :label="t" :value="t" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="排序">
                  <el-input-number v-model="formData.sortNo" :min="0" :max="9999" :value-on-clear="null" style="width: 100%;" placeholder="可选" />
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </template>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <button type="button" class="exit-btn" @click="dialogVisible = false">
            {{ dialogMode === 'detail' ? '关闭' : '取消' }}
          </button>
          <button v-if="dialogMode !== 'detail'" type="button" class="save-btn" @click="handleSubmit">确认</button>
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
.watermark-left, .watermark-right { position: absolute; opacity: 0.05; pointer-events: none; z-index: 0; }
.watermark-left { top: -60px; right: 40px; transform: rotate(18deg); }
.watermark-right { bottom: -40px; left: 30px; transform: rotate(-12deg); }
.watermark-left img, .watermark-right img { width: 180px; height: auto; }
.page-header { position: relative; z-index: 1; margin-bottom: 24px; }
.page-title { font-size: 22px; font-weight: 700; color: #1f2937; margin-bottom: 4px; }
.page-subtitle { font-size: 13px; color: #9ca3af; }
.search-card { background: #fff; border-radius: 12px; padding: 24px; margin-bottom: 16px; border: 1px solid rgba(249, 115, 22, 0.1); border-top: 3px solid #F97316; border-bottom: 3px solid #FB923C; }
.section-label { display: inline-flex; align-items: center; padding: 6px 16px; background: linear-gradient(135deg, #F97316, #FB923C); color: #fff; font-size: 13px; font-weight: 600; border-radius: 20px; margin-bottom: 20px; }
.search-form { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 16px; }
.filter-fields { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 8px; }
.search-form :deep(.el-form-item) { margin-bottom: 0; }
.search-form :deep(.el-form-item__label) { font-weight: 500; color: #374151; }
.search-actions { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.search-btn, .add-btn, .save-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 24px; background: linear-gradient(135deg, #F97316, #FB923C); color: #fff; border: none; border-radius: 20px; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3); }
.reset-btn, .import-btn, .refresh-btn, .exit-btn { display: inline-flex; align-items: center; padding: 8px 20px; background: #fff; color: #6b7280; border: 1px solid #d1d5db; border-radius: 20px; font-size: 13px; font-weight: 500; cursor: pointer; }
.reset-btn:hover, .import-btn:hover, .refresh-btn:hover, .exit-btn:hover { color: #374151; border-color: #9ca3af; background: #f9fafb; }
.action-bar { position: relative; z-index: 1; display: flex; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
.action-bar-spacer { flex: 1; }
.batch-delete-btn, .batch-hard-delete-btn { display: inline-flex; align-items: center; padding: 8px 20px; color: #fff; border: none; border-radius: 20px; font-size: 13px; font-weight: 600; cursor: pointer; }
.batch-delete-btn { background: linear-gradient(135deg, #EF4444, #F87171); }
.batch-hard-delete-btn { background: linear-gradient(135deg, #B91C1C, #DC2626); }
.batch-delete-btn:disabled, .batch-hard-delete-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.table-card { position: relative; z-index: 1; background: #fff; border-radius: 12px; padding: 24px; border: 1px solid rgba(249, 115, 22, 0.1); border-top: 3px solid #F97316; border-bottom: 3px solid #FB923C; }
.custom-table :deep(.el-table) { --el-table-border-color: #f3f4f6; --el-table-header-bg-color: transparent; border-radius: 8px; overflow: hidden; }
.custom-table :deep(.el-table__header th) { background: linear-gradient(180deg, #fff7ed, #ffedd5) !important; color: #1f2937 !important; font-weight: 600; font-size: 14px; border-bottom: 2px solid #F97316 !important; padding: 14px 0; }
.custom-table :deep(.el-table__body td) { border-bottom: 1px solid #f3f4f6; padding: 12px 0; }
.code-text { font-family: 'SF Mono', 'Consolas', monospace; font-size: 13px; color: #6b7280; }
.action-group { display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; }
.action-btn { display: inline-flex; align-items: center; padding: 3px 12px; border: none; border-radius: 12px; font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap; }
.action-detail { background: linear-gradient(135deg, #F97316, #FB923C); color: #fff; }
.action-edit { background: linear-gradient(135deg, #3B82F6, #60A5FA); color: #fff; }
.action-toggle { background: #fef3c7; color: #d97706; border: 1px solid #fde68a; }
.action-delete { background: linear-gradient(135deg, #ef4444, #f87171); color: #fff; }
.status-tag { display: inline-block; padding: 2px 12px; border-radius: 20px; font-size: 12px; font-weight: 500; }
.status-enabled { background: linear-gradient(135deg, rgba(249,115,22,0.1), rgba(251,146,60,0.12)); color: #F97316; }
.status-disabled { background: #f3f4f6; color: #9ca3af; }
.custom-pagination { display: flex; justify-content: flex-end; margin-top: 20px; padding-top: 16px; border-top: 1px solid #f3f4f6; }
.uni-dialog :deep(.el-dialog) { border-radius: 12px; overflow: hidden; }
.uni-dialog :deep(.el-dialog__header) { border-bottom: 2px solid rgba(249, 115, 22, 0.15); padding: 20px 24px; margin: 0; }
.uni-dialog :deep(.el-dialog__body) { padding: 24px; }
.uni-dialog :deep(.el-dialog__footer) { border-top: 1px solid #f3f4f6; padding: 16px 24px; }
.dialog-form :deep(.el-form-item) { margin-bottom: 18px; }
.dialog-footer { display: flex; justify-content: flex-end; gap: 12px; }
</style>
