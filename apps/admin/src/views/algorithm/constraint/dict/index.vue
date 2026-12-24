<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import {
  getDictPage,
  getDictDetail,
  addDict,
  updateDict,
  toggleDictStatus,
  deleteDict,
  batchDeleteDict,
} from '@/api/algorithm/constraint'
import type {
  ConstraintDictListVO,
  ConstraintDictDetailVO,
  ConstraintDictAddDTO,
  ConstraintDictUpdateDTO,
} from '@/types/algorithm/constraint'
import logoMain from '@/assets/images/logo-main.png'

const loading = ref(false)
const tableData = ref<ConstraintDictListVO[]>([])
const total = ref(0)
const selectedCodes = ref<string[]>([])

const queryParams = reactive({
  page: 1,
  size: 10,
})

const dialogVisible = ref(false)
const dialogMode = ref<'detail' | 'add' | 'edit'>('detail')
const dialogTitle = ref('')
const formLoading = ref(false)
const currentCode = ref<string | null>(null)
const detailData = ref<ConstraintDictDetailVO | null>(null)

const formData = reactive<Record<string, any>>({
  code: '',
  name: '',
  category: '',
  description: '',
  severity: 'HARD',
  checkField: '',
  checkOperator: '',
  checkValue: '',
  extraField: '',
  extraOperator: '',
  extraValue: '',
  sortOrder: 0,
  isActive: true,
})

const severityOptions = [
  { label: '硬限制', value: 'HARD' },
  { label: '软提示', value: 'SOFT' },
]

// 运算符选项：value 必须与后端 OperatorStrategyFactory 注册的 key 一致（后端为权威）
const checkOperatorOptions = [
  { label: '等于', value: 'EQ' },
  { label: '不等于', value: 'NE' },
  { label: '小于', value: 'LT' },
  { label: '小于等于', value: 'LE' },
  { label: '大于', value: 'GT' },
  { label: '大于等于', value: 'GE' },
  { label: '为真', value: 'IS_TRUE' },
  { label: '为假', value: 'IS_FALSE' },
  { label: '为空', value: 'IS_NULL' },
  { label: '不为空', value: 'IS_NOT_NULL' },
  { label: '在范围内', value: 'IN' },
  { label: '不在范围内', value: 'NOT_IN' },
]

// 检查字段白名单：与 MemberGaokao / 后端 VALID_CHECK_FIELDS / FieldValueExtractor.FIELD_GETTERS 一一对应
// （77 个业务字段，不含 id / member_id / created_at / updated_at）
const checkFieldOptions = [
  // 高考基本信息
  { label: '高考年份', value: 'gaokao_year' },
  { label: '高考省份', value: 'gaokao_province' },
  { label: '高考文化总分', value: 'score' },
  { label: '政策性照顾加分', value: 'policy_bonus' },
  { label: '位次', value: 'rank' },
  { label: '位次来源', value: 'rank_source' },
  { label: '改革模式', value: 'reform_model' },
  // 选科信息
  { label: '首选科目/文理类别', value: 'subject_type' },
  { label: '第二科目', value: 'second_subject_type' },
  { label: '第三科目', value: 'third_subject_type' },
  // 各科成绩
  { label: '语文成绩', value: 'score_chinese' },
  { label: '数学成绩', value: 'score_math' },
  { label: '外语成绩', value: 'score_foreign_language' },
  { label: '物理分数', value: 'score_physics' },
  { label: '化学分数', value: 'score_chemistry' },
  { label: '生物分数', value: 'score_biology' },
  { label: '政治分数', value: 'score_politics' },
  { label: '历史分数', value: 'score_history' },
  { label: '地理分数', value: 'score_geography' },
  { label: '技术分数', value: 'score_technology' },
  // 外语语种
  { label: '外语语种', value: 'foreign_language' },
  // 身体视觉条件
  { label: '视力类型', value: 'vision_type' },
  { label: '是否色盲', value: 'is_color_blind' },
  { label: '是否色弱', value: 'is_color_weak' },
  { label: '左眼视力', value: 'vision_left' },
  { label: '右眼视力', value: 'vision_right' },
  { label: '是否嗅觉迟钝', value: 'has_smell_disorder' },
  { label: '单色识别能力', value: 'is_single_color_recognizable' },
  { label: '听力状况', value: 'hearing' },
  { label: '传染病', value: 'infectious_disease' },
  // 身体指标
  { label: '身高(cm)', value: 'height_cm' },
  { label: '体重(kg)', value: 'weight_kg' },
  { label: '是否左利手', value: 'is_left_handed' },
  { label: '是否有纹身', value: 'has_tattoo' },
  { label: '是否有面部疤痕', value: 'has_scar' },
  { label: '是否口吃', value: 'has_stutter' },
  { label: '50米跑(秒)', value: 'fitness_50m' },
  { label: '立定跳远(cm)', value: 'fitness_long_jump' },
  { label: '1000米跑(秒)', value: 'fitness_1000m' },
  { label: '引体向上(次)', value: 'fitness_pullup' },
  // 身份条件
  { label: '是否应届生', value: 'is_fresh_graduate' },
  { label: '民族代码', value: 'ethnicity' },
  { label: '出生日期', value: 'birth_date' },
  { label: '婚姻状况', value: 'marital_status' },
  { label: '外语口试等级', value: 'oral_exam_level' },
  { label: '政治面貌', value: 'political_status' },
  { label: '户籍类型', value: 'household_type' },
  { label: '是否贫困县户籍', value: 'is_poverty_county' },
  { label: '户籍县代码', value: 'household_county_code' },
  { label: '学籍县代码', value: 'school_county_code' },
  { label: '本地实际就读年限', value: 'local_study_years' },
  { label: '监护人户籍同县', value: 'guardian_household_same' },
  { label: '高校专项报名状态', value: 'special_plan_signup_status' },
  // 批次与线差
  { label: '所在批次名称', value: 'batch' },
  { label: '批次数据年份', value: 'batch_data_year' },
  { label: '批次省控线', value: 'batch_line_score' },
  { label: '线差', value: 'score_above_line' },
  // 考生画像与约束条件
  { label: '性别', value: 'gender' },
  { label: '其他疾病', value: 'other_health_conditions' },
  { label: '政审情况', value: 'political_review_status' },
  { label: '性格特质', value: 'personality_traits' },
  { label: '接受基层岗位', value: 'accept_grassroot' },
  { label: '接受倒班', value: 'accept_shift_work' },
  { label: '接受夜班', value: 'accept_night_work' },
  { label: '接受长期出差', value: 'accept_business_trip' },
  { label: '接受异地工作', value: 'accept_relocation' },
  { label: '兴趣倾向', value: 'interest_direction' },
  { label: '排斥行业/岗位', value: 'rejected_industries' },
  { label: '学费承受度(元/年)', value: 'tuition_affordability' },
  { label: '必须留本省', value: 'stay_in_province' },
  { label: '家庭资源', value: 'family_resources' },
  { label: '发展定位', value: 'career_dev_path' },
  { label: '排斥方向', value: 'rejected_directions' },
  { label: '意向专业', value: 'intended_major' },
  { label: '意向城市', value: 'target_city' },
  { label: '四年总预算(元)', value: 'budget_total' },
  { label: '接受出国', value: 'accept_abroad' },
]

// ========== 检查字段类型（用于动态渲染「检查值」控件，消除 true/false 填写困惑） ==========
const BOOLEAN_FIELDS = new Set([
  'is_color_blind', 'is_color_weak', 'has_smell_disorder', 'is_single_color_recognizable',
  'is_left_handed', 'has_tattoo', 'has_scar', 'has_stutter',
  'is_fresh_graduate', 'is_poverty_county', 'guardian_household_same',
  'accept_grassroot', 'accept_shift_work', 'accept_night_work',
  'accept_business_trip', 'accept_relocation', 'stay_in_province', 'accept_abroad',
])
const NUMBER_FIELDS = new Set([
  'gaokao_year', 'score', 'policy_bonus', 'rank',
  'score_chinese', 'score_math', 'score_foreign_language',
  'score_physics', 'score_chemistry', 'score_biology',
  'score_politics', 'score_history', 'score_geography', 'score_technology',
  'vision_left', 'vision_right', 'height_cm', 'weight_kg',
  'fitness_50m', 'fitness_long_jump', 'fitness_1000m', 'fitness_pullup',
  'batch_data_year', 'batch_line_score', 'score_above_line',
  'local_study_years', 'tuition_affordability', 'budget_total',
])
// 无需填写检查值的运算符（后端策略忽略 checkValue）
const VALUE_LESS_OPERATORS = ['IS_TRUE', 'IS_FALSE', 'IS_NULL', 'IS_NOT_NULL']

const fieldType = computed<'boolean' | 'number' | 'text'>(() => {
  const f = formData.checkField
  if (BOOLEAN_FIELDS.has(f)) return 'boolean'
  if (NUMBER_FIELDS.has(f)) return 'number'
  return 'text'
})

const valueRequired = computed(() => !VALUE_LESS_OPERATORS.includes(formData.checkOperator))

const checkValueHint = computed(() => {
  const op = formData.checkOperator
  if (formData.checkField === 'gender') return '性别字段：请填 男 或 女（如「等于」→ 男）'
  if (op === 'IS_TRUE' || op === 'IS_FALSE') return '「为真/为假」无需填写检查值，直接匹配是/否'
  if (op === 'IS_NULL' || op === 'IS_NOT_NULL') return '「为空/不为空」无需填写检查值'
  if (fieldType.value === 'boolean') return '布尔字段：是 = true，否 = false'
  if (fieldType.value === 'number') return '数字字段：请输入数值，如 60 或 5.0'
  if (op === 'IN' || op === 'NOT_IN') return '多个值用英文逗号分隔，如 3+3,3+1+2'
  return ''
})

const numericCheckValue = computed({
  get: () => {
    const v = formData.checkValue
    if (v === '' || v == null) return undefined
    const n = Number(v)
    return Number.isNaN(n) ? undefined : n
  },
  set: (v: number | undefined) => {
    formData.checkValue = v == null || Number.isNaN(v) ? '' : String(v)
  },
})

// ========== 附加条件（可选）同样类型感知 ==========
const extraFieldType = computed<'boolean' | 'number' | 'text'>(() => {
  const f = formData.extraField
  if (BOOLEAN_FIELDS.has(f)) return 'boolean'
  if (NUMBER_FIELDS.has(f)) return 'number'
  return 'text'
})

const extraValueRequired = computed(() => !VALUE_LESS_OPERATORS.includes(formData.extraOperator))

const extraValueHint = computed(() => {
  const op = formData.extraOperator
  if (formData.extraField === 'gender') return '性别字段：请填 男 或 女（如「等于」→ 男）'
  if (op === 'IS_TRUE' || op === 'IS_FALSE') return '「为真/为假」无需填写附加值'
  if (op === 'IS_NULL' || op === 'IS_NOT_NULL') return '「为空/不为空」无需填写附加值'
  if (extraFieldType.value === 'boolean') return '是 = true，否 = false'
  if (extraFieldType.value === 'number') return '请输入数值，如 60 或 5.0'
  if (op === 'IN' || op === 'NOT_IN') return '多个值用英文逗号分隔'
  return ''
})

const extraNumericValue = computed({
  get: () => {
    const v = formData.extraValue
    if (v === '' || v == null) return undefined
    const n = Number(v)
    return Number.isNaN(n) ? undefined : n
  },
  set: (v: number | undefined) => {
    formData.extraValue = v == null || Number.isNaN(v) ? '' : String(v)
  },
})

const operatorLabel = (val: string | null | undefined) => {
  const opt = checkOperatorOptions.find((o) => o.value === val)
  return opt ? opt.label : (val || '-')
}

const fieldLabel = (val: string | null | undefined) => {
  const opt = checkFieldOptions.find((o) => o.value === val)
  return opt ? opt.label : (val || '-')
}

const fetchData = async () => {
  loading.value = true
  try {
    const res = await getDictPage({ page: queryParams.page, size: queryParams.size })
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

const handlePageChange = (page: number) => {
  queryParams.page = page
  fetchData()
}

const handleSizeChange = (size: number) => {
  queryParams.size = size
  queryParams.page = 1
  fetchData()
}

const handleSelectionChange = (rows: ConstraintDictListVO[]) => {
  selectedCodes.value = rows.map((r) => r.code)
}

const resetForm = () => {
  formData.code = ''
  formData.name = ''
  formData.category = ''
  formData.description = ''
  formData.severity = 'HARD'
  formData.checkField = ''
  formData.checkOperator = ''
  formData.checkValue = ''
  formData.extraField = ''
  formData.extraOperator = ''
  formData.extraValue = ''
  formData.sortOrder = 0
  formData.isActive = true
}

const openDialog = async (mode: 'detail' | 'add' | 'edit', code?: string) => {
  dialogMode.value = mode
  currentCode.value = code || null

  if (mode === 'add') {
    dialogTitle.value = '新增约束'
    resetForm()
    detailData.value = null
  } else if (mode === 'edit' && code) {
    dialogTitle.value = '修改约束'
    formLoading.value = true
    try {
      const res = await getDictDetail(code)
      if (res.data.code === 200) {
        const d = res.data.data
        formData.code = d.code
        formData.name = d.name
        formData.category = d.category
        formData.description = d.description || ''
        formData.severity = d.severity
        formData.checkField = d.checkField || ''
        formData.checkOperator = d.checkOperator || ''
        formData.checkValue = d.checkValue || ''
        formData.extraField = d.extraField || ''
        formData.extraOperator = d.extraOperator || ''
        formData.extraValue = d.extraValue || ''
        formData.sortOrder = d.sortOrder
        formData.isActive = d.isActive
      }
    } catch (e: any) {
      ElMessage.error(e?.response?.data?.msg || e?.message || '获取详情失败')
    } finally {
      formLoading.value = false
    }
    detailData.value = null
  } else if (mode === 'detail' && code) {
    dialogTitle.value = '约束详情'
    formLoading.value = true
    try {
      const res = await getDictDetail(code)
      if (res.data.code === 200) {
        detailData.value = res.data.data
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
  if (!formData.code || !formData.name || !formData.category) {
    ElMessage.warning('请填写约束代码、名称和分类')
    return
  }

  try {
    let res: any
    if (dialogMode.value === 'add') {
      const data: ConstraintDictAddDTO = {
        code: formData.code,
        name: formData.name,
        category: formData.category,
        severity: formData.severity,
        isActive: formData.isActive,
      }
      if (formData.description) data.description = formData.description
      if (formData.checkField) data.checkField = formData.checkField
      if (formData.checkOperator) data.checkOperator = formData.checkOperator
      if (formData.checkValue) data.checkValue = formData.checkValue
      if (formData.extraField) data.extraField = formData.extraField
      if (formData.extraOperator) data.extraOperator = formData.extraOperator
      if (formData.extraValue) data.extraValue = formData.extraValue
      if (formData.sortOrder !== 0) data.sortOrder = formData.sortOrder
      res = await addDict(data)
    } else if (dialogMode.value === 'edit' && currentCode.value) {
      const data: ConstraintDictUpdateDTO = {
        code: formData.code,
        name: formData.name,
        category: formData.category,
        severity: formData.severity,
        isActive: formData.isActive,
      }
      if (formData.description) data.description = formData.description
      if (formData.checkField) data.checkField = formData.checkField
      if (formData.checkOperator) data.checkOperator = formData.checkOperator
      if (formData.checkValue) data.checkValue = formData.checkValue
      if (formData.extraField) data.extraField = formData.extraField
      if (formData.extraOperator) data.extraOperator = formData.extraOperator
      if (formData.extraValue) data.extraValue = formData.extraValue
      if (formData.sortOrder !== 0) data.sortOrder = formData.sortOrder
      res = await updateDict(currentCode.value, data)
    } else {
      return
    }

    if (res.data.code === 200) {
      ElMessage.success(dialogMode.value === 'add' ? '新增成功' : '修改成功')
      dialogVisible.value = false
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch (err: any) {
    if (err.response?.data?.msg) {
      ElMessage.error(err.response.data.msg)
    } else {
      ElMessage.error('操作失败')
    }
  }
}

const handleToggleStatus = async (row: ConstraintDictListVO) => {
  const actionText = row.isActive ? '禁用' : '启用'
  try {
    await ElMessageBox.confirm(`确定${actionText}该约束吗？`, '提示')
    const res = await toggleDictStatus(row.code)
    if (res.data.code === 200) {
      ElMessage.success(`${actionText}成功`)
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '操作失败')
    }
  } catch {
    // 取消
  }
}

const handleDelete = async (code: string) => {
  try {
    await ElMessageBox.confirm(
      '确定删除该约束吗？数据不可恢复！',
      '确认删除',
      { type: 'warning', confirmButtonText: '确定删除', cancelButtonText: '取消' }
    )
    const res = await deleteDict(code)
    if (res.data.code === 200) {
      ElMessage.success('删除成功')
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '删除失败')
    }
  } catch {
    // 取消
  }
}

const handleBatchDelete = async () => {
  if (selectedCodes.value.length === 0) {
    ElMessage.warning('请先选择要删除的约束')
    return
  }
  try {
    await ElMessageBox.confirm(
      `      确定批量删除选中的 ${selectedCodes.value.length} 条约束吗？数据不可恢复！`,
      '确认批量删除',
      { type: 'warning', confirmButtonText: '确定批量删除', cancelButtonText: '取消' }
    )
    const res = await batchDeleteDict(selectedCodes.value)
    if (res.data.code === 200) {
      ElMessage.success('批量移除成功')
      selectedCodes.value = []
      fetchData()
    } else {
      ElMessage.error(res.data.msg || '批量移除失败')
    }
  } catch {
    // 取消
  }
}

const severityTag = (val: string) => (val === 'HARD' ? 'danger' : 'warning')
const severityLabel = (val: string) => (val === 'HARD' ? '硬限制' : '软提示')
const activeTag = (val: boolean) => (val ? 'success' : 'info')
const activeLabel = (val: boolean) => (val ? '启用' : '禁用')

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="page-x">
    <div class="watermark-left"><img :src="logoMain" alt="" /></div>
    <div class="watermark-right"><img :src="logoMain" alt="" /></div>

    <div class="page-header">
      <h1 class="page-title">约束字典管理</h1>
      <p class="page-subtitle">管理算法约束字典，配置约束条件与规则</p>
    </div>

    <div class="action-bar">
      <div class="left-actions">
        <button class="btn-primary" @click="openDialog('add')">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 2a.75.75 0 0 1 .75.75v4.5h4.5a.75.75 0 0 1 0 1.5h-4.5v4.5a.75.75 0 0 1-1.5 0v-4.5H2.75a.75.75 0 0 1 0-1.5h4.5v-4.5A.75.75 0 0 1 8 2Z"/></svg>
          <span>新增约束</span>
        </button>
        <button class="btn btn-batch-delete" :disabled="selectedCodes.length === 0" @click="handleBatchDelete">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M6.5 2h3a.5.5 0 0 1 .5.5v1H6v-1a.5.5 0 0 1 .5-.5ZM4 3.5V4H2.75a.75.75 0 0 0 0 1.5h.37l.64 7.06A1.75 1.75 0 0 0 5.505 14H10.5a1.75 1.75 0 0 0 1.745-1.44l.64-7.06h.37a.75.75 0 0 0 0-1.5H12v-.5A2 2 0 0 0 10 2H6Z"/></svg>
          <span>批量删除</span>
        </button>
      </div>
      <div class="right-actions">
        <button class="btn btn-refresh" @click="fetchData">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 8a5.5 5.5 0 0 1 10.434-2.5H10.75a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 .75-.75v-3.5a.75.75 0 0 0-1.5 0v1.585A7.001 7.001 0 0 0 1.003 8.74a.75.75 0 0 0 1.497-.24A5.502 5.502 0 0 1 2.5 8Z"/></svg>
          <span>刷新</span>
        </button>
      </div>
    </div>

    <div class="table-card">
      <el-table :data="tableData" v-loading="loading" stripe @selection-change="handleSelectionChange" class="custom-table">
        <el-table-column type="selection" width="50" />
        <el-table-column prop="code" label="约束代码" min-width="180" />
        <el-table-column prop="name" label="约束名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="category" label="约束大类" min-width="120" />
        <el-table-column prop="severity" label="严重程度" min-width="100" align="center">
          <template #default="{ row }">
            <span class="status-pill" :class="row.severity === 'HARD' ? 'status-on' : 'status-off'">
              {{ severityLabel(row.severity) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="checkField" label="检查字段" min-width="140">
          <template #default="{ row }">
            {{ fieldLabel(row.checkField) }}
          </template>
        </el-table-column>
        <el-table-column prop="isActive" label="状态" min-width="80" align="center">
          <template #default="{ row }">
            <span class="status-pill" :class="row.isActive ? 'status-on' : 'status-off'">
              {{ activeLabel(row.isActive) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" align="center" fixed="right">
          <template #default="{ row }">
            <div class="action-group">
              <button class="action-btn action-detail" @click="openDialog('detail', row.code)">详情</button>
              <button class="action-btn action-edit" @click="openDialog('edit', row.code)">修改</button>
              <button class="action-btn action-status" @click="handleToggleStatus(row)">
                {{ row.isActive ? '禁用' : '启用' }}
              </button>
              <button class="action-btn action-delete" @click="handleDelete(row.code)">删除</button>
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
      width="750px"
      :close-on-click-modal="false"
      :destroy-on-close="true"
      class="dict-dialog"
    >
      <div v-loading="formLoading">
        <template v-if="dialogMode === 'detail' && detailData">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="约束代码" :span="2">{{ detailData.code }}</el-descriptions-item>
            <el-descriptions-item label="约束名称">{{ detailData.name }}</el-descriptions-item>
            <el-descriptions-item label="约束大类">{{ detailData.category }}</el-descriptions-item>
            <el-descriptions-item label="严重程度">
              <span class="status-pill" :class="detailData.severity === 'HARD' ? 'status-on' : 'status-off'">
                {{ severityLabel(detailData.severity) }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <span class="status-pill" :class="detailData.isActive ? 'status-on' : 'status-off'">
                {{ activeLabel(detailData.isActive) }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="排序值">{{ detailData.sortOrder }}</el-descriptions-item>
            <el-descriptions-item label="检查字段">{{ fieldLabel(detailData.checkField) }}</el-descriptions-item>
            <el-descriptions-item label="检查运算符">{{ operatorLabel(detailData.checkOperator) }}</el-descriptions-item>
            <el-descriptions-item label="检查值">{{ detailData.checkValue || '-' }}</el-descriptions-item>
            <el-descriptions-item label="附加条件字段">{{ fieldLabel(detailData.extraField) }}</el-descriptions-item>
            <el-descriptions-item label="附加条件运算符">{{ operatorLabel(detailData.extraOperator) }}</el-descriptions-item>
            <el-descriptions-item label="附加条件值">{{ detailData.extraValue || '-' }}</el-descriptions-item>
            <el-descriptions-item label="详细说明" :span="2">
              <div class="max-h-32 overflow-y-auto whitespace-pre-wrap">{{ detailData.description || '-' }}</div>
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ detailData.createdAt }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ detailData.updatedAt }}</el-descriptions-item>
          </el-descriptions>
        </template>

        <template v-if="dialogMode !== 'detail'">
          <el-form :model="formData" label-width="120px">
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item label="约束代码" required>
                  <el-input v-model="formData.code" placeholder="如 NO_COLOR_BLIND" maxlength="50" show-word-limit />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="约束名称" required>
                  <el-input v-model="formData.name" placeholder="如 不招色盲" maxlength="100" show-word-limit />
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item label="约束大类" required>
                  <el-input v-model="formData.category" placeholder="如 身体视觉" maxlength="30" show-word-limit />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="严重程度" required>
                  <el-select v-model="formData.severity" style="width: 100%">
                    <el-option v-for="item in severityOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item label="检查字段">
                  <el-select v-model="formData.checkField" placeholder="选择检查字段" clearable filterable style="width: 100%">
                    <el-option v-for="item in checkFieldOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="检查运算符">
                  <el-select v-model="formData.checkOperator" placeholder="请选择" clearable style="width: 100%">
                    <el-option v-for="item in checkOperatorOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
            <el-row :gutter="20">
              <el-col :span="12">
                <el-form-item label="检查值">
                  <template v-if="!valueRequired">
                    <div class="value-hint">{{ checkValueHint }}</div>
                  </template>
                  <template v-else-if="fieldType === 'boolean'">
                    <el-select v-model="formData.checkValue" placeholder="选择是/否" style="width: 100%">
                      <el-option label="是（true）" value="true" />
                      <el-option label="否（false）" value="false" />
                    </el-select>
                  </template>
                  <template v-else-if="fieldType === 'number'">
                    <el-input-number v-model="numericCheckValue" :controls-position="'right'" style="width: 100%" />
                  </template>
                  <template v-else>
                    <el-input v-model="formData.checkValue" placeholder="判断值" maxlength="100" />
                  </template>
                  <div v-if="valueRequired && checkValueHint" class="value-hint">{{ checkValueHint }}</div>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="排序值">
                  <el-input-number v-model="formData.sortOrder" :min="0" style="width: 100%" />
                </el-form-item>
              </el-col>
            </el-row>
            <el-divider content-position="left">附加条件（可选）</el-divider>
            <el-row :gutter="20">
              <el-col :span="8">
                <el-form-item label="附加字段">
                  <el-select v-model="formData.extraField" placeholder="选择附加字段" clearable filterable style="width: 100%">
                    <el-option v-for="item in checkFieldOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="附加运算符">
                  <el-select v-model="formData.extraOperator" placeholder="请选择" clearable style="width: 100%">
                    <el-option v-for="item in checkOperatorOptions" :key="item.value" :label="item.label" :value="item.value" />
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="8">
                <el-form-item label="附加值">
                  <template v-if="!extraValueRequired">
                    <div class="value-hint">{{ extraValueHint }}</div>
                  </template>
                  <template v-else-if="extraFieldType === 'boolean'">
                    <el-select v-model="formData.extraValue" placeholder="是/否" style="width: 100%">
                      <el-option label="是（true）" value="true" />
                      <el-option label="否（false）" value="false" />
                    </el-select>
                  </template>
                  <template v-else-if="extraFieldType === 'number'">
                    <el-input-number v-model="extraNumericValue" :controls-position="'right'" style="width: 100%" />
                  </template>
                  <template v-else>
                    <el-input v-model="formData.extraValue" placeholder="值" maxlength="100" />
                  </template>
                  <div v-if="extraValueRequired && extraValueHint" class="value-hint">{{ extraValueHint }}</div>
                </el-form-item>
              </el-col>
            </el-row>
            <el-form-item label="详细说明">
              <el-input v-model="formData.description" type="textarea" :rows="3" placeholder="约束条件详细说明" />
            </el-form-item>
            <el-form-item label="启用状态">
              <el-switch v-model="formData.isActive" active-text="启用" inactive-text="禁用" />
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
/* ===== 页面包装器 ===== */
.page-x {
  position: relative;
  min-height: calc(100vh - 60px);
  background: linear-gradient(180deg, rgba(255, 247, 237, 0.5) 0%, #fff 100%);
  padding: 24px;
  overflow: hidden;
}

/* ===== 水印 ===== */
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

/* ===== 页面标题 ===== */
.page-header {
  position: relative;
  z-index: 1;
  margin-bottom: 24px;
}
.page-title {
  font-size: 22px;
  font-weight: 700;
  color: #1f2937;
  margin-bottom: 4px;
}
.page-subtitle {
  font-size: 13px;
  color: #9ca3af;
}

/* ===== 操作栏 ===== */
.action-bar {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
}
.left-actions,
.right-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 20px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border: none;
  transition: all 0.25s;
  white-space: nowrap;
}
.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 20px;
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
  border: none;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3);
}
.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(249, 115, 22, 0.4);
}

.btn-batch-delete {
  background: linear-gradient(135deg, #ef4444, #f87171);
  color: #fff;
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.3);
}
.btn-batch-delete:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 14px rgba(239, 68, 68, 0.45);
}

.btn-refresh {
  background: #fff;
  color: #6b7280;
  border: 1px solid #d1d5db;
}
.btn-refresh:hover {
  border-color: #f97316;
  color: #f97316;
  background: #fff7ed;
}

/* ===== 表格卡片 ===== */
.table-card {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  border: 1px solid rgba(249, 115, 22, 0.1);
  border-top: 3px solid #F97316;
  border-bottom: 3px solid #FB923C;
  transition: all 0.3s ease;
}
.table-card:hover { box-shadow: 0 4px 16px rgba(249, 115, 22, 0.08); }

/* ===== 表格 ===== */
.custom-table :deep(.el-table) {
  --el-table-border-color: #f3f4f6;
  --el-table-header-bg-color: transparent;
  border-radius: 8px;
  overflow: hidden;
}
.custom-table :deep(.el-table__header th) {
  background: linear-gradient(180deg, #fff7ed, #ffedd5) !important;
  color: #1f2937 !important;
  font-weight: 600;
  font-size: 14px;
  border-bottom: 2px solid #F97316 !important;
  padding: 14px 0;
}
.custom-table :deep(.el-table__header th .cell) { color: #1f2937; }
.custom-table :deep(.el-table__body tr) { transition: background-color 0.2s ease; }
.custom-table :deep(.el-table__body tr:hover > td) {
  background: linear-gradient(90deg, rgba(249, 115, 22, 0.03), rgba(251, 146, 60, 0.07)) !important;
}
.custom-table :deep(.el-table__body td) {
  border-bottom: 1px solid #f3f4f6;
  padding: 12px 0;
}
.custom-table :deep(.el-table--striped .el-table__body tr.el-table__row--striped td) {
  background: rgba(255, 247, 237, 0.3);
}
.custom-table :deep(.el-table__empty-block) { min-height: 200px; }

/* ===== 状态胶囊 ===== */
.status-pill {
  display: inline-block;
  padding: 2px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
}
.status-on {
  background: linear-gradient(135deg, #ecfdf5, #d1fae5);
  color: #059669;
}
.status-off {
  background: #f3f4f6;
  color: #6b7280;
}

/* ===== 操作胶囊 ===== */
.action-group {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
}
.action-btn {
  display: inline-flex;
  align-items: center;
  padding: 3px 12px;
  border: none;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}
.action-detail { background: linear-gradient(135deg, #F97316, #FB923C); color: #fff; }
.action-detail:hover { box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3); transform: translateY(-1px); }
.action-edit { background: linear-gradient(135deg, #3b82f6, #60a5fa); color: #fff; }
.action-edit:hover { box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3); transform: translateY(-1px); }
.action-status { background: #fff; color: #d97706; border: 1px solid #fbbf24; }
.action-status:hover { background: #fffbeb; }
.action-delete { background: linear-gradient(135deg, #ef4444, #f87171); color: #fff; }
.action-delete:hover { box-shadow: 0 2px 8px rgba(239, 68, 68, 0.3); transform: translateY(-1px); }

/* ===== 分页 ===== */
.custom-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid #f3f4f6;
}
.custom-pagination :deep(.el-pagination) { --el-pagination-hover-color: #F97316; }
.custom-pagination :deep(.el-pager li) { border-radius: 8px; transition: all 0.2s ease; font-weight: 500; }
.custom-pagination :deep(.el-pager li:hover) { color: #F97316; }
.custom-pagination :deep(.el-pager li.is-active) {
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
}
.custom-pagination :deep(.el-pagination__sizes .el-select .el-select__wrapper) { border-radius: 8px; }
.custom-pagination :deep(.el-pagination__sizes .el-select .el-select__wrapper:hover) { box-shadow: 0 0 0 1px rgba(249, 115, 22, 0.3) inset; }
.custom-pagination :deep(.el-pagination__sizes .el-select .el-select__wrapper.is-focused) { box-shadow: 0 0 0 1px #F97316 inset; }
.custom-pagination :deep(.btn-prev),
.custom-pagination :deep(.btn-next) { border-radius: 8px; }
.custom-pagination :deep(.btn-prev:hover),
.custom-pagination :deep(.btn-next:hover) { color: #F97316; }

/* ===== 对话框 ===== */
.dict-dialog :deep(.el-dialog) {
  border-radius: 12px;
  overflow: hidden;
}
.dict-dialog :deep(.el-dialog__header) {
  border-bottom: 2px solid rgba(249, 115, 22, 0.15);
  padding: 20px 24px;
  margin: 0;
}
.dict-dialog :deep(.el-dialog__title) {
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
}
.dict-dialog :deep(.el-dialog__body) { padding: 24px; }
.dict-dialog :deep(.el-dialog__footer) {
  border-top: 1px solid #f3f4f6;
  padding: 16px 24px;
}
.dict-dialog :deep(.el-descriptions__label) {
  background: rgba(249, 115, 22, 0.06);
  color: #f97316;
  font-weight: 600;
}
.dict-dialog :deep(.el-input__wrapper),
.dict-dialog :deep(.el-textarea__inner),
.dict-dialog :deep(.el-select__wrapper) { border-radius: 8px; transition: all 0.25s ease; }
.dict-dialog :deep(.el-input__wrapper:hover),
.dict-dialog :deep(.el-textarea__inner:hover),
.dict-dialog :deep(.el-select__wrapper:hover) { box-shadow: 0 0 0 1px rgba(249, 115, 22, 0.3) inset; }
.dict-dialog :deep(.el-input__wrapper.is-focus),
.dict-dialog :deep(.el-textarea__inner:focus),
.dict-dialog :deep(.el-select__wrapper.is-focused) { box-shadow: 0 0 0 1px #F97316 inset; }
.dict-dialog :deep(.el-input-number.is-controls-right .el-input__wrapper) { padding-right: 36px; }
.dict-dialog :deep(.el-form-item) { margin-bottom: 18px; }
.value-hint {
  font-size: 12px;
  line-height: 1.5;
  color: #d97706;
  background: #fffbeb;
  border: 1px dashed #fbbf24;
  border-radius: 6px;
  padding: 6px 10px;
  width: 100%;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
.exit-btn {
  display: inline-flex;
  align-items: center;
  padding: 8px 20px;
  background: #fff;
  color: #6b7280;
  border: 1px solid #d1d5db;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.25s ease;
}
.exit-btn:hover { color: #374151; border-color: #9ca3af; background: #f9fafb; }
.save-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 24px;
  background: linear-gradient(135deg, #F97316, #FB923C);
  color: #fff;
  border: none;
  border-radius: 20px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
  box-shadow: 0 2px 8px rgba(249, 115, 22, 0.3);
}
.save-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(249, 115, 22, 0.4); }
.save-btn:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
