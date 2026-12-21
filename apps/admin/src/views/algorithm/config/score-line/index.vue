<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import {
  getScoreLinePage,
  getScoreLineDetail,
  addScoreLine,
  updateScoreLine,
  updateScoreLineStatus,
  hardDeleteScoreLine,
  batchDeleteScoreLine,
  batchHardDeleteScoreLine,
  importScoreLine,
} from '@/api/algorithm/config/score-line'
import type {
  ScoreLineListVO,
  ScoreLineDetailVO,
  ScoreLineQueryDTO,
  ScoreLineAddDTO,
  ImportResultVO,
} from '@/types/algorithm/config'

const loading = ref(false)
const tableData = ref<ScoreLineListVO[]>([])
const total = ref(0)
const selectedIds = ref<string[]>([])

const provinceOptions = [
  '北京','天津','河北','山西','内蒙古','辽宁','吉林','黑龙江','上海','江苏',
  '浙江','安徽','福建','江西','山东','河南','湖北','湖南','广东','广西',
  '海南','重庆','四川','贵州','云南','西藏','陕西','甘肃','青海','宁夏','新疆',
]
const subjectTypeOptions = ['物理类', '历史类', '文科', '理科', '不分文理']
const lineTypeOptions = ['本科线', '特控线', '专科线']

const queryParams = reactive<ScoreLineQueryDTO>({
  page: 1,
  size: 10,
  province: undefined,
  year: undefined,
  subjectType: undefined,
  lineType: undefined,
  score: undefined,
  rankLine: undefined,
  caliber: undefined,
  isDeleted: null,
})

const dialogVisible = ref(false)
const dialogMode = ref<'detail' | 'add' | 'edit'>('detail')
const dialogTitle = ref('')
const formLoading = ref(false)
const currentId = ref<string | null>(null)
const detailData = ref<ScoreLineDetailVO | null>(null)

const formData = reactive<ScoreLineAddDTO>({
  province: '',
  year: new Date().getFullYear(),
  subjectType: '',
  lineType: '',
  score: 0,
  rankLine: null,
  caliber: null,
})

const fetchData = async () => {
  loading.value = true
  try {
    const params: Record<string, any> = { page: queryParams.page, size: queryParams.size }
    if (queryParams.province) params.province = queryParams.province
    if (queryParams.year !== undefined && queryParams.year !== null) params.year = queryParams.year
    if (queryParams.subjectType) params.subjectType = queryParams.subjectType
    if (queryParams.lineType) params.lineType = queryParams.lineType
    if (queryParams.score !== undefined && queryParams.score !== null) params.score = queryParams.score
    if (queryParams.rankLine !== undefined && queryParams.rankLine !== null) params.rankLine = queryParams.rankLine
    if (queryParams.caliber) params.caliber = queryParams.caliber
    if (queryParams.isDeleted !== null && queryParams.isDeleted !== undefined) params.isDeleted = queryParams.isDeleted
    const res = await getScoreLinePage(params as ScoreLineQueryDTO)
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
  queryParams.subjectType = undefined
  queryParams.lineType = undefined
  queryParams.score = undefined
  queryParams.rankLine = undefined
  queryParams.caliber = undefined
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

const handleSelectionChange = (selection: ScoreLineListVO[]) => {
  selectedIds.value = selection.map((item) => item.id)
}

const resetFormData = () => {
  formData.province = ''
  formData.year = new Date().getFullYear()
  formData.subjectType = ''
  formData.lineType = ''
  formData.score = 0
  formData.rankLine = null
  formData.caliber = null
}

const openDialog = async (mode: 'detail' | 'add' | 'edit', id?: string) => {
  dialogMode.value = mode
  currentId.value = id || null

  if (mode === 'add') {
    dialogTitle.value = '新增分数线'
    resetFormData()
    detailData.value = null
  } else if ((mode === 'edit' || mode === 'detail') && id) {
    formLoading.value = true
    try {
      const res = await getScoreLineDetail(id)
      if (res.data.code === 200) {
        const d = res.data.data
        if (mode === 'edit') {
          dialogTitle.value = '修改分数线'
          formData.province = d.province
          formData.year = d.year
          formData.subjectType = d.subjectType
          formData.lineType = d.lineType
          formData.score = d.score
          formData.rankLine = d.rankLine
          formData.caliber = d.caliber
        } else {
          dialogTitle.value = '分数线详情'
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
  if (!formData.province || !formData.year || !formData.subjectType || !formData.lineType
      || formData.score === undefined || formData.score === null) {
    ElMessage.warning('请填写完整信息（带 * 字段）')
    return
  }

  const payload: ScoreLineAddDTO = {
    ...formData,
    rankLine: formData.rankLine ?? null,
    caliber: formData.caliber || null,
  }

  try {
    let res: any
    if (dialogMode.value === 'add') {
      res = await addScoreLine(payload)
    } else if (dialogMode.value === 'edit' && currentId.value) {
      res = await updateScoreLine(currentId.value, payload)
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

const handleToggleStatus = async (row: ScoreLineListVO) => {
  const newStatus = !row.isDeleted
  const actionText = newStatus ? '禁用' : '启用'
  try {
    await ElMessageBox.confirm(`确认要${actionText}该分数线吗？`, '提示')
  } catch {
    return
  }
  try {
    const res = await updateScoreLineStatus(row.id, newStatus)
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
    const res = await hardDeleteScoreLine(id)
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
    const res = await batchDeleteScoreLine(selectedIds.value)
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
    const res = await batchHardDeleteScoreLine(selectedIds.value)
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
      const res = await importScoreLine(file)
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
      <div class="page-title">分数线管理</div>
      <div class="page-subtitle">维护各省份各年份各科类的本科线、特控线、专科线等分数线</div>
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
          <el-form-item label="科类">
            <el-select v-model="queryParams.subjectType" placeholder="全部" clearable style="width: 130px;">
              <el-option v-for="t in subjectTypeOptions" :key="t" :label="t" :value="t" />
            </el-select>
          </el-form-item>
          <el-form-item label="分数线类型">
            <el-select v-model="queryParams.lineType" placeholder="全部" clearable filterable allow-create style="width: 130px;">
              <el-option v-for="t in lineTypeOptions" :key="t" :label="t" :value="t" />
            </el-select>
          </el-form-item>
          <el-form-item label="分数线">
            <el-input-number v-model="queryParams.score" :min="0" :max="900" controls-position="right" :value-on-clear="undefined" style="width: 130px;" />
          </el-form-item>
          <el-form-item label="位次线">
            <el-input-number v-model="queryParams.rankLine" :min="0" :max="9999999" controls-position="right" :value-on-clear="undefined" style="width: 150px;" />
          </el-form-item>
          <el-form-item label="口径">
            <el-input v-model="queryParams.caliber" placeholder="全部" clearable style="width: 120px;" @keyup.enter="handleSearch" />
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
          <el-table-column prop="subjectType" label="科类" min-width="100" />
          <el-table-column prop="lineType" label="分数线类型" min-width="120" />
          <el-table-column prop="score" label="分数线" min-width="90">
            <template #default="{ row }"><span class="code-text">{{ row.score }}</span></template>
          </el-table-column>
          <el-table-column prop="rankLine" label="位次线" min-width="100">
            <template #default="{ row }">{{ row.rankLine ?? '-' }}</template>
          </el-table-column>
          <el-table-column prop="caliber" label="分数线口径" min-width="110">
            <template #default="{ row }">{{ row.caliber || '-' }}</template>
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

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="720px" :close-on-click-modal="false" class="uni-dialog">
      <div v-loading="formLoading">
        <template v-if="dialogMode === 'detail' && detailData">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="ID" :span="2">{{ detailData.id }}</el-descriptions-item>
            <el-descriptions-item label="省份">{{ detailData.province }}</el-descriptions-item>
            <el-descriptions-item label="年份">{{ detailData.year }}</el-descriptions-item>
            <el-descriptions-item label="科类">{{ detailData.subjectType }}</el-descriptions-item>
            <el-descriptions-item label="分数线类型">{{ detailData.lineType }}</el-descriptions-item>
            <el-descriptions-item label="分数线">{{ detailData.score }}</el-descriptions-item>
            <el-descriptions-item label="位次线">{{ detailData.rankLine ?? '-' }}</el-descriptions-item>
            <el-descriptions-item label="分数线口径">{{ detailData.caliber || '-' }}</el-descriptions-item>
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
                <el-form-item label="科类" required>
                  <el-select v-model="formData.subjectType" placeholder="请选择" style="width: 100%;">
                    <el-option v-for="t in subjectTypeOptions" :key="t" :label="t" :value="t" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="分数线类型" required>
                  <el-select v-model="formData.lineType" placeholder="请选择或输入" filterable allow-create default-first-option style="width: 100%;">
                    <el-option v-for="t in lineTypeOptions" :key="t" :label="t" :value="t" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="分数线" required>
                  <el-input-number v-model="formData.score" :min="0" :max="900" style="width: 100%;" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="位次线">
                  <el-input-number v-model="formData.rankLine" :min="0" :max="9999999" :value-on-clear="null" style="width: 100%;" placeholder="可选" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-form-item label="分数线口径">
              <el-input v-model="formData.caliber" placeholder="可选" maxlength="20" />
            </el-form-item>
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
