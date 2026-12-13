import {
  reduceBlock,
  mergeBlock,
  cloneBlocks,
  snapshotBlocks,
  buildHierarchical,
} from '../algo-spec'
import type { Algorithm, BlockGrid, Edge, ReduceType, Step, StepResult } from '../algo-spec'

export const nb: Algorithm = {
  id: 'nb',
  name: 'NB',
  nameEn: 'Nonuniform Bruck',
  tagline: '非均匀 Bruck：发送到 rank+2^k（距离递增）',
  complexity: 'O(⌈log₂ p⌉)',
  topology: '星型 / 胖树拓扑（Bruck 倍增）',
  formula: 'RS 与 AG 均发送到 rank+2^k、接收自 rank−2^k（距离 1→2→4）',
  description:
    'NB 是非均匀 Bruck 算法（理论模型）：归约与收集阶段均顺时针发送到 rank+2^k、接收自 rank−2^k，距离递增（1→2→4），通信步数为对数级。',
  compare: 'RS、AG 均顺时针发送到 rank+2^k、距离递增（1→2→4）；NHR 的 RS 逆时针（rank−2^k）、AG 顺时针但距离递减（4→2→1）。',
  features: [
    '有向发送到 rank+2^k、接收自 rank−2^k',
    '通信步数为 ⌈log₂ p⌉，时延低',
    '非 2 的幂时数据块数量非均匀，仍保持对数步数',
  ],
  reducescatter(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true }, nbRSCore, nbAGCore)
  },
  allgather(_rt: ReduceType, n: number): StepResult {
    return buildHierarchical(n, null, { ag: true, gatherInit: true }, nbRSCore, nbAGCore)
  },
  allreduce(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true, ag: true }, nbRSCore, nbAGCore)
  },
}

// Bruck 归约：发送到 rank+2^k、接收自 rank−2^k（距离 1→2→4→…）
function nbRSCore(n: number, m: number, cur: BlockGrid, reduceType: ReduceType, steps: Step[]): BlockGrid {
  const K = Math.floor(Math.log2(m))
  for (let k = 0; k < K; k++) {
    const d = 1 << k
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    // 有向环中选择归约对象：块编号 b ≡ 接收方 (mod 2^(k+1))（低位 k+1 位对齐），仅比第 k 位会污染其它块。
    const mask = (d << 1) - 1
    for (let i = 0; i < m; i++) {
      const sendTo = (i + d) % m
      edges.push({ from: i, to: sendTo, kind: 'reduce' })
      for (let b = 0; b < n; b++) {
        if ((b & mask) === (sendTo & mask)) {
          next[sendTo][b] = reduceBlock(next[sendTo][b], cur[i][b], reduceType)
        }
      }
      changed.add(i)
      changed.add(sendTo)
    }
    cur = next
    steps.push({
      title: `归约（距离 2^${k}）`,
      phase: 'reduce',
      note: `rank i 发送到 rank (i+${d})，接收自 rank (i−${d}) 并归约`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return cur
}

// Bruck 收集：发送到 rank+2^k（距离 1→2→4→…）
function nbAGCore(n: number, m: number, cur: BlockGrid, steps: Step[]): BlockGrid {
  const K = Math.floor(Math.log2(m))
  for (let k = 0; k < K; k++) {
    const d = 1 << k
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    for (let i = 0; i < m; i++) {
      const sendTo = (i + d) % m
      edges.push({ from: i, to: sendTo, kind: 'send' })
      for (let b = 0; b < n; b++) {
        next[sendTo][b] = mergeBlock(next[sendTo][b], cur[i][b])
      }
      changed.add(i)
      changed.add(sendTo)
    }
    cur = next
    steps.push({
      title: `收集（距离 2^${k}）`,
      phase: 'gather',
      note: `rank i 发送到 rank (i+${d})，交换已归约的数据块`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return cur
}