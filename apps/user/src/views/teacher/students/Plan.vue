<script setup lang="ts">
// apps/user/src/views/teacher/students/Plan.vue
// 教师查看学生志愿表（专业组 + 专业明细 + xlsx 导出）
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  getStudentDetail,
  getStudentPlanGroups,
  getStudentPlanGroupMajors,
  generateStudentExport,
  downloadStudentExport,
  type TeacherStudentVO,
} from '@/api/teacher'
import type { WishPlanGroupVO, WishPlanMajorVO } from '@/api/wish-plan'

const route = useRoute()
const router = useRouter()
const studentId = computed(() => String(route.params.studentId || ''))

const student = ref<TeacherStudentVO | null>(null)
const groups = ref<WishPlanGroupVO[]>([])
const majorsByGroup = ref<Record<string, WishPlanMajorVO[]>>({})
const loading = ref(false)
const exporting = ref(false)
const expandedGroupId = ref<string | null>(null)

const levelColors: Record<string, string> = {
  搏: '#EF4444',
  冲: '#F97316',
  稳: '#EAB308',
  保: '#22C55E',
  垫: '#3B82F6',
  禁: '#94A3B8',
  缺: '#94A3B8',
}

const planId = computed(() => (groups.value.length ? String(groups.value[0].planId) : ''))

async function loadStudent() {
  try {
    const res = await getStudentDetail(studentId.value)
    student.value = res.data.data
  } catch (e: any) {
    ElMessage.error(e?.message || '加载学生信息失败')
  }
}

async function loadGroups() {
  loading.value = true
  try {
    const res = await getStudentPlanGroups(studentId.value, { page: 1, size: 100 })
    groups.value = res.data.data?.records || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载志愿表失败')
  } finally {
    loading.value = false
  }
}

async function toggleGroup(groupSnapshotId: string) {
  if (expandedGroupId.value === groupSnapshotId) {
    expandedGroupId.value = null
    return
  }
  expandedGroupId.value = groupSnapshotId
  if (majorsByGroup.value[groupSnapshotId]) return
  try {
    const res = await getStudentPlanGroupMajors(studentId.value, groupSnapshotId, { page: 1, size: 100 })
    majorsByGroup.value[groupSnapshotId] = res.data.data?.records || []
  } catch (e: any) {
    ElMessage.error(e?.message || '加载专业明细失败')
  }
}

async function handleExport() {
  if (!planId.value) return
  exporting.value = true
  try {
    const genRes = await generateStudentExport(studentId.value, planId.value)
    const file = genRes.data.data?.fileName
    if (!file) {
      ElMessage.error('生成导出文件失败')
      return
    }
    const blobRes = await downloadStudentExport(studentId.value, planId.value, file)
    const blob = blobRes.data instanceof Blob
      ? blobRes.data
      : new Blob([blobRes.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = file
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success('导出成功')
  } catch (e: any) {
    ElMessage.error(e?.message || '导出失败')
  } finally {
    exporting.value = false
  }
}

function goFill() {
  router.push(`/teacher/students/${studentId.value}/fill`)
}

function goBack() {
  router.push('/teacher/students')
}

onMounted(() => {
  void loadStudent()
  void loadGroups()
})
</script>

<template>
  <div class="min-h-screen flex flex-col bg-gradient-to-b from-brand-gray-50 to-white">
    <main class="flex-1 container mx-auto px-6 py-8 max-w-7xl">
      <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-800">
            {{ student?.name || '学生' }}的志愿表
          </h1>
          <p class="text-sm text-gray-500 mt-1">
            {{ student?.gaokaoProvince }} · {{ student?.gaokaoYear }}年 · {{ student?.score }}分 ·
            {{ student?.rank ?? '-' }}位 · 共 {{ groups.length }} 个专业组
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <el-button @click="goBack">返回学生列表</el-button>
          <el-button @click="goFill">继续填报</el-button>
          <el-button type="primary" :loading="exporting" :disabled="!groups.length" @click="handleExport">
            导出 XLSX
          </el-button>
        </div>
      </div>

      <div v-loading="loading" class="space-y-4">
        <div
          v-for="(group, idx) in groups"
          :key="group.id"
          class="rounded-2xl border border-brand-orange/25 bg-white overflow-hidden shadow-card"
        >
          <button
            type="button"
            class="w-full px-5 py-4 flex flex-wrap items-center gap-3 text-left hover:bg-orange-50/40 transition-colors"
            @click="toggleGroup(String(group.id))"
          >
            <span class="inline-flex h-7 w-7 items-center justify-center rounded-full bg-brand-orange/10 text-brand-orange text-xs font-bold">
              {{ idx + 1 }}
            </span>
            <span class="text-base font-bold text-gray-800">{{ group.universityName }}</span>
            <span class="text-sm text-gray-500">{{ group.groupName }}</span>
            <span class="text-xs text-gray-400">{{ group.cityName }}</span>
            <span
              class="ml-auto inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
              :style="{ backgroundColor: levelColors[group.levelShort || '缺'] || '#94A3B8' }"
            >
              {{ group.levelShort || '缺' }}
            </span>
            <span class="text-xs text-gray-400">{{ group.majorCount }} 个专业</span>
            <span class="text-xs text-brand-orange">{{ expandedGroupId === String(group.id) ? '收起 ▲' : '展开 ▼' }}</span>
          </button>

          <div v-if="expandedGroupId === String(group.id)" class="border-t border-gray-100 px-5 py-3">
            <div
              v-for="major in majorsByGroup[String(group.id)] || []"
              :key="major.id"
              class="flex flex-wrap items-center gap-3 py-2.5 border-b border-gray-50 last:border-b-0"
            >
              <span class="text-sm font-semibold text-gray-800">{{ major.majorName }}</span>
              <span class="text-xs text-gray-400">{{ major.majorCode }}</span>
              <span
                class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
                :style="{ backgroundColor: levelColors[major.levelShort] || '#94A3B8' }"
              >
                {{ major.levelShort || '缺' }}
              </span>
              <span v-if="major.duration" class="text-xs text-gray-400">{{ major.duration }}</span>
              <span v-if="major.constraints?.length" class="text-xs text-amber-600">
                {{ major.constraints.join('，') }}
              </span>
            </div>
            <div v-if="!(majorsByGroup[String(group.id)] || []).length" class="py-4 text-center text-xs text-gray-400">
              暂无专业明细
            </div>
          </div>
        </div>

        <div v-if="!loading && groups.length === 0" class="text-center py-20 text-sm text-gray-400">
          该学生尚未填报专业，请先点击「继续填报」选择专业组
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
:deep(.el-pagination.is-background .el-pager li.is-active) {
  background-color: #f97316;
}
</style>
