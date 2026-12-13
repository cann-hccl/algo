// 规则匹配（第一个命中者胜）与下拉选项推导，数据全部来自 ops/*.yml。
import { RULES, OPS } from './yml'
import {
  OP_ORDER,
  DTYPE_ORDER,
  REDUCE_OP_ORDER,
  OP_EXPANSION_ORDER,
  SOC_LABELS,
} from '../common/meta'

export interface RuleCondition {
  op_expansion?: string | string[]
  soc?: string | string[]
  ranks?: string
  bytes?: string
  data_type?: string | string[]
  reduce_op?: string | string[]
}

export interface Stage {
  phase: string
  net_layer: number | string
  algo: string
  template?: string
}

export interface Rule {
  rule: RuleCondition
  algo: string
  engine: string
  executor: string
  stages: Stage[]
  note?: string
}

export interface DeriveOptions {
  socs: string[]
  opExpansions: string[]
  dataTypes: string[]
  reduceOps: string[]
  hasData: boolean
  hasBytes: boolean
  hasReduceOp: boolean
  maxRanks: number
  maxBytes: number
}

export interface Interval {
  open: string
  close: string
  lo: number
  hi: number
}

// 区间解析：支持 "(a, b]" / "[a, b)"，bytes 的 K/M/G/T 按 1024 进制；"NA" 视为通配。
const UNIT: Record<string, number> = { '': 1, B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 }

export function parseInterval(str: string | null | undefined): Interval | null {
  if (str == null || str === 'NA') return null
  const m = /^([\[(])\s*([0-9.]+)\s*([KMGTB]?)\s*,\s*([0-9.]+)\s*([KMGTB]?)\s*([\])])$/.exec(str)
  if (!m) return null
  const [, open, lo, loU, hi, hiU, close] = m
  return {
    open,
    close,
    lo: parseFloat(lo) * (UNIT[loU] ?? 1),
    hi: parseFloat(hi) * (UNIT[hiU] ?? 1),
  }
}

export function inInterval(value: unknown, str: string | null | undefined): boolean {
  const it = parseInterval(str)
  if (!it) return true
  if (typeof value !== 'number' || Number.isNaN(value)) return false
  const loOk = it.open === '(' ? value > it.lo : value >= it.lo
  const hiOk = it.close === ')' ? value < it.hi : value <= it.hi
  return loOk && hiOk
}

function listOf(v: unknown): string[] | null {
  if (v == null) return null
  return Array.isArray(v) ? (v as string[]) : [v as string]
}

// 值为 'NA' 或字段缺失 => 通配
function inList(input: string | null, v: unknown): boolean {
  if (v == null) return true
  const arr = listOf(v)
  if (arr == null || arr.includes('NA')) return true
  if (input == null) return false
  return arr.includes(input)
}

function uniq<T>(arr: T[]): T[] {
  return [...new Set(arr)]
}

// 算子列表（按规范顺序，未知算子追加到末尾）
export const OPS_ORDERED: string[] = [
  ...OP_ORDER.filter((o) => OPS.includes(o)),
  ...OPS.filter((o) => !OP_ORDER.includes(o)),
]

// 派生某个算子的可选输入项（全部来自 yml，规则增删后自动更新）
export function deriveOptions(op: string): DeriveOptions {
  const rules = RULES[op] || []
  const socs = uniq(rules.flatMap((r) => listOf(r.rule?.soc) || []))
  const dataTypes = uniq(rules.flatMap((r) => listOf(r.rule?.data_type) || []).filter((t) => t !== 'NA'))
  const reduceOps = uniq(rules.flatMap((r) => listOf(r.rule?.reduce_op) || []))
  const opExpansions = uniq(rules.map((r) => r.rule?.op_expansion).filter((t): t is string => t != null))
  const hasBytes = rules.some((r) => r.rule?.bytes != null && r.rule.bytes !== 'NA')

  // 拖动上限：取该算子规则里最大的 ranks / bytes 上界
  const rankMax = rules
    .map((r) => r.rule?.ranks)
    .filter((s): s is string => s != null && s !== 'NA')
    .map(parseInterval)
    .filter((it): it is Interval => it != null)
    .reduce((m, it) => Math.max(m, it.hi), 1)
  const byteMax = rules
    .map((r) => r.rule?.bytes)
    .filter((s): s is string => s != null && s !== 'NA')
    .map(parseInterval)
    .filter((it): it is Interval => it != null)
    .reduce((m, it) => Math.max(m, it.hi), 0)

  return {
    socs: uniq(Object.keys(SOC_LABELS).filter((s) => socs.includes(s))).concat(socs.filter((s) => !(s in SOC_LABELS))),
    opExpansions: OP_EXPANSION_ORDER.filter((t) => opExpansions.includes(t)).concat(opExpansions.filter((t) => !OP_EXPANSION_ORDER.includes(t))),
    dataTypes: DTYPE_ORDER.filter((t) => dataTypes.includes(t)).concat(dataTypes.filter((t) => !DTYPE_ORDER.includes(t))),
    reduceOps: REDUCE_OP_ORDER.filter((t) => reduceOps.includes(t)).concat(reduceOps.filter((t) => !REDUCE_OP_ORDER.includes(t))),
    hasData: dataTypes.length > 0,
    hasBytes,
    hasReduceOp: reduceOps.length > 0,
    maxRanks: rankMax,
    maxBytes: byteMax,
  }
}

// CCU 候选链（见 ops/README.md）：CCU_MS 16p+ 落 CCU_SCHED；int8/64bit/prod 回退 AICPU
const EXPANSION_FALLBACK: Record<string, string[]> = {
  CCU_MS: ['CCU_MS', 'CCU_SCHED', 'AI_CPU'],
  CCU_SCHED: ['CCU_SCHED', 'AI_CPU'],
}

export interface MatchInput {
  soc: string
  dataType: string | null
  ranks: number
  bytes: number | null
  reduceOp: string | null
}

export interface MatchRuleInput extends MatchInput {
  opExpansion: string
}

function matchOne(op: string, input: MatchInput, opExpansion: string): Rule | null {
  const rules = RULES[op]
  if (!rules?.length) return null
  for (const r of rules) {
    const c = r.rule || {}
    if (!inList(input.soc, c.soc)) continue
    if (c.op_expansion != null && !inList(opExpansion, c.op_expansion)) continue
    if (c.data_type != null && !inList(input.dataType, c.data_type)) continue
    if (c.ranks != null && !inInterval(input.ranks, c.ranks)) continue
    if (c.bytes != null && !inInterval(input.bytes, c.bytes)) continue
    if (c.reduce_op != null && !inList(input.reduceOp, c.reduce_op)) continue
    return r
  }
  return null
}

// 匹配：返回 { rule } 或 { rule: null }；首个命中者胜，CCU 展开按候选链逐级回退。
export function matchRule(op: string, input: MatchRuleInput): { rule: Rule | null } {
  const chain = EXPANSION_FALLBACK[input.opExpansion] || [input.opExpansion]
  for (const exp of chain) {
    const rule = matchOne(op, input, exp)
    if (rule) return { rule }
  }
  return { rule: null }
}