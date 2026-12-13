import {
  fullBlocks,
  selfBlocks,
  snapshotBlocks,
  reduceBlock,
  mergeBlock,
  cloneBlocks,
  initStep,
  allGatherInit,
  numberSteps,
  composeAllReduce,
  reduceScatterFinal,
  allGatherFinal,
  ringScatterFromRoot,
} from '../algo-spec'
import type { Algorithm, BlockGrid, Edge, ReduceType, Step, StepResult } from '../algo-spec'

export const ring: Algorithm = {
  id: 'ring',
  name: 'Ring',
  nameEn: 'Ring',
  tagline: '环形拓扑：每个 NPU 只与左右邻居通信',
  complexity: 'O(p)',
  topology: '星型 / 胖树拓扑下的环形互联',
  formula: 'rank r 只与 rank (r±1) mod p 通信（左右邻居）',
  description:
    'Ring 算法把所有 NPU 首尾相连成环，每张卡有左邻居与右邻居，沿环逐跳完成数据交换与归约。',
  compare: '对比 NHR / RHD / HD / NB：步数线性（O(p)），但只与左右邻居通信、关系最简单。',
  features: [
    '只与左右邻居通信，通信关系简单，抗网络拥塞',
    '通信步数与规模线性相关（O(p)），规模大时延迟较高',
    '适合节点数较少、数据量较大、网络存在拥塞的场景',
  ],
  reducescatter(reduceType: ReduceType, n: number): StepResult {
    const rs = ringReduceScatter(reduceType, n)
    return { steps: numberSteps(rs.steps), final: reduceScatterFinal(reduceType, n) }
  },
  allgather(_rt: ReduceType, n: number): StepResult {
    return { steps: numberSteps([allGatherInit(n), ...ringAllGatherSteps(n, selfBlocks(n)).steps]), final: allGatherFinal(n) }
  },
  scatter(_rt: ReduceType, n: number): StepResult {
    return ringScatterFromRoot(n)
  },
  allreduce(reduceType: ReduceType, n: number): StepResult {
    const rs = ringReduceScatter(reduceType, n)
    return composeAllReduce(rs.steps, ringAllGatherSteps(n, rs.blocks).steps, reduceType, n)
  },
}

// 阶段一 ReduceScatter：沿环逐块归约
function ringReduceScatter(reduceType: ReduceType, n: number): { steps: Step[]; blocks: BlockGrid } {
  const steps: Step[] = [initStep(n, fullBlocks(n))]
  let cur = fullBlocks(n)
  for (let k = 0; k < n - 1; k++) {
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    for (let r = 0; r < n; r++) {
      const to = (r + 1) % n
      if (to === r) continue
      const seg = ((r - k) % n + n) % n
      edges.push({ from: r, to, kind: 'reduce' })
      next[to][seg] = reduceBlock(next[to][seg], cur[r][seg], reduceType)
      changed.add(r)
      changed.add(to)
    }
    cur = next
    steps.push({
      title: '归约（向右邻居）',
      phase: 'reduce',
      note: `rank r 把第 (r-${k}) mod ${n} 块累计值发给右邻居 rank (r+1) 并归约`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return { steps, blocks: cur }
}

// 阶段二 AllGather：沿环转发
function ringAllGatherSteps(n: number, blocks: BlockGrid): { steps: Step[] } {
  const steps: Step[] = []
  let cur = blocks
  for (let k = 0; k < n - 1; k++) {
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    for (let r = 0; r < n; r++) {
      const to = (r + 1) % n
      if (to === r) continue
      edges.push({ from: r, to, kind: 'send' })
      for (let b = 0; b < n; b++) next[to][b] = mergeBlock(next[to][b], cur[r][b])
      changed.add(to)
    }
    cur = next
    steps.push({
      title: '收集（向右邻居）',
      phase: 'gather',
      note: '每个 rank 沿环向右邻居转发数据块，逐步收集全部',
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return { steps }
}