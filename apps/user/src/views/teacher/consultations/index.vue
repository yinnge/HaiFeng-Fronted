<!-- apps/user/src/views/teacher/consultations/index.vue -->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  getConsultationDetail,
  getConsultationPage,
  getConsultationUnhandledCount,
  markConsultationHandled,
} from '@/api/consultation'
import type {
  ConsultationDetailVO,
  ConsultationListVO,
  ConsultationQueryDTO,
} from '@/types/consultation'

const route = useRoute()
const router = useRouter()

const loading = ref(false)
const list = ref<ConsultationListVO[]>([])
const total = ref(0)
const unhandledCount = ref(0)

const query = ref<ConsultationQueryDTO>({
  page: 1,
  size: 10,
  status: undefined,
  bizType: undefined,
})

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<ConsultationDetailVO | null>(null)
const handling = ref(false)

async function loadList() {
  loading.value = true
  try {
    const params: ConsultationQueryDTO = { ...query.value }
    // el-select 清空可能给空串，统一转成不传
    if (typeof params.status !== 'number') delete params.status
    if (!params.bizType) delete params.bizType
    const res = await getConsultationPage(params)
    if (res.data.code === 200) {
      list.value = res.data.data.records
      total.value = res.data.data.total
    } else {
      ElMessage.error(res.data.msg || '加载留言失败')
    }
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '加载留言失败')
  } finally {
    loading.value = false
  }
}

async function loadUnhandledCount() {
  try {
    const res = await getConsultationUnhandledCount()
    if (res.data.code === 200) {
      unhandledCount.value = res.data.data.unhandledCount
    }
  } catch {
    // 角标失败不阻塞列表
  }
}

function handleSearch() {
  query.value.page = 1
  loadList()
}

function handleReset() {
  query.value = { page: 1, size: 10, status: undefined, bizType: undefined }
  loadList()
}

function handlePageChange(page: number) {
  query.value.page = page
  loadList()
}

function handleSizeChange(size: number) {
  query.value.size = size
  query.value.page = 1
  loadList()
}

async function openDetail(id: string) {
  detailVisible.value = true
  detailLoading.value = true
  detail.value = null
  try {
    const res = await getConsultationDetail(id)
    if (res.data.code === 200) {
      detail.value = res.data.data
    }
  } catch (e: any) {
    detailVisible.value = false
    ElMessage.error(e?.response?.data?.msg || e?.message || '加载留言详情失败')
  } finally {
    detailLoading.value = false
  }
}

async function handleMarkHandled() {
  if (!detail.value || detail.value.status === 1) return
  handling.value = true
  try {
    await markConsultationHandled(detail.value.id)
    detail.value.status = 1
    detail.value.statusDesc = '已处理'
    const row = list.value.find((item) => item.id === detail.value?.id)
    if (row) {
      row.status = 1
      row.statusDesc = '已处理'
    }
    unhandledCount.value = Math.max(0, unhandledCount.value - 1)
    ElMessage.success('已标记为已处理')
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.msg || e?.message || '操作失败')
  } finally {
    handling.value = false
  }
}

async function copyText(text: string | null | undefined, label: string) {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success(`已复制${label}`)
  } catch {
    ElMessage.info(`请手动复制：${text}`)
  }
}

function formatTime(value: string) {
  if (!value) return '-'
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

onMounted(async () => {
  await Promise.all([loadList(), loadUnhandledCount()])
  const focus = route.query.focus
  if (typeof focus === 'string' && focus) {
    await openDetail(focus)
  }
})
</script>

<template>
  <div class="page-wrap">
    <!-- Page Header -->
    <div class="page-header">
      <button class="back-link" @click="router.push('/profile')">
        <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
        返回个人中心
      </button>
      <h2 class="page-title">咨询留言</h2>
      <p class="page-subtitle">查看学员提交的预约留言，及时联系对方</p>
    </div>

    <!-- Search Card -->
    <div class="search-card">
      <span class="section-label">搜索筛选</span>
      <el-form :model="query" inline>
        <el-form-item label="处理状态">
          <el-select v-model="query.status" clearable placeholder="全部状态" style="width: 150px">
            <el-option :value="0" label="待处理" />
            <el-option :value="1" label="已处理" />
          </el-select>
        </el-form-item>
        <el-form-item label="留言来源">
          <el-select v-model="query.bizType" clearable placeholder="全部来源" style="width: 160px">
            <el-option value="planner" label="规划师" />
            <el-option value="institution" label="培训机构" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button class="search-btn" @click="handleSearch">查询</el-button>
          <el-button class="reset-btn" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- Action Bar -->
    <div class="action-bar">
      <div class="action-bar-left">
        <span class="total-chip" :class="{ 'has-pending': unhandledCount > 0 }">
          待处理 {{ unhandledCount }} 条
        </span>
        <span class="total-chip">共 {{ total }} 条留言</span>
      </div>
      <el-button class="btn-refresh" @click="loadList">
        <span class="btn-icon-refresh">&#8635;</span> 刷新
      </el-button>
    </div>

    <!-- Table Card -->
    <div class="table-card">
      <el-table :data="list" v-loading="loading" stripe class="teacher-table">
        <el-table-column label="来源" width="110" align="center">
          <template #default="{ row }">
            <span class="status-pill" :class="row.bizType === 'planner' ? 'status-brand' : 'status-alt'">
              {{ row.bizTypeDesc }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="名称" min-width="150">
          <template #default="{ row }">
            <span class="biz-name">{{ row.bizName }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <span class="status-pill" :class="row.status === 0 ? 'status-pending' : 'status-done'">
              {{ row.statusDesc }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="留言内容" min-width="260" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="message-cell">{{ row.message }}</span>
          </template>
        </el-table-column>
        <el-table-column label="联系方式" width="180">
          <template #default="{ row }">
            <div class="contact-cell">
              <div>{{ row.phone }}</div>
              <div v-if="row.wechat" class="contact-sub">微信：{{ row.wechat }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="160" align="center">
          <template #default="{ row }">
            <span class="time-cell">{{ formatTime(row.createdAt) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="center" fixed="right">
          <template #default="{ row }">
            <span class="action-pill action-detail" @click="openDetail(row.id)">查看详情</span>
          </template>
        </el-table-column>
        <template #empty>
          <div class="empty-state">
            <div class="empty-icon">✉</div>
            <p>暂无咨询留言</p>
          </div>
        </template>
      </el-table>

      <div class="custom-pagination">
        <el-pagination
          v-model:current-page="query.page"
          v-model:page-size="query.size"
          :page-sizes="[10, 20, 30, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </div>

    <el-dialog class="uni-dialog" v-model="detailVisible" title="留言详情" width="560px" append-to-body destroy-on-close>
      <div v-loading="detailLoading" class="detail-body">
        <template v-if="detail">
          <div class="detail-row">
            <span class="detail-label">来源</span>
            <span>{{ detail.bizTypeDesc }} · {{ detail.bizName }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">状态</span>
            <span class="status-pill" :class="detail.status === 0 ? 'status-pending' : 'status-done'">
              {{ detail.statusDesc }}
            </span>
          </div>
          <div class="detail-row">
            <span class="detail-label">留言</span>
            <span class="detail-message">{{ detail.message }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">电话</span>
            <span>{{ detail.phone }}</span>
            <el-button link type="primary" @click="copyText(detail.phone, '电话')">复制</el-button>
          </div>
          <div v-if="detail.wechat" class="detail-row">
            <span class="detail-label">微信号</span>
            <span>{{ detail.wechat }}</span>
            <el-button link type="primary" @click="copyText(detail.wechat, '微信号')">复制</el-button>
          </div>
          <div class="detail-row">
            <span class="detail-label">提交时间</span>
            <span>{{ formatTime(detail.createdAt) }}</span>
          </div>
        </template>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
        <el-button
          v-if="detail && detail.status === 0"
          type="primary"
          :loading="handling"
          @click="handleMarkHandled"
        >
          标记已处理
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
/* ===========================
   Page Wrapper
   =========================== */
.page-wrap {
  min-height: 100vh;
  background: linear-gradient(135deg, #fff5f0 0%, #fff7ed 50%, #fff1f2 100%);
  padding: 20px;
  position: relative;
  overflow: hidden;
}
.page-wrap::before,
.page-wrap::after {
  content: '';
  position: absolute;
  width: 320px;
  height: 320px;
  background: url('@/assets/images/logo-main.png') center / contain no-repeat;
  opacity: 0.05;
  pointer-events: none;
  z-index: 0;
}
.page-wrap::before {
  top: -60px;
  right: -60px;
  transform: rotate(18deg);
}
.page-wrap::after {
  bottom: -60px;
  left: -60px;
  transform: rotate(-12deg);
}

/* ===========================
   Page Header
   =========================== */
.page-header {
  position: relative;
  z-index: 1;
  margin-bottom: 20px;
}
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 10px;
  padding: 0;
  border: none;
  background: none;
  color: #9ca3af;
  font-size: 13px;
  cursor: pointer;
  transition: color 0.2s;
}
.back-link:hover {
  color: #f97316;
}
.page-title {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  color: #f97316;
  letter-spacing: 1px;
}
.page-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

/* ===========================
   Search Card
   =========================== */
.search-card {
  position: relative;
  z-index: 1;
  background: #fff;
  border: 1px solid #fb923c;
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 16px;
  box-shadow: 0 2px 12px rgba(249, 115, 22, 0.06);
}
.section-label {
  display: inline-block;
  background: linear-gradient(135deg, #f97316, #fb923c);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 14px;
  border-radius: 10px;
  margin-bottom: 16px;
  letter-spacing: 1px;
}
.search-card :deep(.el-form) {
  margin-top: 4px;
}
.search-card :deep(.el-select .el-input__wrapper) {
  box-shadow: 0 0 0 1px #fed7aa inset;
  border-radius: 8px;
}
.search-card :deep(.el-select:hover .el-input__wrapper) {
  box-shadow: 0 0 0 1px #fb923c inset;
}
.search-card :deep(.el-select .el-input.is-focus .el-input__wrapper) {
  box-shadow: 0 0 0 1px #f97316 inset;
}
.search-btn {
  background: linear-gradient(135deg, #f97316, #fb923c) !important;
  border: none !important;
  color: #fff !important;
  border-radius: 8px !important;
  padding: 8px 22px !important;
  font-weight: 500;
}
.search-btn:hover {
  opacity: 0.9;
}
.reset-btn {
  border: 1px solid #fdba74 !important;
  color: #f97316 !important;
  background: #fff7ed !important;
  border-radius: 8px !important;
  padding: 8px 22px !important;
  font-weight: 500;
}
.reset-btn:hover {
  background: #fff1f2 !important;
  border-color: #f97316 !important;
}

/* ===========================
   Action Bar
   =========================== */
.action-bar {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.action-bar-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.total-chip {
  font-size: 13px;
  color: #9a3412;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  border-radius: 10px;
  padding: 5px 12px;
  font-variant-numeric: tabular-nums;
}
.total-chip.has-pending {
  color: #fff;
  background: linear-gradient(135deg, #f97316, #fb923c);
  border-color: #f97316;
  font-weight: 600;
}
.btn-refresh {
  border: 1px solid #d1d5db !important;
  color: #6b7280 !important;
  background: #fff !important;
  border-radius: 8px !important;
  font-weight: 500;
}
.btn-refresh:hover {
  border-color: #f97316 !important;
  color: #f97316 !important;
  background: #fff7ed !important;
}
.btn-icon-refresh {
  font-size: 15px;
  margin-right: 2px;
}

/* ===========================
   Table Card
   =========================== */
.table-card {
  position: relative;
  z-index: 1;
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 2px 12px rgba(249, 115, 22, 0.06);
  border: 1px solid #fed7aa;
}
.table-card :deep(.el-table) {
  border-radius: 8px;
  overflow: hidden;
}
.table-card :deep(.el-table th.el-table__cell) {
  background: linear-gradient(180deg, #fff7ed, #ffedd5) !important;
  color: #1f2937 !important;
  font-weight: 600;
  font-size: 14px;
  border-bottom: 2px solid #f97316 !important;
  padding: 14px 0;
  white-space: nowrap;
}
.table-card :deep(.el-table th.el-table__cell .cell) {
  color: #1f2937;
}
.table-card :deep(.el-table--striped .el-table__body tr.el-table__row--striped td.el-table__cell) {
  background-color: #fefaf5 !important;
}
.table-card :deep(.el-table__body tr:hover > td.el-table__cell) {
  background-color: #fff5f0 !important;
}
.table-card :deep(.el-table td.el-table__cell .cell) {
  white-space: nowrap;
}
.biz-name {
  font-weight: 600;
  color: #1f2937;
}
.message-cell {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #4b5563;
}
.contact-cell {
  font-size: 13px;
  color: #374151;
  font-variant-numeric: tabular-nums;
}
.contact-sub {
  font-size: 12px;
  color: #9ca3af;
  margin-top: 2px;
}
.time-cell {
  font-size: 13px;
  color: #6b7280;
  font-variant-numeric: tabular-nums;
}

/* Status Pills */
.status-pill {
  display: inline-block;
  padding: 2px 12px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.status-brand {
  background: #fff7ed;
  color: #f97316;
  border: 1px solid #fed7aa;
}
.status-alt {
  background: #f0fdf4;
  color: #059669;
  border: 1px solid #a7f3d0;
}
.status-pending {
  background: #fff7ed;
  color: #f97316;
  border: 1px solid #fed7aa;
}
.status-done {
  background: #ecfdf5;
  color: #059669;
  border: 1px solid #a7f3d0;
}

/* Action Pills */
.action-pill {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
  user-select: none;
}
.action-detail {
  color: #f97316;
  background: #fff7ed;
  border: 1px solid #fed7aa;
}
.action-detail:hover {
  background: #f97316;
  color: #fff;
  transform: translateY(-1px);
}

.empty-state {
  padding: 44px 0;
  text-align: center;
  color: #9ca3af;
  font-size: 13px;
}
.empty-icon {
  width: 44px;
  height: 44px;
  margin: 0 auto 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: #fff7ed;
  border: 1px dashed #fdba74;
  color: #f97316;
  font-size: 20px;
}

/* ===========================
   Custom Pagination
   =========================== */
.custom-pagination {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}
.custom-pagination :deep(.el-pagination .el-pager li.is-active) {
  background: linear-gradient(135deg, #f97316, #fb923c) !important;
  color: #fff !important;
  border-radius: 6px;
  border: none;
}
.custom-pagination :deep(.el-pagination .el-pager li:hover),
.custom-pagination :deep(.el-pagination .btn-prev:hover),
.custom-pagination :deep(.el-pagination .btn-next:hover) {
  color: #f97316;
}

/* ===========================
   Detail Dialog
   =========================== */
.uni-dialog :deep(.el-dialog__header) {
  border-bottom: 2px solid #fb923c;
  padding-bottom: 16px;
  margin-bottom: 4px;
}
.uni-dialog :deep(.el-dialog__title) {
  color: #f97316;
  font-weight: 700;
  font-size: 17px;
}
.uni-dialog :deep(.el-dialog__footer) {
  border-top: 1px solid #fed7aa;
  padding-top: 14px;
}
.uni-dialog :deep(.el-button--primary) {
  background: linear-gradient(135deg, #f97316, #ea580c) !important;
  border: none !important;
  border-radius: 8px !important;
}
.detail-body {
  min-height: 128px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-size: 13px;
}
.detail-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  color: #1f2937;
}
.detail-label {
  width: 68px;
  flex-shrink: 0;
  color: #9ca3af;
}
.detail-message {
  flex: 1;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
