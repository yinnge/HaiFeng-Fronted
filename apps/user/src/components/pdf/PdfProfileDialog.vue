<script setup lang="ts">
// apps/user/src/components/pdf/PdfProfileDialog.vue
// AI 报告生成前的确认壳：不再单独采集 15 项画像字段，统一由「防掉档诊断」弹窗维护，
// 避免两处表单口径打架（学费承受度/政审已改为数值与受控枚举）。
// 保留 visible / @proceed 契约，PdfHistory / PdfReportDetail / PlanDetail 三处调用无需改动。
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { loadArchiveSmart } from '@/utils/gaokaoArchive'
import DiagnosisDialog from '@/components/gaokao/DiagnosisDialog.vue'
import { diagnosisFields } from '@/components/gaokao/diagnosisFields'
import type { GaokaoArchiveForm, GaokaoArchiveVO } from '@/api/gaokao'

const props = defineProps<{ visible: boolean }>()
const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void
  (e: 'proceed'): void
}>()

const loading = ref(false)
const diagnosisVisible = ref(false)
const archive = ref<GaokaoArchiveVO | null>(null)

const totalCount = diagnosisFields.length
const filledCount = computed(() => {
  const a = archive.value as Record<string, unknown> | null
  if (!a) return 0
  return diagnosisFields.filter((f) => {
    const v = a[f.key as string]
    return v !== undefined && v !== null && v !== ''
  }).length
})
const percent = computed(() => (totalCount ? Math.round((filledCount.value / totalCount) * 100) : 0))

async function refreshArchive() {
  loading.value = true
  try {
    const { archive: a } = await loadArchiveSmart()
    archive.value = a
  } catch {
    archive.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => props.visible,
  (v) => {
    if (v) void refreshArchive()
  },
  { immediate: true },
)

function onDiagnosisSaved(form: GaokaoArchiveForm | GaokaoArchiveVO) {
  archive.value = { ...(archive.value || ({} as GaokaoArchiveVO)), ...form } as GaokaoArchiveVO
}

function close() {
  emit('update:visible', false)
}

function handleConfirmAnalyze() {
  emit('proceed')
  close()
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    class="ai-profile-dialog"
    :title="'AI分析档案'"
    width="560px"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    @update:model-value="(v: boolean) => emit('update:visible', v)"
  >
    <div v-loading="loading" class="min-h-[140px]">
      <div class="flex items-start gap-3">
        <div class="w-12 h-12 shrink-0 rounded-xl bg-gradient-to-br from-brand-orange to-red-500 flex items-center justify-center shadow-lg shadow-orange-500/25">
          <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
        <div class="flex-1">
          <p class="text-lg font-bold text-gray-800 leading-snug">请确认是否填写完整个人档案</p>
          <p class="text-sm text-gray-600 mt-1.5 leading-relaxed">
            在「防掉档诊断」中补充政策加分、专项资格、体检与意向偏好后，AI 将结合你的情况生成更精准的志愿分析报告。全部选填，可随时修改。
          </p>
        </div>
      </div>

      <div class="mt-5 rounded-xl bg-gradient-to-r from-orange-50 to-orange-100/60 border border-orange-200 px-4 py-3.5">
        <div class="flex items-center justify-between text-sm text-orange-700 font-medium mb-2">
          <span>个人档案完善度</span>
          <span>当前已填写 <b class="font-bold text-brand-orange">{{ filledCount }}</b> / {{ totalCount }} 项（{{ percent }}%）</span>
        </div>
        <div class="h-2 rounded-full bg-orange-200/70 overflow-hidden">
          <div class="h-full rounded-full bg-gradient-to-r from-brand-orange to-red-500 transition-all" :style="{ width: `${percent}%` }" />
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <button class="btn-secondary px-5 py-2 text-sm" @click="close">取消</button>
        <button class="px-5 py-2 text-sm font-medium text-brand-orange bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100 transition-colors" @click="diagnosisVisible = true">
          去补充档案
        </button>
        <button class="px-6 py-2 text-sm font-semibold text-white bg-gradient-to-r from-brand-orange to-red-500 rounded-lg hover:shadow-lg hover:shadow-orange-500/30 transition-all" @click="handleConfirmAnalyze">
          确认并AI分析
        </button>
      </div>
    </template>

    <!-- 唯一填写入口：防掉档诊断弹窗（覆盖原 15 项 AI 画像 + V102 新增字段） -->
    <DiagnosisDialog
      v-model:visible="diagnosisVisible"
      :archive="archive"
      @saved="onDiagnosisSaved"
    />
  </el-dialog>
</template>

<style scoped>
:deep(.el-dialog__body) {
  padding-top: 12px;
}
:deep(.el-dialog__title) {
  color: #f97316;
  font-weight: 700;
  font-size: 18px;
}
</style>
