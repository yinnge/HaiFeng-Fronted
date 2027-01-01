<script setup lang="ts">
// apps/user/src/views/teacher/students/index.vue
// 教师学生管理：展示全部学生，新建/编辑/删除学生，进入代填或查看志愿表
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getStudentPage,
  getStudentDetail,
  deleteStudent,
  type TeacherStudentListVO,
  type TeacherStudentVO,
} from '@/api/teacher'
import TeacherStudentFormDialog from '@/components/teacher/TeacherStudentFormDialog.vue'

const router = useRouter()

const loading = ref(false)
const students = ref<TeacherStudentListVO[]>([])
const total = ref(0)
const query = reactive({
  name: '',
  page: 1,
  size: 10,
})

const dialogVisible = ref(false)
const editingStudent = ref<TeacherStudentVO | null>(null)

async function loadStudents() {
  loading.value = true
  try {
    const res = await getStudentPage({
      page: query.page,
      size: query.size,
      name: query.name.trim() || undefined,
    })
    students.value = res.data.data?.records || []
    total.value = res.data.data?.total || 0
  } catch (e: any) {
    ElMessage.error(e?.message || '加载学生列表失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.page = 1
  void loadStudents()
}

function handleReset() {
  query.name = ''
  query.page = 1
  void loadStudents()
}

function openCreate() {
  editingStudent.value = null
  dialogVisible.value = true
}

async function openEdit(row: TeacherStudentListVO) {
  try {
    // 弹窗只需姓名 + 档案，调用列表中的摘要不足以回填选科/批次，实时拉详情
    const res = await getStudentDetail(String(row.id))
    if (res.data.code !== 200) {
      ElMessage.error(res.data.msg || '获取学生详情失败')
      return
    }
    editingStudent.value = res.data.data
    dialogVisible.value = true
  } catch (e: any) {
    ElMessage.error(e?.message || '获取学生详情失败')
  }
}

async function handleDelete(row: TeacherStudentListVO) {
  try {
    await ElMessageBox.confirm(
      `确定删除学生「${row.name}」吗？将同时清空该学生的志愿表，此操作不可恢复。`,
      '删除学生',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  try {
    await deleteStudent(String(row.id))
    ElMessage.success('已删除')
    if (students.value.length === 1 && query.page > 1) query.page -= 1
    await loadStudents()
  } catch (e: any) {
    ElMessage.error(e?.message || '删除失败')
  }
}

function goFill(row: TeacherStudentListVO) {
  router.push(`/teacher/students/${row.id}/fill`)
}

function goPlan(row: TeacherStudentListVO) {
  router.push(`/teacher/students/${row.id}/plan`)
}

onMounted(() => {
  void loadStudents()
})
</script>

<template>
  <div class="page-wrap">
    <!-- Page Header -->
    <div class="page-header">
      <h2 class="page-title">学生管理</h2>
      <p class="page-subtitle">创建学生并填写高考档案，按学生分数筛选专业组、代填志愿表；创建学生数量不限</p>
    </div>

    <!-- Search Card -->
    <div class="search-card">
      <span class="section-label">搜索筛选</span>
      <el-form :model="query" inline>
        <el-form-item label="学生姓名">
          <el-input
            v-model="query.name"
            placeholder="学生姓名模糊搜索"
            clearable
            style="width: 220px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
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
        <el-button class="btn-add" @click="openCreate">
          <span class="btn-icon">+</span> 新建学生
        </el-button>
        <span class="total-chip">共 {{ total }} 名学生</span>
      </div>
      <el-button class="btn-refresh" @click="loadStudents">
        <span class="btn-icon-refresh">&#8635;</span> 刷新
      </el-button>
    </div>

    <!-- Table Card -->
    <div class="table-card">
      <el-table :data="students" v-loading="loading" stripe class="teacher-table">
        <el-table-column label="学生姓名" min-width="150">
          <template #default="{ row }">
            <div class="student-cell">
              <span class="student-avatar">{{ String(row.name || '?').slice(0, 1) }}</span>
              <span class="student-name">{{ row.name }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="gaokaoProvince" label="省份" width="100" align="center" />
        <el-table-column prop="gaokaoYear" label="年份" width="100" align="center" />
        <el-table-column label="分数" width="100" align="center">
          <template #default="{ row }">
            <span class="score-num">{{ row.score ?? '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="subjectType" label="选科" width="110" align="center" />
        <el-table-column label="志愿表" width="110" align="center">
          <template #default="{ row }">
            <span class="status-pill" :class="row.hasPlan ? 'status-active' : 'status-idle'">
              {{ row.hasPlan ? '已填报' : '未填报' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="360" align="center" fixed="right">
          <template #default="{ row }">
            <div class="action-pills">
              <span class="action-pill action-fill" @click="goFill(row)">填报志愿</span>
              <span
                class="action-pill"
                :class="row.hasPlan ? 'action-detail' : 'action-disabled'"
                @click="row.hasPlan && goPlan(row)"
              >查看志愿表</span>
              <span class="action-pill action-edit" @click="openEdit(row)">编辑档案</span>
              <span class="action-pill action-delete" @click="handleDelete(row)">删除</span>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <div class="empty-state">
            <div class="empty-icon">＋</div>
            <p>暂无学生，点击「新建学生」开始填报</p>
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
          @current-change="loadStudents"
          @size-change="handleSearch"
        />
      </div>
    </div>

    <TeacherStudentFormDialog
      v-model:visible="dialogVisible"
      :student="editingStudent"
      @saved="loadStudents"
    />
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
.search-card :deep(.el-input__wrapper) {
  box-shadow: 0 0 0 1px #fed7aa inset;
  border-radius: 8px;
}
.search-card :deep(.el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px #fb923c inset;
}
.search-card :deep(.el-input.is-focus .el-input__wrapper) {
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
.btn-add {
  background: linear-gradient(135deg, #f97316, #ea580c) !important;
  border: none !important;
  color: #fff !important;
  border-radius: 8px !important;
  padding: 8px 18px !important;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3);
}
.btn-add:hover {
  box-shadow: 0 4px 14px rgba(249, 115, 22, 0.45);
  opacity: 0.95;
}
.btn-icon {
  font-size: 16px;
  margin-right: 2px;
  font-weight: 700;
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

.student-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}
.student-avatar {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: linear-gradient(135deg, #f97316, #fb923c);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}
.student-name {
  font-weight: 600;
  color: #1f2937;
}
.score-num {
  font-weight: 700;
  color: #c2410c;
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
.status-active {
  background: #fff7ed;
  color: #f97316;
  border: 1px solid #fed7aa;
}
.status-idle {
  background: #f3f4f6;
  color: #9ca3af;
  border: 1px solid #e5e7eb;
}

/* Action Pills：单行不换行 */
.action-pills {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
}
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
.action-pill:hover {
  transform: translateY(-1px);
}
.action-fill {
  color: #fff;
  background: linear-gradient(135deg, #f97316, #fb923c);
  border: 1px solid #f97316;
}
.action-fill:hover {
  box-shadow: 0 3px 10px rgba(249, 115, 22, 0.35);
}
.action-detail {
  color: #f97316;
  background: #fff7ed;
  border: 1px solid #fed7aa;
}
.action-detail:hover {
  background: #f97316;
  color: #fff;
}
.action-edit {
  color: #c2410c;
  background: #fff;
  border: 1px solid #fdba74;
}
.action-edit:hover {
  background: #ffedd5;
  color: #9a3412;
}
.action-disabled {
  color: #d1d5db;
  background: #f9fafb;
  border: 1px solid #e5e7eb;
  cursor: not-allowed;
}
.action-disabled:hover {
  transform: none;
}
.action-delete {
  color: #ef4444;
  background: #fef2f2;
  border: 1px solid #fecaca;
}
.action-delete:hover {
  background: #ef4444;
  color: #fff;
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
  font-size: 22px;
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
</style>
