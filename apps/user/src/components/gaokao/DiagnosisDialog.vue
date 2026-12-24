<script setup lang="ts">
// apps/user/src/components/gaokao/DiagnosisDialog.vue
// 「防掉档诊断」补充档案弹窗：与基础档案弹窗分离，全部选填、逐字段 hover 说明。
// 保存时读取完整档案 → 合并本次填写项 → 整包提交（避免后端覆盖式 saveArchive 丢字段）。
// 政策加分改动后自动按「文化分 + 加分」重新查询位次，并同步 rankSource。
import { reactive, ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getRank,
  type GaokaoArchiveForm,
  type GaokaoArchiveVO,
} from '@/api/gaokao'
import { loadArchiveSmart, saveArchiveSmart } from '@/utils/gaokaoArchive'
import {
  diagnosisGroups,
  diagnosisFields,
  triBoolToValue,
  valueToTriBool,
  normalizeOptions,
} from './diagnosisFields'

const props = defineProps<{
  visible: boolean
  /** 当前页面已加载的档案（可为 null，打开时会重新读取最新档案） */
  archive: GaokaoArchiveVO | null
}>()

const emit = defineEmits<{
  (e: 'update:visible', val: boolean): void
  /** 诊断档案保存成功，携带完整档案 */
  (e: 'saved', form: GaokaoArchiveVO | GaokaoArchiveForm): void
}>()

/** 全部诊断字段的字符串表单态（数字/日期/三态布尔统一用字符串承载，便于清空） */
const form = reactive<Record<string, string>>({})
/** 打开弹窗时读到的完整档案，保存时作为底包合并 */
const baseArchive = ref<GaokaoArchiveVO | GaokaoArchiveForm | null>(null)
/** 当前位次（政策加分自动重查时更新） */
const currentRank = ref<number>(0)
const loading = ref(false)
const saving = ref(false)
/** 回填期间挂起政策加分自动查位次 watch */
let initializing = false

function resetForm() {
  for (const f of diagnosisFields) {
    form[f.key as string] = ''
  }
}

function fillFromArchive(archive: GaokaoArchiveVO | GaokaoArchiveForm | null) {
  initializing = true
  resetForm()
  baseArchive.value = archive ? { ...archive } : null
  currentRank.value = archive?.rank || 0
  if (archive) {
    for (const f of diagnosisFields) {
      const key = f.key as keyof GaokaoArchiveForm
      const raw = (archive as GaokaoArchiveForm)[key]
      if (raw == null || raw === '') continue
      if (f.type === 'tri-bool') {
        form[f.key as string] = valueToTriBool(raw as boolean | null)
      } else {
        form[f.key as string] = String(raw)
      }
    }
  }
  // 等本轮响应式更新结束再放开政策加分联动
  setTimeout(() => { initializing = false }, 0)
}

watch(
  () => props.visible,
  async (visible) => {
    if (!visible) return
    loading.value = true
    try {
      const { archive } = await loadArchiveSmart()
      fillFromArchive(archive || props.archive)
    } catch {
      fillFromArchive(props.archive)
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

/** 政策加分变更：按「文化分 + 加分」自动重查位次（仅在已有基础档案时执行） */
watch(
  () => form.policyBonus,
  async (val) => {
    if (initializing || !baseArchive.value) return
    const bonus = Number(val || 0)
    if (!Number.isFinite(bonus) || bonus < 0 || bonus > 50) return
    const base = baseArchive.value
    if (!base.gaokaoProvince || !base.gaokaoYear || !base.subjectType || !base.score) return
    // 用户已明确标记位次来源为「用户自定义」时，不自动覆盖手填位次
    if (form.rankSource === '用户自定义') return
    try {
      const subjectType = base.subjectType === '物理' ? '物理类'
        : base.subjectType === '历史' ? '历史类'
          : base.subjectType
      const res = await getRank({
        province: base.gaokaoProvince,
        year: base.gaokaoYear,
        subjectType,
        score: base.score,
        policyBonus: bonus,
      })
      const data = res.data.data
      if (data?.lookupStatus === 'FOUND' && data.rank != null) {
        currentRank.value = data.rank
        form.rankSource = '系统查询'
        ElMessage.info(
          `已按投档总分 ${base.score + bonus} 分重新查询位次：${data.rank} 名`
        )
      } else if (data && data.lookupStatus && data.lookupStatus !== 'FOUND') {
        ElMessage.warning(data.message || '位次未知，概率不可用')
      }
    } catch {
      // 查位次接口异常，保留原手填位次并标记来源
      if (!form.rankSource) form.rankSource = '用户自定义'
    }
  },
)

/** 已填写项数（空串视为未填；数值 0 视为已填，如政策加分 0） */
const filledCount = computed(() =>
  diagnosisFields.filter((f) => {
    const v = form[f.key as string]
    return v !== undefined && v !== ''
  }).length,
)
const totalCount = diagnosisFields.length
const progressPercent = computed(() =>
  totalCount ? Math.round((filledCount.value / totalCount) * 100) : 0,
)

function groupFilledCount(fields: typeof diagnosisFields): number {
  return fields.filter((f) => {
    const v = form[f.key as string]
    return v !== undefined && v !== ''
  }).length
}

/** 校验数值范围与正则格式，返回错误提示（null 表示通过） */
function validateFields(): string | null {
  for (const f of diagnosisFields) {
    const raw = form[f.key as string]
    if (raw === '' || raw == null) continue
    if (f.type === 'number') {
      const num = Number(raw)
      if (!Number.isFinite(num)) return `「${f.label}」请填写有效数字`
      if (f.min != null && num < f.min) return `「${f.label}」不能小于 ${f.min}`
      if (f.max != null && num > f.max) return `「${f.label}」不能大于 ${f.max}`
    }
    if (f.key === 'householdCountyCode' || f.key === 'schoolCountyCode') {
      if (!/^\d{6}$/.test(raw)) return `「${f.label}」须为 6 位数字行政区划代码`
    }
    if (f.key === 'ethnicity' && !/^\d{2}$/.test(raw)) {
      return '「民族」请选择下拉选项'
    }
  }
  return null
}

/** 组装整包档案：底包 + 本次诊断字段（空值写 undefined，不误覆盖为 0/false） */
function buildPayload(): GaokaoArchiveForm {
  const payload: Record<string, unknown> = { ...(baseArchive.value || {}) }
  payload.rank = currentRank.value || payload.rank
  for (const f of diagnosisFields) {
    const key = f.key as string
    const raw = form[key]
    if (raw === '' || raw == null) {
      // 政策加分留空按 0（DB NOT NULL DEFAULT 0）；其余留空不提交，避免覆盖旧值
      if (f.key === 'policyBonus') payload[key] = 0
      continue
    }
    if (f.type === 'number') {
      payload[key] = Number(raw)
    } else if (f.type === 'tri-bool') {
      const boolVal = triBoolToValue(raw)
      if (boolVal !== undefined) payload[key] = boolVal
    } else {
      payload[key] = raw
    }
  }
  // 清理旧字段残留，避免前端历史 localStorage 里的 scoreEnglish 被误提交
  delete payload.scoreEnglish
  return payload as unknown as GaokaoArchiveForm
}

async function handleSave() {
  const error = validateFields()
  if (error) {
    ElMessage.warning(error)
    return
  }
  saving.value = true
  try {
    const payload = buildPayload()
    const res = await saveArchiveSmart(payload)
    if (res.canceled) return
    ElMessage.success(res.toServer ? '诊断档案已保存' : '诊断档案已本地保存（登录后自动同步）')
    emit('saved', payload)
    emit('update:visible', false)
  } catch (e: any) {
    ElMessage.error(e?.message || '保存诊断档案失败')
  } finally {
    saving.value = false
  }
}

function close() {
  emit('update:visible', false)
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    width="min(880px, calc(100vw - 24px))"
    top="5vh"
    class="diagnosis-dialog"
    modal-class="diagnosis-overlay"
    append-to-body
    :close-on-click-modal="false"
    @close="close"
  >
    <template #header>
      <div class="dg-header">
        <span class="dg-header-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        </span>
        <div class="dg-header-text">
          <p class="dg-header-title">防掉档诊断 · <span>个人档案补充</span></p>
          <p class="dg-header-sub">全部选填，把鼠标移到每个字段名称上可查看填写说明；填得越全，越能避开体检、加分与专项条件导致的退档</p>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="dg-body">
      <!-- 完成度进度 -->
      <div class="dg-progress">
        <div class="dg-progress-top">
          <span class="dg-progress-label">档案完善度</span>
          <span class="dg-progress-count">已填写 <b>{{ filledCount }}</b> / {{ totalCount }} 项</span>
        </div>
        <div class="dg-progress-track">
          <div class="dg-progress-bar" :style="{ width: `${progressPercent}%` }" />
        </div>
      </div>

      <!-- 分组表单：两列网格，每行字段 label 整块 hover 显示说明 -->
      <section v-for="(group, gIdx) in diagnosisGroups" :key="group.title" class="dg-group">
        <div class="dg-group-head">
          <span class="dg-group-num">{{ gIdx + 1 }}</span>
          <div class="dg-group-text">
            <h4 class="dg-group-title">{{ group.title }}</h4>
            <p class="dg-group-desc">{{ group.desc }}</p>
          </div>
          <span class="dg-group-count">{{ groupFilledCount(group.fields) }}/{{ group.fields.length }}</span>
        </div>

        <div class="dg-grid">
          <div
            v-for="field in group.fields"
            :key="field.key as string"
            class="dg-field"
            :class="{ 'dg-field-full': field.span === 2 }"
          >
            <!-- 每个字段的文字标签整块包在 el-tooltip 内，hover 文字或 ? 图标均浮出说明 -->
            <el-tooltip :content="field.tip" placement="top" effect="dark" :show-after="120">
              <label class="dg-label">
                <span>{{ field.label }}</span>
                <svg class="dg-tip-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="7.5" x2="12" y2="13" />
                  <line x1="12" y1="16.5" x2="12.01" y2="16.5" />
                </svg>
                <span class="dg-optional">选填</span>
              </label>
            </el-tooltip>

            <!-- 下拉单选（民族 57 项支持搜索） -->
            <el-select
              v-if="field.type === 'select'"
              v-model="form[field.key as string]"
              :placeholder="field.placeholder || '请选择'"
              clearable
              :filterable="field.key === 'ethnicity'"
              class="dg-control"
              popper-class="dg-select-popper"
            >
              <el-option
                v-for="opt in normalizeOptions(field.options)"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>

            <!-- 是 / 否 / 未填 三态单选 -->
            <el-radio-group
              v-else-if="field.type === 'tri-bool'"
              v-model="form[field.key as string]"
              class="dg-radio-group"
            >
              <el-radio
                v-for="opt in normalizeOptions(field.options)"
                :key="opt.value"
                :value="opt.value"
                class="dg-radio"
              >
                {{ opt.label }}
              </el-radio>
            </el-radio-group>

            <!-- 日期选择 -->
            <el-date-picker
              v-else-if="field.type === 'date'"
              v-model="form[field.key as string]"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="选择出生日期"
              class="dg-control"
            />

            <!-- 长文本 -->
            <el-input
              v-else-if="field.type === 'textarea'"
              v-model="form[field.key as string]"
              type="textarea"
              :rows="3"
              :placeholder="field.placeholder"
              maxlength="500"
              show-word-limit
              class="dg-control"
            />

            <!-- 数字输入（带单位后缀） -->
            <el-input
              v-else-if="field.type === 'number'"
              v-model="form[field.key as string]"
              type="number"
              :placeholder="field.placeholder"
              class="dg-control"
            >
              <template v-if="field.unit" #suffix><span class="dg-unit">{{ field.unit }}</span></template>
            </el-input>

            <!-- 普通文本 -->
            <el-input
              v-else
              v-model="form[field.key as string]"
              :placeholder="field.placeholder"
              maxlength="200"
              class="dg-control"
            />
          </div>
        </div>
      </section>
    </div>

    <template #footer>
      <div class="dg-footer">
        <span class="dg-footer-tip">所有信息仅用于报考条件比对与 AI 分析，可随时回来修改</span>
        <div class="dg-footer-btns">
          <button type="button" class="dg-btn-cancel" @click="close">取消</button>
          <button type="button" class="dg-btn-save" :disabled="saving || loading" @click="handleSave">
            {{ saving ? '保存中…' : '保存诊断档案' }}
          </button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.dg-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-right: 40px;
}

.dg-header-icon {
  width: 46px;
  height: 46px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 14px;
  background: linear-gradient(135deg, #fff7ed, #ffedd5);
  color: var(--brand-orange);
}

.dg-header-icon svg {
  width: 24px;
  height: 24px;
}

.dg-header-title {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
  color: #1f2937;
}

.dg-header-title span {
  color: var(--brand-orange);
}

.dg-header-sub {
  margin: 3px 0 0;
  font-size: 12px;
  color: #6b7280;
  line-height: 1.5;
}

.dg-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.dg-progress {
  padding: 14px 18px;
  border-radius: 14px;
  background: linear-gradient(135deg, #fff7ed, #fef3c7);
  border: 1px solid #fed7aa;
}

.dg-progress-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.dg-progress-label {
  font-size: 14px;
  font-weight: 700;
  color: #9a3412;
}

.dg-progress-count {
  font-size: 13px;
  color: #9a3412;
}

.dg-progress-count b {
  color: var(--brand-orange);
  font-size: 16px;
}

.dg-progress-track {
  height: 8px;
  border-radius: 999px;
  background: #ffedd5;
  overflow: hidden;
}

.dg-progress-bar {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--brand-orange), #fb923c);
  transition: width 0.25s ease;
}

.dg-group {
  border: 1px solid var(--neutral-border);
  border-radius: 14px;
  padding: 16px 18px 18px;
  background: #fff;
}

.dg-group-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 14px;
  margin-bottom: 16px;
  border-bottom: 1px solid #ffedd5;
}

.dg-group-num {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: linear-gradient(135deg, var(--brand-orange), #fb923c);
  color: #fff;
  font-size: 12px;
  font-weight: 800;
}

.dg-group-text {
  flex: 1;
  min-width: 0;
}

.dg-group-title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: #1f2937;
}

.dg-group-desc {
  margin: 2px 0 0;
  font-size: 12px;
  color: #9ca3af;
  line-height: 1.5;
}

.dg-group-count {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-orange);
  background: #fff7ed;
  border-radius: 999px;
  padding: 2px 10px;
}

.dg-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 20px;
}

.dg-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.dg-field-full {
  grid-column: 1 / -1;
}

.dg-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: fit-content;
  font-size: 13px;
  font-weight: 700;
  color: #374151;
  cursor: help;
  transition: color 0.2s ease;
}

.dg-label:hover {
  color: var(--brand-orange);
}

.dg-tip-ico {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: #fb923c;
}

.dg-optional {
  font-size: 11px;
  font-weight: 400;
  color: #9ca3af;
}

.dg-control {
  width: 100%;
}

.dg-unit {
  color: var(--brand-orange);
  font-size: 12px;
  font-weight: 700;
}

.dg-radio-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-height: 38px;
}

.dg-radio {
  margin-right: 0 !important;
}

.dg-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.dg-footer-tip {
  font-size: 12px;
  color: #9ca3af;
}

.dg-footer-btns {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
}

.dg-btn-cancel,
.dg-btn-save {
  padding: 9px 22px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
}

.dg-btn-cancel {
  background: #fff;
  border: 1px solid var(--neutral-border-strong);
  color: #475569;
}

.dg-btn-cancel:hover {
  background: #f8fafc;
}

.dg-btn-save {
  background: linear-gradient(135deg, var(--brand-orange), var(--brand-orange-dark));
  border: none;
  color: #fff;
  box-shadow: 0 4px 12px rgba(249, 115, 22, 0.25);
}

.dg-btn-save:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(249, 115, 22, 0.38);
}

.dg-btn-save:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

@media (max-width: 767px) {
  .dg-grid {
    grid-template-columns: 1fr;
  }
  .dg-footer-tip {
    display: none;
  }
  .dg-footer-btns {
    width: 100%;
  }
  .dg-btn-cancel,
  .dg-btn-save {
    flex: 1;
  }
}
</style>

<style>
/* 弹窗经 append-to-body 传送，壳样式放非 scoped 块；
   modal-class 提到遮罩层级，确保在 PdfProfileDialog 之上正常叠加 */
.diagnosis-overlay {
  z-index: 2500 !important;
}

.diagnosis-dialog.el-dialog,
.diagnosis-dialog .el-dialog {
  border-radius: 16px;
  border: 1px solid var(--neutral-border);
  overflow: hidden;
}

.diagnosis-dialog .el-dialog__header {
  border-bottom: 1px solid #ffedd5;
  padding: 18px 24px;
  margin: 0;
  background: linear-gradient(180deg, #fff7ed 0%, #fff 100%);
}

.diagnosis-dialog .el-dialog__body {
  padding: 20px 24px;
  max-height: 66vh;
  overflow-y: auto;
}

.diagnosis-dialog .el-dialog__footer {
  border-top: 1px solid var(--neutral-border);
  padding: 14px 24px;
}

.diagnosis-dialog .el-input__wrapper,
.diagnosis-dialog .el-select__wrapper,
.diagnosis-dialog .el-date-editor {
  border-radius: 10px;
  box-shadow: 0 0 0 1px var(--neutral-border-strong) inset;
}
</style>
