<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRechargeDialog } from '@/composables/useRechargeDialog'
import type { AdmissionGroupVO } from '@/api/gaokao'

const recharge = useRechargeDialog()

const props = defineProps<{
  group: AdmissionGroupVO
  isExpanded: boolean
  isMasked: boolean
  /** 是否已收藏（列表页星标状态） */
  favorited?: boolean
  /** 教师代填模式禁用收藏 */
  hideFavorite?: boolean
}>()

defineEmits<{
  toggleExpand: []
  clickUniversity: [name: string]
  clickCity: [name: string]
  toggleFavorite: []
}>()

const safetyColorMap: Record<string, string> = {
  '搏': '#ef4444',
  '冲': '#f97316',
  '稳': '#eab308',
  '保': '#22c55e',
  '垫': '#3b82f6',
  '禁': '#94a3b8',
  '缺': '#94a3b8',
}

const safetyGradientMap: Record<string, string> = {
  '搏': 'from-red-500 to-red-600',
  '冲': 'from-orange-500 to-orange-600',
  '稳': 'from-yellow-500 to-yellow-600',
  '保': 'from-green-500 to-green-600',
  '垫': 'from-blue-500 to-blue-600',
  '禁': 'from-gray-400 to-gray-500',
  '缺': 'from-slate-400 to-slate-500',
}

// 院校 logo：URL 为空或图片加载失败时回退到校名首字（与 BriefInfoDrawer / 院校列表一致）
const logoError = ref(false)
const logoUrl = computed(() => props.group.universityImageUrl?.trim() || '')
const logoText = computed(() => props.group.universityName?.slice(0, 1) || '校')
watch(logoUrl, () => { logoError.value = false })

const safetyBallColor = computed(() => safetyColorMap[props.group.levelShort] || '#94a3b8')
const safetyGradient = computed(() => safetyGradientMap[props.group.levelShort] || 'from-gray-400 to-gray-500')
/** 数据不足时 safetyLevel 为 null，不能再按数字渲染（否则会显示 0%） */
const safetyPercent = computed(() =>
  props.group.safetyLevel == null ? null : Math.round(props.group.safetyLevel * 100)
)

/** 选科类型组合文案：必选1 → 必选【科目】；必选2/3 → 【A】和【B】(和【C】)必选；2选1/3选1 → 【A】和【B】(和【C】)选一；不限 → 不限 */
const requirementText = computed(() => {
  const type = props.group.requirementType || ''
  const list = props.group.subjects || []
  if (!type || type === '不限') return '不限'
  const wrap = (s: string) => `【${s}】`
  const must = type.match(/^必选(\d+)$/)
  if (must) {
    const n = parseInt(must[1], 10)
    const picked = list.slice(0, n)
    if (picked.length === 0) return type
    return n <= 1 ? `必选${wrap(picked[0])}` : `${picked.map(wrap).join('和')}必选`
  }
  const pick = type.match(/^(\d+)选(\d+)$/)
  if (pick) {
    const m = parseInt(pick[1], 10)
    const n = parseInt(pick[2], 10)
    const picked = list.slice(0, m)
    if (picked.length === 0) return type
    const cn = ['零', '一', '二', '三', '四', '五', '六'][n] || String(n)
    return `${picked.map(wrap).join('和')}选${cn}`
  }
  return type
})

const cardClass = computed(() => {
  // 卡片本体锁宽 1200px（24 寸宽屏下不被父容器拉伸），居中；内容区靠 flex-1 min-w-0 收缩
  const base = 'group relative w-full max-w-[1200px] mx-auto rounded-2xl border transition-all duration-300 ease-out'
  if (props.isMasked) return `${base} opacity-60`
  return `${base} border-surface-border bg-white shadow-hf hover:shadow-hf-hover hover:border-sem-blue/25`
})

/** 招生类型展示：空值和不展示项“普通”都隐藏 */
const displayPlanType = computed(() => {
  const value = props.group.planType?.trim()
  return value && value !== '普通' ? value : ''
})

/** 院校属性简单展示：null / 空串 / 空数组 / false 一律不展示 */
const universityMetaTags = computed(() => {
  const g = props.group
  const tags: string[] = []
  const pushText = (v: string | null | undefined) => {
    const t = v?.trim()
    if (t) tags.push(t)
  }
  pushText(g.category)
  pushText(g.nature)
  pushText(g.educationLevel)
  if (g.recommendationRate != null) tags.push(`推免率 ${g.recommendationRate}%`)
  if (g.hasDoctorate === true) tags.push('博士点')
  if (g.hasMaster === true) tags.push('硕士点')
  const pushArray = (arr: string[] | null | undefined) => {
    const vals = (arr || []).map((s) => s?.trim()).filter(Boolean)
    if (vals.length) tags.push(vals.join('、'))
  }
  pushArray(g.tags)
  pushArray(g.famousUnion)
  return tags
})
</script>

<template>
  <div :class="cardClass">
    <div class="flex items-stretch">
      <div class="w-20 shrink-0 flex flex-col items-center justify-center p-3 border-r border-surface-border">
        <div class="relative">
          <span
            class="inline-flex h-11 w-11 items-center justify-center rounded-xl text-base font-bold text-white shadow-lg transition-transform duration-200 group-hover:scale-105"
            :class="`bg-gradient-to-br ${safetyGradient}`"
          >
            {{ group.levelShort }}
          </span>
          <div class="absolute -inset-1 rounded-2xl opacity-20 blur-sm" :style="{ backgroundColor: safetyBallColor }" />
        </div>
        <span
          class="mt-2 text-xs font-medium text-gray-500 tabular-nums"
          :title="safetyPercent === null ? (group.safetyDescription || '历史数据不足，暂无法评估录取概率') : undefined"
        >{{ safetyPercent === null ? '—' : safetyPercent + '%' }}</span>
      </div>

      <div class="flex-1 min-w-0 px-4 py-4">
        <div class="flex items-center gap-x-2 gap-y-1.5 flex-wrap">
          <!-- 院校 logo：null/加载失败 → 校名首字 -->
          <div
            v-if="logoUrl && !logoError"
            class="w-10 h-10 shrink-0 rounded-xl bg-white border border-surface-border overflow-hidden flex items-center justify-center"
          >
            <img
              :src="logoUrl"
              :alt="group.universityName"
              class="w-full h-full object-contain"
              @error="logoError = true"
            />
          </div>
          <div
            v-else
            class="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-brand-orange/15 to-sem-blue/10 border border-brand-orange/20 flex items-center justify-center text-base font-bold text-brand-orange"
          >
            {{ logoText }}
          </div>
          <span
            class="text-lg font-bold text-gray-800 truncate cursor-pointer transition-colors duration-200 hover:text-sem-blue hover:underline underline-offset-2"
            @click.stop="$emit('clickUniversity', group.universityName)"
          >
            {{ group.universityName }}
          </span>
          <span
            class="inline-flex items-center text-sm text-gray-500 cursor-pointer transition-colors duration-200 hover:text-sem-blue hover:underline underline-offset-2"
            @click.stop="$emit('clickCity', group.cityName)"
          >
            <svg class="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            {{ group.cityName }}
          </span>
          <span class="pill pill-blue text-xs tip" data-tip="省招代码">{{ group.enrollmentCode }}</span>
          <span class="pill pill-gold text-xs tip" data-tip="专业组代码">{{ group.groupCode }}</span>
          <span v-if="displayPlanType" class="plan-type-pill tip" data-tip="招生类型">招生类型：{{ displayPlanType }}</span>
          <span v-if="group.subjectType" class="pill pill-orange text-xs tip" data-tip="科类">{{ group.subjectType }}</span>
          <span v-if="group.firstYear" class="pill pill-orange text-xs tip" data-tip="首年招生">首年招生</span>
        </div>

        <div class="mt-2 flex items-center gap-x-2.5 gap-y-1 flex-wrap text-sm text-gray-500">
          <span class="inline-flex items-center">
            <svg class="w-4 h-4 mr-1.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <span class="tip" data-tip="专业组名称">{{ group.groupName }}</span>
          </span>
          <span class="text-gray-300">·</span>
          <span>{{ group.majorCount }}个专业</span>
          <span class="text-gray-300">·</span>
          <span class="inline-flex items-center">
            <svg class="w-4 h-4 mr-1 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            选科：{{ requirementText }}
          </span>
        </div>

        <div v-if="universityMetaTags.length" class="mt-2 flex flex-wrap gap-1.5">
          <span
            v-for="tag in universityMetaTags"
            :key="tag"
            class="inline-flex items-center px-2 py-0.5 rounded-md text-xs bg-slate-100 text-gray-600"
          >{{ tag }}</span>
        </div>

        <p class="mt-2 text-sm text-gray-500 leading-relaxed break-words">{{ group.description }}</p>
      </div>

      <div class="w-[32rem] shrink-0 border-l border-surface-border p-4 bg-slate-50/60">
        <div class="flex items-center mb-3">
          <svg class="w-4 h-4 mr-1.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <span class="text-xs font-semibold text-gray-600 uppercase tracking-wider">历史分数</span>
        </div>
        <div class="overflow-hidden rounded-xl border border-surface-strong">
          <table class="w-full text-xs">
            <thead>
              <tr class="bg-slate-50">
                <th class="text-left font-semibold text-gray-600 px-4 py-2">年份</th>
                <th class="text-left font-semibold text-gray-600 px-4 py-2">最低分/位次</th>
                <th class="text-left font-semibold text-gray-600 px-4 py-2">平均分/位次</th>
                <th class="text-left font-semibold text-gray-600 px-4 py-2">最高分/位次</th>
                <th class="text-center font-semibold text-gray-600 px-4 py-2">录取人数</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-border">
              <tr v-for="s in group.historyScores" :key="s.year" class="text-gray-600 hover:bg-white transition-colors">
                <td class="px-4 py-2 font-medium tabular-nums">{{ s.year }}</td>
                <template v-if="s.minScore == null">
                  <td colspan="4" class="px-4 py-2 text-gray-400 italic">暂无录取数据</td>
                </template>
                <template v-else>
                  <td class="px-4 py-2 tabular-nums">{{ s.minScore }}/{{ s.minRank ?? '—' }}</td>
                  <td class="px-4 py-2 tabular-nums">{{ s.avgScore != null ? `${s.avgScore}/${s.avgRank ?? '—'}` : '—' }}</td>
                  <td class="px-4 py-2 tabular-nums">{{ s.maxScore != null ? `${s.maxScore}/${s.maxRank ?? '—'}` : '—' }}</td>
                  <td class="px-4 py-2 tabular-nums text-center">{{ s.admissionCount ?? '—' }}</td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="w-20 shrink-0 flex flex-col items-center justify-center gap-2 border-l border-surface-border p-3">
        <!-- 收藏星标：默认灰色空心 / 已收藏黄色实心；教师代填模式隐藏 -->
        <button
          v-if="!hideFavorite"
          type="button"
          class="w-full flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl transition-all duration-200 text-sm font-medium border"
          :class="favorited
            ? 'bg-amber-50 text-amber-500 border-amber-200 hover:bg-amber-100'
            : 'text-gray-400 hover:bg-amber-50 hover:text-amber-500 hover:border-amber-200 border-transparent'"
          :aria-label="favorited ? '取消收藏' : '收藏专业组'"
          :title="favorited ? '取消收藏' : '收藏专业组'"
          @click.stop="$emit('toggleFavorite')"
        >
          <svg
            class="w-5 h-5 transition-transform duration-200 hover:scale-110"
            :class="favorited ? 'scale-110' : ''"
            :fill="favorited ? 'currentColor' : 'none'"
            stroke="currentColor" viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.196-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.783-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
          </svg>
          <span class="text-xs">{{ favorited ? '已藏' : '收藏' }}</span>
        </button>
        <button
          class="w-full flex flex-col items-center justify-center gap-1.5 px-3 py-3 rounded-xl transition-all duration-200 text-sm font-medium"
          :class="isExpanded
            ? 'bg-sem-blue-bg text-sem-blue border border-sem-blue/20'
            : 'text-gray-500 hover:bg-sem-blue-bg hover:text-sem-blue hover:border-sem-blue/20 border border-transparent'"
          @click="$emit('toggleExpand')"
        >
          <svg
            class="w-5 h-5 transition-transform duration-200"
            :class="isExpanded ? 'rotate-180' : ''"
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
          </svg>
          <span class="text-xs">{{ isExpanded ? '收起' : '专业' }}</span>
        </button>
      </div>
    </div>

    <div v-if="isMasked" class="absolute inset-0 rounded-2xl bg-white/60 backdrop-blur-sm flex items-center justify-center">
      <div class="text-center">
        <div class="w-12 h-12 mx-auto mb-3 rounded-full bg-amber-50 flex items-center justify-center">
          <svg class="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <p class="text-sm text-gray-500 mb-2">升级会员查看完整数据</p>
        <span class="text-xs text-amber-600 font-semibold cursor-pointer hover:underline" @click="recharge.open()">立即升级</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.plan-type-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.4;
  color: #fff;
  background: linear-gradient(135deg, #f97316, #ef4444);
  box-shadow: 0 2px 6px rgba(249, 115, 22, 0.28);
  white-space: nowrap;
}
.tip {
  position: relative;
}
.tip::after {
  content: attr(data-tip);
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: 6px;
  background: #1f2937;
  color: #fff;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
  z-index: 50;
}
.tip:hover::after {
  opacity: 1;
}
</style>
