<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Loading } from '@element-plus/icons-vue'
import {
  getPdfRecords,
  downloadPdf,
  deletePdfRecord,
  savePdfFile,
  type PdfRecordListVO,
} from '@/api/pdf-report'
import PdfGenerateDialog from '@/components/pdf/PdfGenerateDialog.vue'
import PdfProfileDialog from '@/components/pdf/PdfProfileDialog.vue'
import { usePdfQuota } from '@/composables/usePdfQuota'
import { getMyPlans } from '@/api/wish-plan'

const router = useRouter()
const route = useRoute()
const planId = route.params.planId as string

const { quota, loadQuota } = usePdfQuota()

const loading = ref(false)
const records = ref<PdfRecordListVO[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

// SSE 重新生成弹窗
const showGenerateDialog = ref(false)
const regenerateRecordId = ref('')

// 重新生成前先确认/完善 AI 分析档案
const showProfileDialog = ref(false)
const pendingRegenerate = ref<PdfRecordListVO | null>(null)

const statusMap: Record<number, { label: string; color: string; bg: string }> = {
  0: { label: '生成中', color: 'text-blue-600', bg: 'bg-blue-50' },
  1: { label: '成功', color: 'text-green-600', bg: 'bg-green-50' },
  2: { label: '失败', color: 'text-red-600', bg: 'bg-red-50' },
}

onMounted(() => {
  loadRecords()
  loadQuota()
})

async function loadRecords() {
  loading.value = true
  try {
    const res = await getPdfRecords({
      page: page.value,
      size: pageSize.value,
      planId,
    })
    records.value = res.data.data.records
    total.value = res.data.data.total
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

function handlePageChange(val: number) {
  page.value = val
  loadRecords()
}

async function handleDownload(record: PdfRecordListVO) {
  try {
    const { blob, filename } = await downloadPdf(String(record.id))
    savePdfFile(blob, filename)
    ElMessage.success('下载完成')
  } catch (e: any) {
    ElMessage.error(e?.message || '下载失败')
  }
}

async function handleRegenerate(record: PdfRecordListVO) {
  const word = record.status === 1 ? '重新生成将消耗1次配额，确定？' : '确定重新生成？'
  try {
    await ElMessageBox.confirm(word, '重新生成', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: record.status === 1 ? 'warning' : 'info',
    })
    pendingRegenerate.value = record
    showProfileDialog.value = true
  } catch {}
}

// 档案弹窗确认后，继续打开重新生成弹窗
function handleProfileProceed() {
  showProfileDialog.value = false
  if (pendingRegenerate.value) {
    regenerateRecordId.value = String(pendingRegenerate.value.id)
    showGenerateDialog.value = true
  }
  pendingRegenerate.value = null
}

async function handleDelete(record: PdfRecordListVO) {
  try {
    await ElMessageBox.confirm('确定删除该报告记录？删除后不可恢复。', '删除确认', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await deletePdfRecord(String(record.id))
    ElMessage.success('删除成功')
    loadRecords()
  } catch (e: any) {
    if (e !== 'cancel' && e?.message) {
      ElMessage.error(e.message)
    }
  }
}

function handleGenerateSuccess() {
  loadRecords()
  loadQuota()
}

// 前往 AI 分析：跳转志愿表列表；若无任何志愿表则提示先选择
async function goAiAnalysis() {
  try {
    const res = await getMyPlans()
    const plans = (res.data.data as unknown[]) || []
    router.push('/gaokao/plans')
    if (plans.length === 0) {
      ElMessageBox.alert('请先选择志愿表进行AI分析', '提示', {
        confirmButtonText: '我知道了',
        type: 'warning',
      })
    }
  } catch (e: any) {
    router.push('/gaokao/plans')
  }
}

function formatTime(dateStr: string) {
  try {
    const d = new Date(dateStr)
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dateStr
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 to-white">
    <main class="flex-1 container mx-auto px-6 py-8 max-w-4xl">
      <!-- PDF 导出配额提示 + 前往 AI 分析 -->
      <div class="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <div class="flex items-center gap-2 text-sm">
          <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 text-orange-600 font-medium">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            剩余 PDF 导出次数：{{ quota.remaining }} 次
          </span>
          <span class="text-gray-400 text-xs">（累计获赠 {{ quota.totalGranted }} 次 · 已用 {{ quota.used }} 次）</span>
        </div>
        <button
          class="btn-brand px-4 py-2 text-sm shrink-0"
          @click="goAiAnalysis"
        >
          前往AI分析
        </button>
      </div>

      <div v-if="loading" class="flex justify-center py-20">
        <el-icon class="is-loading text-4xl text-violet-500"><Loading /></el-icon>
      </div>

      <div v-else-if="records.length === 0" class="text-center py-20">
        <div class="text-gray-300 mb-4">
          <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <p class="text-gray-400 text-lg">暂无报告记录</p>
        <p class="text-gray-300 text-sm mt-2">在志愿表详情页点击「AI智能分析」生成报告</p>
      </div>

      <div v-else class="space-y-3">
        <div
          v-for="record in records"
          :key="record.id"
          class="bg-white rounded-xl border border-gray-100 p-5 hover:shadow-md transition-shadow"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3 min-w-0">
              <!-- 状态指示 -->
              <span
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                :class="[statusMap[record.status]?.bg, statusMap[record.status]?.color]"
              >
                <span
                  v-if="record.status === 0"
                  class="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"
                />
                <svg v-else-if="record.status === 1" class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
                <svg v-else class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
                {{ statusMap[record.status]?.label }}
              </span>

              <div class="min-w-0">
                <div class="text-sm font-medium text-gray-800 truncate">{{ record.planName }}</div>
                <div class="text-xs text-gray-400 mt-0.5">{{ formatTime(record.createdAt) }}</div>
              </div>
            </div>

            <!-- 操作按钮 -->
            <div class="flex items-center gap-2 shrink-0 ml-4">
              <!-- 生成中 -->
              <template v-if="record.status === 0">
                <span class="text-sm text-blue-500 flex items-center gap-1.5">
                  <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  等待...
                </span>
              </template>

              <!-- 成功 -->
              <template v-else-if="record.status === 1">
                <button
                  class="px-3 py-1.5 text-xs font-medium text-violet-600 bg-violet-50 rounded-lg hover:bg-violet-100 transition-colors"
                  @click="router.push(`/gaokao/pdf-report/${record.id}`)"
                >
                  查看报告
                </button>
                <button
                  class="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                  @click="handleDownload(record)"
                >
                  下载PDF
                </button>
                <button
                  class="px-3 py-1.5 text-xs font-medium text-orange-600 bg-orange-50 rounded-lg hover:bg-orange-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  :disabled="quota.remaining <= 0"
                  :title="quota.remaining <= 0 ? 'PDF导出次数已用完，请开通/续费会员或联系管理员' : ''"
                  @click="handleRegenerate(record)"
                >
                  重新生成
                </button>
                <button
                  class="px-3 py-1.5 text-xs font-medium text-red-500 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                  @click="handleDelete(record)"
                >
                  删除
                </button>
              </template>

              <!-- 失败 -->
              <template v-else-if="record.status === 2">
                <button
                  class="px-3 py-1.5 text-xs font-medium text-orange-600 bg-orange-50 rounded-lg hover:bg-orange-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  :disabled="quota.remaining <= 0"
                  :title="quota.remaining <= 0 ? 'PDF导出次数已用完，请开通/续费会员或联系管理员' : ''"
                  @click="handleRegenerate(record)"
                >
                  重新生成
                </button>
                <button
                  class="px-3 py-1.5 text-xs font-medium text-red-500 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                  @click="handleDelete(record)"
                >
                  删除
                </button>
              </template>
            </div>
          </div>
        </div>

        <!-- 分页 -->
        <div v-if="total > pageSize" class="flex justify-center pt-4">
          <el-pagination
            :current-page="page"
            :page-size="pageSize"
            :total="total"
            layout="prev, pager, next"
            @current-change="handlePageChange"
          />
        </div>
      </div>
    </main>

    <!-- 重新生成弹窗 -->
    <PdfGenerateDialog
      v-model:visible="showGenerateDialog"
      :plan-id="planId"
      :is-regenerate="true"
      :record-id="regenerateRecordId"
      @success="handleGenerateSuccess"
    />

    <!-- 重新生成前：AI 分析档案确认/填写 -->
    <PdfProfileDialog
      v-model:visible="showProfileDialog"
      @proceed="handleProfileProceed"
    />
  </div>
</template>
