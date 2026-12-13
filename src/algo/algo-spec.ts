// 共享常量与工具。数据块模型：{ v: 数值, o: 来源 rank 数组 }，颜色由来源 rank 决定。
export { BRAND } from '../common/meta'

export type ReduceType = 'sum' | 'min' | 'max' | 'prod'

export interface Block {
  v: number
  o: number[]
}

export type EdgeKind = 'reduce' | 'send'

export interface Edge {
  from: number
  to: number
  kind: EdgeKind
}

export interface RankSnapshot {
  id: number
  blocks: (Block | null)[]
  changed: boolean
}

export interface Step {
  title: string
  phase: string
  note?: string
  edges: Edge[]
  ranks: RankSnapshot[]
}

export interface StepResult {
  steps: Step[]
  final: string
}

export type BlockGrid = (Block | null)[][]

export type RSCore = (n: number, m: number, cur: BlockGrid, reduceType: ReduceType, steps: Step[]) => BlockGrid
export type AGCore = (n: number, m: number, cur: BlockGrid, steps: Step[]) => BlockGrid

export type OpId = 'reducescatter' | 'allgather' | 'allreduce' | 'reduce' | 'scatter' | 'alltoall' | 'batchsendrecv'
export type OpFn = (reduceType: ReduceType, n: number) => StepResult

export interface Algorithm {
  id: string
  name: string
  nameEn: string
  tagline: string
  complexity: string
  topology: string
  formula: string
  description: string
  compare: string
  features: string[]
  reducescatter?: OpFn
  allgather?: OpFn
  allreduce?: OpFn
  reduce?: OpFn
  scatter?: OpFn
  alltoall?: OpFn
  batchsendrecv?: OpFn
}

export const DATA_TYPE = 'fp32'
export const INPUT_VALUE = 2

export interface OperatorDef {
  id: OpId
  label: string
  desc: string
  algos: string[]
}

export const OPERATORS: OperatorDef[] = [
  { id: 'allreduce', label: 'AllReduce', desc: '所有 rank 得到全局归约结果', algos: ['mesh', 'ring', 'nhr', 'rhd', 'nb', 'hd'] },
  { id: 'reducescatter', label: 'ReduceScatter', desc: '每个 rank 得到自己分块的归约结果', algos: ['mesh', 'ring', 'nhr', 'rhd', 'nb', 'hd'] },
  { id: 'allgather', label: 'AllGather', desc: '所有 rank 收集到全部数据', algos: ['mesh', 'ring', 'nhr', 'rhd', 'nb', 'hd'] },
  { id: 'reduce', label: 'Reduce', desc: '归约结果汇总到 root（rank 0）', algos: ['mesh', 'nhr', 'rhd'] },
  { id: 'scatter', label: 'Scatter', desc: 'root 的数据分发给各 rank', algos: ['mesh', 'ring', 'nhr', 'rhd'] },
  { id: 'alltoall', label: 'AlltoAll', desc: '数据在 rank 之间置换交换', algos: ['mesh', 'pairwise'] },
  { id: 'batchsendrecv', label: 'BatchSendRecv', desc: '每个 rank 与对端一对一收发', algos: ['mesh'] },
]

export interface ReduceTypeDef {
  id: ReduceType
  label: string
}

export const REDUCE_TYPES: ReduceTypeDef[] = [
  { id: 'sum', label: 'sum（求和）' },
  { id: 'min', label: 'min（求最小值）' },
  { id: 'max', label: 'max（求最大值）' },
  { id: 'prod', label: 'prod（求乘积）' },
]

// 使用归约类型的算子
export const REDUCE_OPS: string[] = ['allreduce', 'reducescatter', 'reduce']

export function reduceValues(values: number[], type: ReduceType): number {
  if (!values.length) return INPUT_VALUE
  switch (type) {
    case 'min':
      return Math.min(...values)
    case 'max':
      return Math.max(...values)
    case 'prod':
      return values.reduce((a, b) => a * b, 1)
    default:
      return values.reduce((a, b) => a + b, 0)
  }
}

export function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i)
}

// 8 色高区分度色板
export const PALETTE: string[] = [
  '#E6194B', '#F58220', '#B8860B', '#2F9E44',
  '#00ACC1', '#2563EB', '#7C3AED', '#DB2777',
]
export function colorOf(i: number): string {
  return PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length]
}

// ---- 数据块 ----
export function makeBlock(v: number, o: number[]): Block {
  return { v, o: [...new Set(o)].sort((a, b) => a - b) }
}
export function cloneBlock(b: Block | null): Block | null {
  return b == null ? null : { v: b.v, o: b.o.slice() }
}
export function fullBlocks(n: number): BlockGrid {
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, () => makeBlock(INPUT_VALUE, [r])),
  )
}
export function selfBlocks(n: number): BlockGrid {
  return Array.from({ length: n }, (_, r) => {
    const arr: (Block | null)[] = Array(n).fill(null)
    arr[r] = makeBlock(INPUT_VALUE, [r])
    return arr
  })
}
export function cloneBlocks(blocks: BlockGrid): BlockGrid {
  return blocks.map((row) => row.map(cloneBlock))
}
export function allIds(n: number): Set<number> {
  return new Set(range(n))
}
export function snapshotBlocks(blocks: BlockGrid, changed?: Set<number>): RankSnapshot[] {
  return blocks.map((row, r) => ({
    id: r,
    blocks: row.map(cloneBlock),
    changed: changed ? changed.has(r) : false,
  }))
}
export function reduceBlock(acc: Block | null, b: Block | null, type: ReduceType): Block | null {
  if (b == null) return acc
  if (acc == null) return cloneBlock(b)
  return { v: reduceValues([acc.v, b.v], type), o: [...new Set([...acc.o, ...b.o])].sort((x, y) => x - y) }
}
export function mergeBlock(local: Block | null, src: Block | null): Block | null {
  if (src == null) return local
  if (local == null) return cloneBlock(src)
  return src.o.length > local.o.length ? cloneBlock(src) : local
}

// 非 2 的幂折叠/展开：把多余 rank 并入 2 的幂次块，结束后再回传
export function foldExtras(n: number, m: number, extras: number, blocks: BlockGrid, reduceType?: ReduceType | null): Edge[] {
  const edges: Edge[] = []
  for (let e = 0; e < extras; e++) {
    const from = m + e
    const to = e
    edges.push({ from, to, kind: reduceType ? 'reduce' : 'send' })
    for (let j = 0; j < n; j++) {
      if (reduceType) blocks[to][j] = reduceBlock(blocks[to][j], blocks[from][j], reduceType)
      else if (blocks[from][j] != null) blocks[to][j] = cloneBlock(blocks[from][j])
    }
  }
  return edges
}

export function unfoldExtras(m: number, extras: number, blocks: BlockGrid): Edge[] {
  const edges: Edge[] = []
  for (let e = 0; e < extras; e++) {
    edges.push({ from: e, to: m + e, kind: 'send' })
    blocks[m + e] = blocks[e].map(cloneBlock)
  }
  return edges
}

export function initStep(n: number, blocks: BlockGrid, note?: string): Step {
  return {
    title: '初始状态',
    phase: 'init',
    note: note || `每个 rank 持有 ${n} 块数据（颜色 = 来源 rank，每块 ${INPUT_VALUE}，${DATA_TYPE}）`,
    edges: [],
    ranks: snapshotBlocks(blocks),
  }
}

export function allGatherInit(n: number): Step {
  return initStep(n, selfBlocks(n), `每个 rank 持有 1 块自己的数据（${INPUT_VALUE}，颜色 = 来源 rank）`)
}

// ---- 步骤组装 ----
// 给非“初始状态”步骤补“第 i 步”前缀
export function numberSteps(steps: Step[]): Step[] {
  return steps.map((s, i) => (i === 0 ? s : { ...s, title: `第 ${i} 步 · ${s.title}` }))
}

export function reduceScatterFinal(reduceType: ReduceType, n: number): string {
  const total = reduceValues(Array(n).fill(INPUT_VALUE), reduceType)
  return `每个 rank 得到自己负责分块的归约结果（第 r 块 = ${total}）`
}
export function allGatherFinal(n: number): string {
  return `每个 rank 收集到全部 ${n} 块数据`
}
export function allReduceFinal(reduceType: ReduceType, n: number): string {
  const total = reduceValues(Array(n).fill(INPUT_VALUE), reduceType)
  return `每个 rank 得到全部 ${n} 块，每块 = ${reduceType}(${Array(n).fill(INPUT_VALUE).join(', ')}) = ${total}`
}

// AllReduce = ReduceScatter 阶段 + AllGather 阶段
export function composeAllReduce(rsSteps: Step[], agSteps: Step[], reduceType: ReduceType, n: number): StepResult {
  return { steps: numberSteps([rsSteps[0], ...rsSteps.slice(1), ...agSteps]), final: allReduceFinal(reduceType, n) }
}

// ---- 通用算子（算法无关的逻辑视图）----
export function transposeAlltoAll(n: number, algoName: string): StepResult {
  const steps: Step[] = [
    initStep(n, fullBlocks(n), `每个 rank 持有 ${n} 块数据（均为自身颜色，第 j 块发往 rank j）`),
  ]
  const edges: Edge[] = []
  for (let r = 0; r < n; r++) {
    for (let j = 0; j < n; j++) {
      if (j !== r) edges.push({ from: r, to: j, kind: 'send' })
    }
  }
  const after: BlockGrid = Array.from({ length: n }, () => Array.from({ length: n }, (_, j) => makeBlock(INPUT_VALUE, [j])))
  steps.push({
    title: '置换（AlltoAll）',
    phase: 'exchange',
    note: `${algoName}：每个 rank 把第 j 块发给 rank j，转置后 rank r 收到来自各 rank 的第 r 块`,
    edges,
    ranks: snapshotBlocks(after, allIds(n)),
  })
  return { steps: numberSteps(steps), final: '每个 rank 得到来自每个其它 rank 的一份数据（转置完成）' }
}

export function reduceToRoot(reduceType: ReduceType, n: number, algoName: string): StepResult {
  const steps: Step[] = [initStep(n, fullBlocks(n))]
  const edges: Edge[] = []
  for (let r = 1; r < n; r++) edges.push({ from: r, to: 0, kind: 'reduce' })
  const total = reduceValues(Array(n).fill(INPUT_VALUE), reduceType)
  const after = fullBlocks(n)
  after[0] = Array.from({ length: n }, () => makeBlock(total, range(n)))
  steps.push({
    title: '归约（汇总到 root）',
    phase: 'reduce',
    note: `${algoName}：所有 rank 把全部数据块发给 rank 0，rank 0 归约 = ${total}`,
    edges,
    ranks: snapshotBlocks(after, allIds(n)),
  })
  return { steps: numberSteps(steps), final: `rank 0 得到全部 ${n} 块的归约结果 = ${total}` }
}

export function scatterFromRoot(n: number, algoName: string): StepResult {
  const init: BlockGrid = Array.from({ length: n }, (_, r) =>
    r === 0 ? Array.from({ length: n }, () => makeBlock(INPUT_VALUE, [0])) : Array(n).fill(null),
  )
  const steps: Step[] = [initStep(n, init, `rank 0 持有 ${n} 块数据，将分发给各 rank`)]
  const edges: Edge[] = []
  for (let j = 1; j < n; j++) edges.push({ from: 0, to: j, kind: 'send' })
  const after = init.map((row) => row.map(cloneBlock))
  for (let j = 1; j < n; j++) {
    after[j][j] = makeBlock(INPUT_VALUE, [0])
    after[0][j] = null
  }
  steps.push({
    title: '分发（Scatter）',
    phase: 'scatter',
    note: `${algoName}：rank 0 把第 j 块发给 rank j`,
    edges,
    ranks: snapshotBlocks(after, allIds(n)),
  })
  return { steps: numberSteps(steps), final: '每个 rank 得到来自 rank 0 的一份数据' }
}

export function batchSendRecv(n: number, algoName: string): StepResult {
  const steps: Step[] = [initStep(n, fullBlocks(n))]
  const edges: Edge[] = []
  for (let r = 0; r < n; r++) {
    const to = (r + 1) % n
    if (to !== r) edges.push({ from: r, to, kind: 'send' })
  }
  const after: BlockGrid = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, () => makeBlock(INPUT_VALUE, [(r - 1 + n) % n])),
  )
  steps.push({
    title: '一对一收发（BatchSendRecv）',
    phase: 'exchange',
    note: `${algoName}：rank r 把数据发给 rank (r+1)，收到 rank (r-1) 的数据`,
    edges,
    ranks: snapshotBlocks(after, allIds(n)),
  })
  return { steps: numberSteps(steps), final: '每个 rank 收到对端（rank r-1）的数据' }
}

// ---- 层次类算法（NHR / RHD）通用构建 ----
export function largestPowerOf2(n: number): number {
  let p = 1
  while (p * 2 <= n) p *= 2
  return p
}

export interface HierarchicalOpts {
  rs?: boolean
  ag?: boolean
  gatherInit?: boolean
  noFold?: boolean
}

// rsCore/agCore 为各算法自定义的归约/收集循环，签名 (n, m, cur, reduceType?, steps) => 新 blocks
export function buildHierarchical(
  n: number,
  reduceType: ReduceType | null,
  opts: HierarchicalOpts,
  rsCore: RSCore,
  agCore: AGCore,
): StepResult {
  const { rs, ag, gatherInit, noFold } = opts
  const m = largestPowerOf2(n)
  const extras = n - m
  const steps: Step[] = [gatherInit ? allGatherInit(n) : initStep(n, fullBlocks(n))]
  let cur: BlockGrid = gatherInit ? selfBlocks(n) : fullBlocks(n)

  if (extras > 0 && !noFold) {
    const edges = foldExtras(n, m, extras, cur, reduceType)
    steps.push({
      title: reduceType ? '折叠（并入 2 的幂次块）' : '折叠（收集多余 rank）',
      phase: reduceType ? 'reduce' : 'gather',
      note: `非 2 的幂：rank ${m}~${n - 1} 把数据并入 rank 0~${extras - 1}`,
      edges,
      ranks: snapshotBlocks(cur, allIds(n)),
    })
  }

  if (rs) cur = rsCore(n, m, cur, reduceType as ReduceType, steps)
  if (ag) cur = agCore(n, m, cur, steps)

  if (extras > 0 && !noFold) {
    const edges = unfoldExtras(m, extras, cur)
    steps.push({
      title: '展开（回传结果）',
      phase: 'broadcast',
      note: `把结果回传给 rank ${m}~${n - 1}`,
      edges,
      ranks: snapshotBlocks(cur, allIds(n)),
    })
  }

  const final = rs && ag ? allReduceFinal(reduceType as ReduceType, n) : rs ? reduceScatterFinal(reduceType as ReduceType, n) : allGatherFinal(n)
  return { steps: numberSteps(steps), final }
}

// ---- Reduce 到 root（NHR / RHD 共用：递归折半）----
export function halvingReduceToRoot(reduceType: ReduceType, n: number): StepResult {
  const m = largestPowerOf2(n)
  const extras = n - m
  const steps: Step[] = [initStep(n, fullBlocks(n))]
  const cur: BlockGrid = fullBlocks(n)

  if (extras > 0) {
    const edges = foldExtras(n, m, extras, cur, reduceType)
    steps.push({
      title: '折叠（并入 2 的幂次块）',
      phase: 'reduce',
      note: `非 2 的幂：rank ${m}~${n - 1} 把数据并入 rank 0~${extras - 1}`,
      edges,
      ranks: snapshotBlocks(cur, allIds(n)),
    })
  }

  const K = Math.floor(Math.log2(m))
  for (let k = 0; k < K; k++) {
    const d = 1 << k
    const edges: Edge[] = []
    const changed = new Set<number>()
    for (let i = 0; i < m; i++) {
      if (((i >> k) & 1) !== 1) continue
      const to = i - d
      edges.push({ from: i, to, kind: 'reduce' })
      for (let b = 0; b < n; b++) cur[to][b] = reduceBlock(cur[to][b], cur[i][b], reduceType)
      changed.add(i)
      changed.add(to)
    }
    steps.push({
      title: `归约到 root（距离 2^${k}）`,
      phase: 'reduce',
      note: `rank (i−${d}) 接收 rank i 的数据并归约`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }

  const total = reduceValues(Array(n).fill(INPUT_VALUE), reduceType)
  return { steps: numberSteps(steps), final: `rank 0 得到全部 ${n} 块的归约结果 = ${total}` }
}

// ---- Scatter：root 沿环逐跳分发（Ring）----
export function ringScatterFromRoot(n: number): StepResult {
  const init: BlockGrid = Array.from({ length: n }, (_, r) =>
    r === 0 ? Array.from({ length: n }, () => makeBlock(INPUT_VALUE, [0])) : Array(n).fill(null),
  )
  const steps: Step[] = [initStep(n, init, `rank 0 持有 ${n} 块数据，将沿环分发给各 rank`)]
  let cur = init
  let forward: (number | null)[] = Array(n).fill(null) // rank r 下一步要转发的块索引

  for (let k = 1; k < n; k++) {
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    for (let r = 1; r < n; r++) {
      if (forward[r] == null) continue
      const to = (r + 1) % n
      if (to === 0) continue
      edges.push({ from: r, to, kind: 'send' })
      next[to][forward[r]!] = cloneBlock(cur[r][forward[r]!])
      next[r][forward[r]!] = null
      changed.add(r)
      changed.add(to)
    }
    if (n > 1) {
      edges.push({ from: 0, to: 1, kind: 'send' })
      next[1][n - k] = cloneBlock(cur[0][n - k])
      next[0][n - k] = null
      changed.add(0)
      changed.add(1)
    }
    const newForward: (number | null)[] = Array(n).fill(null)
    newForward[1] = n - k
    for (let r = 1; r < n; r++) {
      if (forward[r] == null) continue
      const to = (r + 1) % n
      if (to !== 0) newForward[to] = forward[r]
    }
    forward = newForward
    cur = next
    steps.push({
      title: '分发（沿环）',
      phase: 'scatter',
      note: 'rank 0 沿环注入数据块，各 rank 逐跳转发',
      edges,
      ranks: snapshotBlocks(cur, allIds(n)),
    })
  }
  return { steps: numberSteps(steps), final: '每个 rank 得到来自 rank 0 的一份数据' }
}

// ---- Scatter：root 反向折半分发（NHR / RHD 共用）----
export function halvingScatterFromRoot(n: number): StepResult {
  const init: BlockGrid = Array.from({ length: n }, (_, r) =>
    r === 0 ? Array.from({ length: n }, () => makeBlock(INPUT_VALUE, [0])) : Array(n).fill(null),
  )
  const steps: Step[] = [initStep(n, init, `rank 0 持有 ${n} 块数据，将分发给各 rank`)]
  let cur = init
  const m = largestPowerOf2(n)
  const K = Math.floor(Math.log2(m))

  for (let k = K - 1; k >= 0; k--) {
    const d = 1 << k
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    for (let i = 0; i < m; i++) {
      if (((i >> k) & 1) === 1) continue
      const to = i + d
      if (to >= n) continue
      let sent = false
      for (let b = 0; b < m; b++) {
        if (((b >> k) & 1) === 1 && cur[i][b] != null) {
          next[to][b] = cloneBlock(cur[i][b])
          next[i][b] = null
          sent = true
        }
      }
      if (sent) {
        edges.push({ from: i, to, kind: 'send' })
        changed.add(i)
        changed.add(to)
      }
    }
    cur = next
    steps.push({
      title: `分发（距离 2^${k}）`,
      phase: 'scatter',
      note: `rank i 把第 (i+${d}) 块发给 rank (i+${d})`,
      edges,
      ranks: snapshotBlocks(cur, allIds(n)),
    })
  }

  if (n > m) {
    const edges: Edge[] = []
    const changed = new Set<number>()
    for (let j = m; j < n; j++) {
      edges.push({ from: 0, to: j, kind: 'send' })
      cur[j][j] = cloneBlock(cur[0][j])
      cur[0][j] = null
      changed.add(0)
      changed.add(j)
    }
    steps.push({
      title: '分发（直达剩余 rank）',
      phase: 'scatter',
      note: `rank 0 把第 ${m}~${n - 1} 块直接发给对应 rank`,
      edges,
      ranks: snapshotBlocks(cur, allIds(n)),
    })
  }
  return { steps: numberSteps(steps), final: '每个 rank 得到来自 rank 0 的一份数据' }
}

// ---- AlltoAll：逐对交换（Pairwise，n-1 轮）----
// 2 的幂：rank r 与 rank (r ⊕ k) 蝶形成对（对称交换）；非 2 的幂：rank r 与 rank (r+k) 轮转交换
export function pairwiseAlltoAll(n: number): StepResult {
  const pow2 = (n & (n - 1)) === 0
  const steps: Step[] = [initStep(n, fullBlocks(n))]
  let cur = fullBlocks(n)

  for (let k = 1; k < n; k++) {
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()

    if (pow2) {
      const seen = new Set<number>()
      for (let r = 0; r < n; r++) {
        const p = r ^ k
        if (p >= n || p === r || seen.has(r) || seen.has(p)) continue
        seen.add(r)
        seen.add(p)
        edges.push({ from: r, to: p, kind: 'send' })
        edges.push({ from: p, to: r, kind: 'send' })
        next[r][p] = makeBlock(INPUT_VALUE, [p])
        next[p][r] = makeBlock(INPUT_VALUE, [r])
        changed.add(r)
        changed.add(p)
      }
    } else {
      for (let r = 0; r < n; r++) {
        const p = (r + k) % n
        edges.push({ from: r, to: p, kind: 'send' })
        next[r][p] = makeBlock(INPUT_VALUE, [p])
        changed.add(r)
      }
    }

    cur = next
    steps.push({
      title: `逐对交换（第 ${k} 轮）`,
      phase: 'exchange',
      note: pow2 ? `rank r 与 rank (r ⊕ ${k}) 成对交换数据块` : `rank r 与 rank (r+${k}) 轮转交换数据块`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return { steps: numberSteps(steps), final: '每个 rank 得到来自每个其它 rank 的一份数据（逐对完成）' }
}