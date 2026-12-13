<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { algorithms, algorithmsById, getSteps } from './algorithms/index'
import { OPERATORS, REDUCE_TYPES, INPUT_VALUE, REDUCE_OPS, type Algorithm, type Edge, type OpId, type ReduceType, type Step, type StepResult } from './algo-spec'
import FlowViewer from './components/FlowViewer.vue'
import Icon from './components/Icon.vue'

// 状态
const op = ref<OpId>('allreduce') // 算子类型
const algoId = ref<string>('nhr') // 算法类型
const reduce = ref<ReduceType>('sum') // 归约类型
const rankSize = ref<number>(8) // rank 数量 [1, 8]
const stepIndex = ref<number>(0)
const playing = ref<boolean>(false)
let timer: ReturnType<typeof setInterval> | null = null

const algo = computed<Algorithm>(() => algorithmsById[algoId.value])
const result = computed<StepResult>(() => getSteps(algoId.value, op.value, reduce.value, rankSize.value))
const steps = computed<Step[]>(() => result.value.steps)
const current = computed<Step>(() => steps.value[stepIndex.value])
const isReduceOp = computed<boolean>(() => REDUCE_OPS.includes(op.value))
const currentOperator = computed(() => OPERATORS.find((o) => o.id === op.value)!)
const supportedAlgos = computed<Algorithm[]>(() => {
  const algos = OPERATORS.find((o) => o.id === op.value)!.algos
  return algorithms.filter((a) => algos.includes(a.id))
})
const stepCount = computed<number>(() => Math.max(0, steps.value.length - 1)) // 不含“初始状态”

// 链路按本端维度统计：rank i→j 与 rank j→i 是两条独立链路，各自去重（复用不重复计数）
function uniqueLinks(edges: Edge[]): number {
  const set = new Set<string>()
  for (const e of edges) {
    set.add(`${e.from}->${e.to}`)
  }
  return set.size
}
const currentEdges = computed<number>(() => uniqueLinks(current.value?.edges || []))
const totalEdges = computed<number>(() => uniqueLinks(steps.value.flatMap((st) => st.edges)))

function resetPlayback() {
  stop()
  stepIndex.value = 0
}
watch(op, () => {
  const algos = OPERATORS.find((o) => o.id === op.value)!.algos
  if (!algos.includes(algoId.value)) algoId.value = algos[0]
})
watch(algoId, (id) => {
  const ops = OPERATORS.filter((o) => o.algos.includes(id)).map((o) => o.id)
  if (!ops.includes(op.value)) op.value = ops[0]
})
watch([op, algoId, rankSize], resetPlayback)

function go(i: number) {
  stepIndex.value = Math.max(0, Math.min(steps.value.length - 1, i))
}
function first() { go(0) }
function prev() { go(stepIndex.value - 1) }
function next() { go(stepIndex.value + 1) }
function last() { go(steps.value.length - 1) }

function togglePlay() {
  if (playing.value) { stop(); return }
  playing.value = true
  timer = setInterval(() => {
    if (stepIndex.value >= steps.value.length - 1) { stop(); return }
    stepIndex.value++
  }, 1200)
}
function stop() {
  playing.value = false
  if (timer) { clearInterval(timer); timer = null }
}
onBeforeUnmount(stop)

const phaseLabel = computed<string>(() => {
  const map: Record<string, string> = {
    init: '初始',
    reduce: '归约 Reduce',
    broadcast: '广播 Broadcast',
    gather: '收集 Gather',
    exchange: '交换 Exchange',
    scatter: '分发 Scatter',
  }
  const phase = current.value?.phase
  return phase ? map[phase] || '' : ''
})

function fmtRankSize(v: string): number {
  const n = parseInt(v, 10)
  if (Number.isNaN(n)) return 8
  return Math.max(1, Math.min(8, n))
}

function onRankInput(e: Event) {
  rankSize.value = fmtRankSize((e.target as HTMLInputElement).value)
}
</script>

<template>
  <div class="page">
    <!-- 页头 -->
    <header class="hero">
      <div class="hero-badge">CANN · HCCL</div>
      <h1 class="hero-title">集合通信算法介绍</h1>
      <div class="hero-line" aria-hidden="true"></div>
    </header>

    <!-- 算法简介卡片 -->
    <section class="cards" aria-label="算法选择">
      <button
        v-for="a in algorithms"
        :key="a.id"
        class="card"
        :class="{ active: a.id === algoId }"
        type="button"
        @click="algoId = a.id"
      >
        <span class="card-name"><Icon :name="a.id" :size="16" />{{ a.name }}</span>
      </button>
    </section>

    <!-- 当前算法详解 -->
    <section class="algo-detail">
      <div class="algo-detail-head">
        <h2>{{ algo.name }} <span class="algo-en">{{ algo.nameEn }}</span></h2>
        <span class="chip">{{ algo.topology }}</span>
      </div>
      <p class="algo-desc">{{ algo.description }}</p>
      <div v-if="algo.formula" class="algo-formula">
        <span class="algo-formula-label">通信关系</span>
        <code>{{ algo.formula }}</code>
      </div>
      <ul class="algo-features">
        <li v-for="(f, i) in algo.features" :key="i">{{ f }}</li>
      </ul>
      <div v-if="algo.compare" class="algo-compare">
        <span class="algo-compare-label">与其它算法对比</span>
        <span>{{ algo.compare }}</span>
      </div>
    </section>

    <!-- 控制面板 -->
    <section class="panel" aria-label="参数配置">
      <div class="controls">
        <label class="control">
          <span class="control-label"><Icon name="op" :size="14" />算子类型</span>
          <select v-model="op">
            <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.label }}</option>
          </select>
        </label>

        <label class="control">
          <span class="control-label"><Icon name="algo" :size="14" />算法类型</span>
          <select v-model="algoId">
            <option v-for="a in supportedAlgos" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
        </label>

        <label class="control">
          <span class="control-label"><Icon name="reduce" :size="14" />规约类型</span>
          <select v-model="reduce" :disabled="!isReduceOp" :title="isReduceOp ? '' : '仅归约类算子使用归约类型'">
            <option v-for="r in REDUCE_TYPES" :key="r.id" :value="r.id">{{ r.label }}</option>
          </select>
        </label>

        <label class="control">
          <span class="control-label"><Icon name="rank" :size="14" />Rank 数量</span>
          <input
            :value="rankSize"
            type="number"
            min="1"
            max="8"
            step="1"
            @input="onRankInput"
          />
        </label>

        <div class="control static">
          <span class="control-label"><Icon name="data" :size="14" />输入数据</span>
          <span class="static-value">{{ INPUT_VALUE }}</span>
        </div>
      </div>
      <p class="op-hint">当前算子：<strong>{{ currentOperator.label }}</strong> — {{ currentOperator.desc }}</p>
    </section>

    <!-- 流程图播放器 -->
    <section class="panel viewer" aria-label="算法流程图">
      <div class="viewer-head">
        <div class="step-title">
          <span class="phase">{{ phaseLabel }}</span>
          <span>{{ current.title }}</span>
        </div>
        <span class="step-count">{{ stepIndex }}/{{ stepCount }}</span>
      </div>

      <div class="viewer-note">{{ current.note }}</div>
      <div class="link-info">本步通信链路：<strong>{{ currentEdges }}</strong> 条 · 全程累计建链：<strong>{{ totalEdges }}</strong> 条</div>

      <div class="viewer-canvas">
        <FlowViewer :step="current" :rank-size="rankSize" />
        <div class="legend">
          <span class="legend-item"><i class="dot dot-red"></i>红色箭头：归约（Reduce）</span>
          <span class="legend-item"><i class="dot dot-blue"></i>蓝色箭头：数据传输（发送 / 收集 / 广播）</span>
          <span class="legend-item"><i class="dot dot-rank"></i>方块 = 数据块（颜色 = 来源 rank；切分条纹 = 已归约；浅色 = 空槽位）</span>
        </div>
      </div>

      <div class="player">
        <button class="btn" type="button" @click="first" :disabled="stepIndex === 0" title="第一步"><Icon name="skip-back" :size="16" /></button>
        <button class="btn" type="button" @click="prev" :disabled="stepIndex === 0" title="上一步"><Icon name="chevron-left" :size="18" /></button>
        <button class="btn btn-play" type="button" @click="togglePlay" :title="playing ? '暂停' : '播放'">
          <Icon :name="playing ? 'pause' : 'play'" :size="16" />
        </button>
        <button class="btn" type="button" @click="next" :disabled="stepIndex >= stepCount" title="下一步"><Icon name="chevron-right" :size="18" /></button>
        <button class="btn" type="button" @click="last" :disabled="stepIndex >= stepCount" title="最后一步"><Icon name="skip-forward" :size="16" /></button>
      </div>
    </section>

    <!-- 结果 -->
    <section class="result" aria-label="最终结果">
      <div class="result-label">最终结果</div>
      <div class="result-value">{{ result.final }}</div>
    </section>
  </div>
</template>