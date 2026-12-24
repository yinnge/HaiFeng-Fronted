<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import {
  getPlanTypePage,
  getPlanTypeDetail,
  addPlanType,
  updatePlanType,
  togglePlanTypeStatus,
  deletePlanType,
} from '@/api/algorithm/admission/plan-type'
import type {
  PlanTypeDictListVO,
  PlanTypeDictAddDTO,
  PlanTypeDictQueryDTO,
} from '@/types/algorithm/admission'
import logoMain from '@/assets/images/logo-main.png'

const loading = ref(false)
const tableData = ref<PlanTypeDictListVO[]>([])
const total = ref(0)

const queryParams = reactive<PlanTypeDictQueryDTO>({
  page: 1,
  size: 10,
  planType: '',
  isActive: undefined,
})

const dialogVisible = ref(false)
const dialogMode = ref<'detail' | 'add' | 'edit'>('detail')
const dialogTitle = ref('')
const formLoading = ref(false)
const currentId = ref<string | null>(null)
const detailData = ref<PlanTypeDictListVO | null>(null)

const formData = reactive({
  planType: '',
  sortOrder: 0,
  isActive: true,
})

const fetchData = async () => {
  loading.value = true
  try {
    const params: Record<string, any> = { page: queryParams.page, size: queryParams.size }
    if (queryParams.planType?.trim()) params.planType = queryParams.planType.trim()
    if (typeof queryParams.isActive === 'boolean') params.isActive = queryParams.isActive
    const res = await getPlanTypePage(params as PlanTypeDictQueryDTO)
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
  queryParams.planType = ''
  queryParams.isActive = undefined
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

const resetForm = () => {
  formData.planType = ''
  formData.sortOrder = 0
  formData.isActive = true
}

const openDialog = async (mode: 'detail' | 'add' | 'edit', id?: string) => {
  dialogMode.value = mode
  currentId.value = id || null
  detailData.value = null

  if (mode === 'add') {
    dialogTitle.value = '新增招生类型'
    resetForm()
  } else if ((mode === 'edit' || mode === 'detail') && id) {
    dialogTitle.value = mode === 'edit' ? '修改招生类型' : '招生类型详情'
    formLoading.value = true
    try {
      const res = await getPlanTypeDetail(id)
      if (res.data.code === 200) {
        const d = res.data.data
        if (mode === 'edit') {
          formData.planType = d.planType
          formData.sortOrder = d.sortOrder
          formData.isActive = d.isActive
        } else {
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
  const planType = formData.planType.trim()
  if (!planType) {
    ElMessage.warning('请输入招生类型')
    return
  }
  if (planType.length > 50) {
    ElMessage.warning('招生类型不能超过50个字符')
    return
  }
  if (formData.sortOrder == null || formData.sortOrder < 0) {
    ElMessage.warning('排序号不能为负数')
    return
  }

  const payload: PlanTypeDictAddDTO = {
    planType,
    sortOrder: formData.sortOrder,
    isActive: formData.isActive,
  }

  try {
    const res = dialogMode.value === 'add'
      ? await addPlanType(payload)
      : await updatePlanType(currentId.value as string, payload)
    if (res.data.code === 200) {
      ElMessage.success(dialogMode.value === 'add' ? '新增成功' : '修改成功')
      dialogVisible.value = false
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '操作失败')
  }
}

const handleToggleStatus = async (row: PlanTypeDictListVO) => {
  const actionText = row.isActive ? '停用' : '启用'
  try {
    await ElMessageBox.confirm(`确定${actionText}招生类型「${row.planType}」吗？`, '提示')
    const res = await togglePlanTypeStatus(row.id)
    if (res.data.code === 200) {
      ElMessage.success(`${actionText}成功`)
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch (e: any) {
    if (e !== 'cancel' && e !== 'close') {
      ElMessage.error(e?.response?.data?.msg || e?.message || '操作失败')
    }
  }
}

const handleDelete = async (row: PlanTypeDictListVO) => {
  try {
    await ElMessageBox.confirm(
      `确定删除招生类型「${row.planType}」吗？数据不可恢复！`,
      '确认删除',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' },
    )
    const res = await deletePlanType(row.id)
    if (res.data.code === 200) {
      ElMessage.success('删除成功')
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '删除失败')
    }
  } catch (e: any) {
    if (e !== 'cancel' && e !== 'close') {
      ElMessage.error(e?.response?.data?.msg || e?.message || '删除失败')
    }
  }
}

onMounted(fetchData)
</script>

<template>
  <div class="page-x">
    <div class="watermark-left"><img :src="logoMain" alt="" /></div>
    <div class="watermark-right"><img :src="logoMain" alt="" /></div>

    <div class="page-header">
      <h1 class="page-title">招生类型字典</h1>
      <p class="page-subtitle">统一管理专业组招生类型名称，字典中的启用值可用于专业组录入与筛选</p>
    </div>

    <div class="search-card">
      <el-form :model="queryParams" inline>
        <el-form-item label="招生类型">
          <el-input
            v-model="queryParams.planType"
            placeholder="模糊搜索"
            clearable
            maxlength="50"
            style="width: 220px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="queryParams.isActive" placeholder="全部" clearable style="width: 140px">
            <el-option label="启用" :value="true" />
            <el-option label="停用" :value="false" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <button class="btn-primary" type="button" @click.prevent="handleSearch">查询</button>
          <button class="btn-reset" type="button" @click.prevent="handleReset">重置</button>
        </el-form-item>
      </el-form>
    </div>

    <div class="action-bar">
      <div class="left-actions">
        <button class="btn-primary" @click="openDialog('add')">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 2a.75.75 0 0 1 .75.75v4.5h4.5a.75.75 0 0 1 0 1.5h-4.5v4.5a.75.75 0 0 1-1.5 0v-4.5H2.75a.75.75 0 0 1 0-1.5h4.5v-4.5A.75.75 0 0 1 8 2Z" /></svg>
          <span>新增招生类型</span>
        </button>
      </div>
      <div class="right-actions">
        <button class="btn btn-refresh" @click="fetchData">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 8a5.5 5.5 0 0 1 10.434-2.5H10.75a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 .75-.75v-3.5a.75.75 0 0 0-1.5 0v1.585A7.001 7.001 0 0 0 1.003 8.74a.75.75 0 0 0 1.497-.24A5.502 5.502 0 0 1 2.5 8Z" /></svg>
          <span>刷新</span>
        </button>
      </div>
    </div>

    <div class="table-card">
      <div class="table-tip">字典暂无初始数据，请根据实际招生计划新增；被专业组引用后不可修改名称、停用或删除。</div>
      <el-table :data="tableData" v-loading="loading" stripe class="custom-table">
        <el-table-column prop="planType" label="招生类型" min-width="180" show-overflow-tooltip />
        <el-table-column prop="sortOrder" label="排序号" width="100" align="center" />
        <el-table-column prop="isActive" label="状态" width="100" align="center">
          <template #default="{ row }">
            <span class="status-pill" :class="row.isActive ? 'status-on' : 'status-off'">
              {{ row.isActive ? '启用' : '停用' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="updatedAt" label="更新时间" min-width="180" />
        <el-table-column label="操作" width="280" align="center" fixed="right">
          <template #default="{ row }">
            <div class="action-group">
              <button class="action-btn action-detail" @click="openDialog('detail', row.id)">详情</button>
              <button class="action-btn action-edit" @click="openDialog('edit', row.id)">修改</button>
              <button class="action-btn action-status" @click="handleToggleStatus(row)">
                {{ row.isActive ? '停用' : '启用' }}
              </button>
              <button class="action-btn action-delete" @click="handleDelete(row)">删除</button>
            </div>
          </template>
        </el-table-column>
      </el-table>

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

    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="560px"
      :close-on-click-modal="false"
      :destroy-on-close="true"
      class="dict-dialog"
    >
      <div v-loading="formLoading">
        <template v-if="dialogMode === 'detail' && detailData">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="招生类型" :span="2">{{ detailData.planType }}</el-descriptions-item>
            <el-descriptions-item label="排序号">{{ detailData.sortOrder }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <span class="status-pill" :class="detailData.isActive ? 'status-on' : 'status-off'">
                {{ detailData.isActive ? '启用' : '停用' }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ detailData.createdAt }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ detailData.updatedAt }}</el-descriptions-item>
          </el-descriptions>
        </template>

        <template v-if="dialogMode !== 'detail'">
          <el-form :model="formData" label-width="100px">
            <el-form-item label="招生类型" required>
              <el-input
                v-model="formData.planType"
                placeholder="请输入招生类型，如：国家专项、中外合作办学、普通"
                maxlength="50"
                show-word-limit
              />
            </el-form-item>
            <el-form-item label="排序号">
              <el-input-number v-model="formData.sortOrder" :min="0" style="width: 100%" />
            </el-form-item>
            <el-form-item label="启用状态">
              <el-switch v-model="formData.isActive" active-text="启用" inactive-text="停用" />
            </el-form-item>
          </el-form>
        </template>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <button class="exit-btn" @click="dialogVisible = false">{{ dialogMode === 'detail' ? '关闭' : '取消' }}</button>
          <button v-if="dialogMode !== 'detail'" class="save-btn" @click="handleSubmit">确定</button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-x {
  position: relative;
  min-height: calc(100vh - 60px);
  background: linear-gradient(180deg, rgba(255, 247, 237, 0.5) 0%, #fff 100%);
  padding: 24px;
  overflow: hidden;
}
.watermark-left,
.watermark-right {
  position: absolute;
  opacity: 0.05;
  pointer-events: none;
  z-index: 0;
}
.watermark-left { top: -60px; right: 40px; transform: rotate(18deg); }
.watermark-right { bottom: -40px; left: 30px; transform: rotate(-12deg); }
.watermark-left img,
.watermark-right img { width: 180px; height: auto; }
.page-header { position: relative; z-index: 1; margin-bottom: 20px; }
.page-title { font-size: 22px; font-weight: 700; color: #1f2937; margin-bottom: 4px; }
.page-subtitle { font-size: 13px; color: #9ca3af; margin: 0; }
.search-card {
  position: relative;
  z-index: 1;
  background: #fff;
  border-radius: 12px;
  padding: 18px 20px 0;
  margin-bottom: 16px;
  border: 1px solid rgba(249, 115, 22, 0.12);
  border-top: 3px solid #F97316;
}
.action-bar {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.left-actions, .right-actions { display: flex; align-items: center; gap: 10px; }
.btn-primary, .btn-reset, .btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  border-radius: 20px;
  padding: 8px 18px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}
.btn-primary { background: linear-gradient(135deg, #F97316, #FB923C); color: #fff; box-shadow: 0 2px 8px rgba(249, 115, 22, 0.25); }
.btn-primary:hover { box-shadow: 0 4px 12px rgba(249, 115, 22, 0.4); }
.btn-reset, .btn-refresh { background: #fff; color: #6b7280; border: 1px solid #d1d5db; }
.btn-reset:hover, .btn-refresh:hover { color: #F97316; border-color: #F97316; }
.table-card {
  position: relative;
  z-index: 1;
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  border: 1px solid rgba(249, 115, 22, 0.08);
}
.table-tip {
  margin-bottom: 14px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #fff7ed;
  color: #c2410c;
  font-size: 12px;
  border: 1px dashed #fdba74;
}
.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.status-on { background: #ecfdf5; color: #059669; }
.status-off { background: #f3f4f6; color: #6b7280; }
.action-group { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; }
.action-btn {
  border: none;
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
}
.action-detail { background: #fff7ed; color: #ea580c; }
.action-edit { background: #eff6ff; color: #2563eb; }
.action-status { background: #fffbeb; color: #d97706; border: 1px solid #fde68a; }
.action-delete { background: #fef2f2; color: #dc2626; }
.action-btn:hover { filter: brightness(0.96); }
.custom-pagination { display: flex; justify-content: flex-end; margin-top: 20px; padding-top: 16px; border-top: 1px solid #f3f4f6; }
.dict-dialog :deep(.el-dialog__header) { border-bottom: 2px solid rgba(249, 115, 22, 0.15); padding: 18px 22px; margin: 0; }
.dict-dialog :deep(.el-dialog__body) { padding: 22px; }
.dict-dialog :deep(.el-dialog__footer) { border-top: 1px solid #f3f4f6; padding: 14px 22px; }
.dict-dialog :deep(.el-descriptions__label) { background: rgba(249, 115, 22, 0.06); color: #f97316; font-weight: 600; }
.dialog-footer { display: flex; justify-content: flex-end; gap: 12px; }
.exit-btn, .save-btn {
  display: inline-flex;
  align-items: center;
  padding: 8px 20px;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.exit-btn { background: #fff; color: #6b7280; border: 1px solid #d1d5db; }
.save-btn { background: linear-gradient(135deg, #F97316, #FB923C); color: #fff; border: none; font-weight: 600; }
</style>
