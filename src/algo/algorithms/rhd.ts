import {
  reduceBlock,
  mergeBlock,
  cloneBlocks,
  snapshotBlocks,
  buildHierarchical,
  halvingReduceToRoot,
  halvingScatterFromRoot,
} from '../algo-spec'
import type { Algorithm, BlockGrid, Edge, ReduceType, Step, StepResult } from '../algo-spec'

export const rhd: Algorithm = {
  id: 'rhd',
  name: 'RHD',
  nameEn: 'Recursive Halving-Doubling',
  tagline: '递归折半 / 倍增：与 i ⊕ 2^k 蝶形配对',
  complexity: 'O(⌈log₂ p⌉)',
  topology: '星型 / 胖树拓扑（递归折半 / 倍增）',
  formula: '对端 rank = i ⊕ 2^k（k = 0,1,…,⌊log₂ p⌋−1）',
  description:
    'RHD 通过递归折半（Halving）与倍增（Doubling）完成数据交换，每步 rank i 与 rank (i ⊕ 2^k) 成对通信，通信步数为对数级。',
  compare: '蝶形对称交换 + 非 2 的幂递归折叠；HD 是其纯 2 的幂版本。',
  features: [
    '蝶形配对：rank i 与 rank (i ⊕ 2^k) 成对交换数据',
    '通信步数为 ⌈log₂ p⌉，时延低',
    '非 2 的幂时通过“折叠 / 展开”处理',
  ],
  reducescatter(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true }, rhdRSCore, rhdAGCore)
  },
  allgather(_rt: ReduceType, n: number): StepResult {
    return buildHierarchical(n, null, { ag: true, gatherInit: true }, rhdRSCore, rhdAGCore)
  },
  reduce(reduceType: ReduceType, n: number): StepResult {
    return halvingReduceToRoot(reduceType, n)
  },
  scatter(_rt: ReduceType, n: number): StepResult {
    return halvingScatterFromRoot(n)
  },
  allreduce(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true, ag: true }, rhdRSCore, rhdAGCore)
  },
}

// 递归折半归约（蝶形，距离 1→2→4→…）
export function rhdRSCore(n: number, m: number, cur: BlockGrid, reduceType: ReduceType, steps: Step[]): BlockGrid {
  const K = Math.floor(Math.log2(m))
  for (let k = 0; k < K; k++) {
    const d = 1 << k
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    const seen = new Set<number>()
    for (let i = 0; i < m; i++) {
      const j = i ^ d
      if (j >= m || seen.has(i) || seen.has(j)) continue
      seen.add(i)
      seen.add(j)
      edges.push({ from: i, to: j, kind: 'reduce' })
      edges.push({ from: j, to: i, kind: 'reduce' })
      for (let b = 0; b < n; b++) {
        if (((b >> k) & 1) === ((j >> k) & 1)) {
          next[j][b] = reduceBlock(next[j][b], cur[i][b], reduceType)
        } else {
          next[i][b] = reduceBlock(next[i][b], cur[j][b], reduceType)
        }
      }
      changed.add(i)
      changed.add(j)
    }
    cur = next
    steps.push({
      title: `归约（距离 2^${k}）`,
      phase: 'reduce',
      note: `rank i 与 rank (i ⊕ ${d}) 成对交换并归约一半数据块`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return cur
}

// 递归倍增收集（蝶形，距离 …→2→1）
export function rhdAGCore(n: number, m: number, cur: BlockGrid, steps: Step[]): BlockGrid {
  const K = Math.floor(Math.log2(m))
  for (let k = K - 1; k >= 0; k--) {
    const d = 1 << k
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    const seen = new Set<number>()
    for (let i = 0; i < m; i++) {
      const j = i ^ d
      if (j >= m || seen.has(i) || seen.has(j)) continue
      seen.add(i)
      seen.add(j)
      edges.push({ from: i, to: j, kind: 'send' })
      edges.push({ from: j, to: i, kind: 'send' })
      for (let b = 0; b < n; b++) {
        next[i][b] = mergeBlock(next[i][b], cur[j][b])
        next[j][b] = mergeBlock(next[j][b], cur[i][b])
      }
      changed.add(i)
      changed.add(j)
    }
    cur = next
    steps.push({
      title: `收集（距离 2^${k}）`,
      phase: 'gather',
      note: `rank i 与 rank (i ⊕ ${d}) 成对交换各自已收集的数据块`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return cur
}