<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { OPS_ORDERED, deriveOptions, matchRule, type DeriveOptions } from './rules'
import { SOC_LABELS, DTYPE_LABELS, REDUCE_OP_LABELS, OP_EXPANSION_LABELS, OP_LABELS } from '../common/meta'
import StagePipeline from './components/StagePipeline.vue'

const soc = ref<string>('Ascend950DT')
const opExpansion = ref<string>('AI_CPU')
const op = ref<string>('allreduce')
const dataType = ref<string>('fp32')
const ranks = ref<number>(16)
const bytes = ref<number>(16 * 1024 * 1024)
const reduceOp = ref<string>('sum')

const options = computed<DeriveOptions>(() => deriveOptions(op.value))

interface Stop {
  value: number
  pct: number
}

// 离散档位，非均匀间距
function nearestIndex(stops: Stop[], value: number): number {
  let best = 0
  let bd = Infinity
  stops.forEach((s, i) => {
    const d = Math.abs(s.value - value)
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

// 集群规模档位
const rankStops = computed<Stop[]>(() =>
  [
    { value: 2, pct: 0 },
    { value: 4, pct: 9 },
    { value: 8, pct: 20 },
    { value: 16, pct: 34 },
    { value: 32, pct: 62 },
    { value: 64, pct: 100 },
  ].filter((s) => s.value <= options.value.maxRanks),
)
const rankIndex = computed<number>({
  get: () => nearestIndex(rankStops.value, ranks.value),
  set: (i) => {
    const stops = rankStops.value
    const s = stops[Math.max(0, Math.min(stops.length - 1, Math.round(i)))]
    if (s) ranks.value = s.value
  },
})

// 数据量档位
const bytesStops = computed<Stop[]>(() => {
  const max = options.value.maxBytes
  const kb = 1024
  const mb = kb ** 2
  const gb = kb ** 3
  const list: Stop[] = [
    { value: 1, pct: 0 },
    { value: kb, pct: 6 },
    { value: mb, pct: 13 },
    { value: 4 * mb, pct: 22 },
    { value: 16 * mb, pct: 34 },
    { value: 64 * mb, pct: 50 },
    { value: 256 * mb, pct: 68 },
    { value: gb, pct: 84 },
  ].filter((s) => s.value < max)
  list.push({ value: max, pct: 100 })
  return list
})
const bytesIndex = computed<number>({
  get: () => nearestIndex(bytesStops.value, bytes.value),
  set: (i) => {
    const stops = bytesStops.value
    const s = stops[Math.max(0, Math.min(stops.length - 1, Math.round(i)))]
    if (s) bytes.value = s.value
  },
})

// 轨道/拇指位置
const rankPct = computed<number>(() => rankStops.value[rankIndex.value]?.pct ?? 0)
const bytesPct = computed<number>(() => bytesStops.value[bytesIndex.value]?.pct ?? 0)

const result = computed(() =>
  matchRule(op.value, {
    soc: soc.value,
    opExpansion: opExpansion.value,
    dataType: options.value.hasData ? dataType.value : null,
    ranks: ranks.value,
    bytes: options.value.hasBytes ? bytes.value : null,
    reduceOp: options.value.hasReduceOp ? reduceOp.value : null,
  }),
)

// CCU 展开回退到非原生引擎
const fallback = computed<boolean>(() => {
  const r = result.value.rule
  return !!r && opExpansion.value.startsWith('CCU_') && r.engine !== opExpansion.value
})

function fmtBytes(n: number): string {
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = n
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  const s = v % 1 === 0 ? v.toFixed(0) : v.toFixed(2)
  return `${s}${units[i]}`
}

// 失焦/回车提交：解析 → 夹紧 → 吸附
const rankDraft = ref<string>('16')

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB']
const BYTE_UNIT_FACTOR: Record<string, number> = {
  B: 1,
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  TB: 1024 ** 4,
}

// bytes 为规范值，单位取能整除的最大单位
const byteNum = ref<string>('16')
const byteUnit = ref<string>('MB')

const byteUnits = computed<string[]>(() => BYTE_UNITS.filter((u) => BYTE_UNIT_FACTOR[u] <= options.value.maxBytes))

// 宽度随内容自适应（1 字符 ≈ 1ch）
const rankInputCh = computed<number>(() => Math.max(rankDraft.value.length, 1))
const byteInputCh = computed<number>(() => Math.max(byteNum.value.length, 1))

function naturalByteUnit(v: number): string {
  for (let i = BYTE_UNITS.length - 1; i >= 0; i--) {
    if (v % BYTE_UNIT_FACTOR[BYTE_UNITS[i]] === 0) return BYTE_UNITS[i]
  }
  return 'B'
}

function fmtByteNum(v: number, unit: string): string {
  const n = v / BYTE_UNIT_FACTOR[unit]
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '')
}

function syncByteFields() {
  byteUnit.value = naturalByteUnit(bytes.value)
  byteNum.value = fmtByteNum(bytes.value, byteUnit.value)
}

function commitRank() {
  const n = parseInt(rankDraft.value, 10)
  if (!Number.isFinite(n)) {
    rankDraft.value = String(ranks.value)
    return
  }
  const clamped = Math.min(Math.max(n, 2), options.value.maxRanks)
  ranks.value = rankStops.value[nearestIndex(rankStops.value, clamped)].value
  rankDraft.value = String(ranks.value)
}

function setBytes(raw: number) {
  const clamped = Math.min(Math.max(raw, 1), options.value.maxBytes)
  bytes.value = bytesStops.value[nearestIndex(bytesStops.value, clamped)].value
}

function commitByteNum() {
  const n = parseFloat(byteNum.value)
  if (!Number.isFinite(n)) {
    syncByteFields()
    return
  }
  setBytes(n * BYTE_UNIT_FACTOR[byteUnit.value])
}

function onByteUnitChange(e: Event) {
  const u = (e.target as HTMLSelectElement).value
  const n = parseFloat(byteNum.value)
  if (!Number.isFinite(n)) {
    syncByteFields()
    return
  }
  setBytes(n * BYTE_UNIT_FACTOR[u])
}

function blurOnEnter(e: KeyboardEvent) {
  ;(e.target as HTMLElement).blur()
}

// 拖动后同步草稿
watch(ranks, (v) => {
  rankDraft.value = String(v)
}, { immediate: true })
watch(bytes, () => {
  syncByteFields()
}, { immediate: true })

// 切换算子后夹紧各维度
watch(op, () => {
  const o = deriveOptions(op.value)
  if (!o.socs.includes(soc.value)) soc.value = o.socs[0]
  if (!o.opExpansions.includes(opExpansion.value)) opExpansion.value = o.opExpansions[0]
  dataType.value = o.dataTypes.includes('fp32') ? 'fp32' : o.dataTypes[0] || 'fp32'
  if (o.hasReduceOp) reduceOp.value = o.reduceOps.includes('sum') ? 'sum' : o.reduceOps[0]
  ranks.value = Math.min(Math.max(ranks.value, 2), o.maxRanks)
  if (o.hasBytes) bytes.value = Math.min(Math.max(bytes.value, 1), o.maxBytes)
}, { immediate: true })
</script>

<template>
  <div class="page">
    <header class="hero">
      <div class="hero-badge">CANN · HCCL</div>
      <h1 class="hero-title">算法选择策略</h1>
      <div class="hero-line" aria-hidden="true"></div>
    </header>

    <!-- 控制面板 -->
    <section class="panel" aria-label="参数配置">
      <div class="controls sel-controls">
        <div class="sel-row">
          <label class="control">
            <span class="control-label">产品类型</span>
            <select v-model="soc">
              <option v-for="s in options.socs" :key="s" :value="s">{{ SOC_LABELS[s] || s }}</option>
            </select>
          </label>

          <label class="control">
            <span class="control-label">展开模式</span>
            <select v-model="opExpansion">
              <option v-for="e in options.opExpansions" :key="e" :value="e">{{ OP_EXPANSION_LABELS[e] || e }}</option>
            </select>
          </label>

          <span v-if="options.hasReduceOp" class="control-spacer" aria-hidden="true"></span>

          <label class="control">
            <span class="control-label">集群规模（rank 数量）</span>
            <span class="slider-track">
              <span class="slider">
                <span class="slider-rail">
                  <span class="slider-fill" :style="{ width: rankPct + '%' }"></span>
                  <span class="slider-thumb" :style="{ left: rankPct + '%' }"></span>
                  <input v-model.number="rankIndex" type="range" min="0" :max="rankStops.length - 1" step="1" />
                </span>
                <span class="slider-val">
                  <input v-model="rankDraft" class="val-input" type="text" inputmode="numeric" :style="{ width: rankInputCh + 'ch' }" @blur="commitRank" @keyup.enter="blurOnEnter" />
                  <span class="val-unit">p</span>
                </span>
              </span>
              <span class="slider-scale">
                <span class="tick" style="left: 0%">2p</span>
                <span class="tick" style="left: 100%">{{ options.maxRanks }}p</span>
              </span>
            </span>
          </label>
        </div>

        <div class="sel-row">
          <label class="control">
            <span class="control-label">算子类型</span>
            <select v-model="op">
              <option v-for="o in OPS_ORDERED" :key="o" :value="o">{{ OP_LABELS[o] || o }}</option>
            </select>
          </label>

          <label v-if="options.hasReduceOp" class="control">
            <span class="control-label">规约类型</span>
            <select v-model="reduceOp">
              <option v-for="r in options.reduceOps" :key="r" :value="r">{{ REDUCE_OP_LABELS[r] || r }}</option>
            </select>
          </label>

          <label v-if="options.hasData" class="control">
            <span class="control-label">数据类型</span>
            <select v-model="dataType">
              <option v-for="t in options.dataTypes" :key="t" :value="t">{{ DTYPE_LABELS[t] || t }}</option>
            </select>
          </label>

          <label v-if="options.hasBytes" class="control">
            <span class="control-label">数据量</span>
            <span class="slider-track">
              <span class="slider">
                <span class="slider-rail">
                  <span class="slider-fill" :style="{ width: bytesPct + '%' }"></span>
                  <span class="slider-thumb" :style="{ left: bytesPct + '%' }"></span>
                  <input v-model.number="bytesIndex" type="range" min="0" :max="bytesStops.length - 1" step="1" />
                </span>
                <span class="slider-val">
                  <input v-model="byteNum" class="val-input" type="text" inputmode="decimal" :style="{ width: byteInputCh + 'ch' }" title="数据量数值（按右侧单位，回车或失焦提交并按档位吸附）" @blur="commitByteNum" @keyup.enter="blurOnEnter" />
                  <span class="val-unit-box">
                    <select :value="byteUnit" class="val-select" aria-label="数据量单位" @change="onByteUnitChange">
                      <option v-for="u in byteUnits" :key="u" :value="u">{{ u }}</option>
                    </select>
                  </span>
                </span>
              </span>
              <span class="slider-scale">
                <span class="tick" style="left: 0%">1B</span>
                <span class="tick" style="left: 100%">{{ fmtBytes(options.maxBytes) }}</span>
              </span>
            </span>
          </label>
        </div>
      </div>
    </section>

    <!-- 命中结果 -->
    <template v-if="result.rule">
      <section class="panel result-panel" aria-label="命中结果">
        <div class="result-head">
          <div class="algo-name">{{ result.rule.algo }}</div>
          <div class="result-chips">
            <span v-if="fallback" class="chip chip-fallback">回退 {{ opExpansion }} → {{ result.rule.engine }}</span>
            <span class="chip chip-engine">{{ result.rule.engine }}</span>
            <span class="chip chip-exec">{{ result.rule.executor }}</span>
            <span v-if="options.hasReduceOp" class="chip">{{ reduceOp }}</span>
            <span v-if="options.hasData" class="chip">{{ dataType }}</span>
          </div>
        </div>
        <p class="result-note">{{ result.rule.note }}</p>
        <div class="result-meta">
          engine <code>{{ result.rule.engine }}</code> · executor <code>{{ result.rule.executor }}</code> ·
          数据量 <code>{{ fmtBytes(bytes) }}</code> · ranks <code>{{ ranks }}p</code>
        </div>
        <StagePipeline :rule="result.rule" />
      </section>
    </template>

    <!-- 未命中 -->
    <section v-else class="panel miss-panel" aria-label="未命中">
      <div class="miss-title">未知算法</div>
    </section>
  </div>
</template>

<style scoped>
.sel-controls {
  flex-direction: column;
  align-items: stretch;
  gap: 16px;
}
.sel-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 22px;
  align-items: flex-end;
}
.control-spacer {
  flex: 0 0 auto;
  min-width: 150px;
}
.result-meta code {
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--blue);
  background: var(--blue-soft);
  border-radius: 4px;
  padding: 1px 6px;
}
.slider-track {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.slider {
  display: flex;
  align-items: center;
  gap: 12px;
}
.slider-rail {
  position: relative;
  width: 200px;
  height: 20px;
}
.slider-rail::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  height: 6px;
  border-radius: 999px;
  background: var(--line);
}
.slider-fill {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  height: 6px;
  border-radius: 999px;
  background: var(--red);
}
.slider-thumb {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid var(--red);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  pointer-events: none;
}
.slider-rail input[type='range'] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: none;
  min-width: 0;
  background: transparent;
  opacity: 0;
  outline: none;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}
.slider-scale {
  position: relative;
  width: 200px;
  height: 16px;
}
.slider-scale .tick {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-size: 10px;
  color: var(--gray);
  line-height: 1;
  white-space: nowrap;
}
.slider-scale .tick:first-child {
  transform: none;
}
.slider-scale .tick:last-child {
  transform: translateX(-100%);
}
.slider-val {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: baseline;
  gap: 2px;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  font-size: 13px;
  font-weight: 800;
  color: var(--blue);
  line-height: 1;
}
.val-input {
  font: inherit;
  color: inherit;
  background: transparent;
  border: none;
  border-bottom: 1px solid transparent;
  border-radius: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
  text-align: left;
  outline: none;
  box-shadow: none;
}
.val-input:hover {
  border-bottom-color: var(--line);
}
.val-input:focus {
  border-bottom-color: var(--red);
  box-shadow: none;
}
.val-unit {
  font: inherit;
}
.val-unit-box {
  position: relative;
  padding-right: 7px;
  font: inherit;
  color: inherit;
  line-height: 1;
}
.val-select {
  font: inherit;
  color: inherit;
  background: transparent;
  border: none;
  border-bottom: 1px solid transparent;
  border-radius: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;
  outline: none;
  box-shadow: none;
}
.val-unit-box::after {
  content: '';
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  border-left: 3px solid transparent;
  border-right: 3px solid transparent;
  border-top: 4px solid currentColor;
  opacity: 0.5;
  pointer-events: none;
}
.val-unit-box:hover .val-select {
  border-bottom-color: var(--line);
}
.val-unit-box:focus-within .val-select {
  border-bottom-color: var(--red);
}

.chip-fallback {
  color: #92400e;
  border-color: #f59e0b;
  background: #fef3c7;
  font-weight: 700;
}

.result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.algo-name {
  font-size: 22px;
  font-weight: bold;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--red);
  word-break: break-all;
}
.result-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  font-size: 12px;
  color: var(--gray);
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 3px 10px;
}
.chip-engine {
  color: var(--blue);
  border-color: var(--blue);
  background: var(--blue-soft);
  font-weight: 700;
}
.chip-exec {
  color: var(--red);
  border-color: var(--red);
  background: var(--red-soft);
  font-weight: 700;
}
.result-note {
  margin: 12px 0 8px;
  font-size: 14px;
  color: var(--gray);
}
.result-meta {
  font-size: 13px;
  color: var(--gray);
}

.miss-panel {
  border-left: 4px solid var(--red);
}
.miss-title {
  font-size: 18px;
  font-weight: 800;
  color: var(--red);
}
</style>