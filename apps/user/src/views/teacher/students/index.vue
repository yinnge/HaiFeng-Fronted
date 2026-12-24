<script setup lang="ts">
// apps/user/src/views/teacher/students/index.vue
// 教师学生管理：展示全部学生，新建/编辑/删除学生，进入代填或查看志愿表
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getStudentPage,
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
    const { getStudentDetail } = await import('@/api/teacher')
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
  <div class="min-h-screen flex flex-col bg-gradient-to-b from-brand-gray-50 to-white">
    <main class="flex-1 container mx-auto px-6 py-8 max-w-7xl">
      <!-- 标题区 -->
      <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">学生管理</h1>
          <p class="text-sm text-gray-500 mt-1">
            创建学生并填写高考档案，按学生分数筛选专业组、代填志愿表；创建学生数量不限
          </p>
        </div>
        <button type="button" class="btn-brand px-5 py-2.5 text-sm flex items-center gap-1.5 shrink-0" @click="openCreate">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
          </svg>
          新建学生
        </button>
      </div>

      <!-- 搜索卡片 -->
      <div class="rounded-2xl border border-brand-orange/25 bg-white p-4 mb-5 shadow-card">
        <div class="flex flex-wrap items-center gap-3">
          <el-input
            v-model="query.name"
            placeholder="搜索学生姓名"
            clearable
            class="!w-64"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
          <el-button type="primary" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
          <span class="ml-auto text-xs text-gray-400">共 {{ total }} 名学生</span>
        </div>
      </div>

      <!-- 学生表格 -->
      <div class="rounded-2xl border border-brand-orange/25 bg-white overflow-hidden shadow-card">
        <el-table v-loading="loading" :data="students" stripe style="width: 100%">
          <el-table-column prop="name" label="学生姓名" min-width="120">
            <template #default="{ row }">
              <span class="font-semibold text-gray-800">{{ row.name }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="gaokaoProvince" label="省份" width="100" />
          <el-table-column prop="gaokaoYear" label="年份" width="100" />
          <el-table-column prop="score" label="分数" width="100" />
          <el-table-column prop="subjectType" label="选科" min-width="110" />
          <el-table-column label="志愿表" width="120">
            <template #default="{ row }">
              <span
                class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
                :class="row.hasPlan
                  ? 'bg-brand-orange/10 text-brand-orange'
                  : 'bg-gray-100 text-gray-500'"
              >
                {{ row.hasPlan ? '已填报' : '未填报' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="280" fixed="right">
            <template #default="{ row }">
              <div class="flex flex-wrap items-center gap-2">
                <el-button type="primary" link @click="goFill(row)">填报志愿</el-button>
                <el-button type="primary" link :disabled="!row.hasPlan" @click="goPlan(row)">查看志愿表</el-button>
                <el-button link @click="openEdit(row)">编辑档案</el-button>
                <el-button type="danger" link @click="handleDelete(row)">删除</el-button>
              </div>
            </template>
          </el-table-column>
          <template #empty>
            <div class="py-12 text-center text-sm text-gray-400">
              暂无学生，点击右上角「新建学生」开始填报
            </div>
          </template>
        </el-table>

        <!-- 分页贴右 -->
        <div class="flex justify-end px-4 py-3 border-t border-gray-100">
          <el-pagination
            v-model:current-page="query.page"
            v-model:page-size="query.size"
            :page-sizes="[10, 20, 50]"
            :total="total"
            layout="total, sizes, prev, pager, next"
            background
            @current-change="loadStudents"
            @size-change="handleSearch"
          />
        </div>
      </div>
    </main>

    <TeacherStudentFormDialog
      v-model:visible="dialogVisible"
      :student="editingStudent"
      @saved="loadStudents"
    />
  </div>
</template>

<style scoped>
:deep(.el-table th.el-table__cell) {
  background: linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%);
  color: #9a3412;
  font-weight: 700;
}
:deep(.el-pagination.is-background .el-pager li.is-active) {
  background-color: #f97316;
}
</style>
