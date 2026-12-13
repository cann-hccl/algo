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

export const nhr: Algorithm = {
  id: 'nhr',
  name: 'NHR',
  nameEn: 'Nonuniform Hierarchical Ring',
  tagline: '非均衡层次环：与 2 的幂次距离节点通信',
  complexity: 'O(⌈log₂ p⌉)',
  topology: '星型 / 胖树拓扑（有向层次环）',
  formula: 'RS 发送到 rank−2^k（距离 1→2→4），AG 发送到 rank+2^k（距离 4→2→1）',
  description:
    'NHR 是非均衡的层次环：归约阶段逆时针发送到 rank−2^k、收集阶段顺时针发送到 rank+2^k，两阶段方向相反、构成环回，通信步数为对数级。',
  compare: 'RS 逆时针（rank−2^k、距离递增），AG 顺时针（rank+2^k、距离递减）；NB 的 RS/AG 均顺时针且距离递增。',
  features: [
    'RS 逆时针发送到 rank−2^k（距离 1→2→4），AG 顺时针发送到 rank+2^k（距离 4→2→1）',
    '通信步数为 ⌈log₂ p⌉，时延低',
    '非 2 的幂时通过“折叠 / 展开”保持最优性能',
  ],
  reducescatter(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true }, nhrRSCore, nhrAGCore)
  },
  allgather(_rt: ReduceType, n: number): StepResult {
    return buildHierarchical(n, null, { ag: true, gatherInit: true }, nhrRSCore, nhrAGCore)
  },
  reduce(reduceType: ReduceType, n: number): StepResult {
    return halvingReduceToRoot(reduceType, n)
  },
  scatter(_rt: ReduceType, n: number): StepResult {
    return halvingScatterFromRoot(n)
  },
  allreduce(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true, ag: true }, nhrRSCore, nhrAGCore)
  },
}

// 有向层次环归约（距离 1→2→4→…，逆时针发送到 rank−2^k）
function nhrRSCore(n: number, m: number, cur: BlockGrid, reduceType: ReduceType, steps: Step[]): BlockGrid {
  const K = Math.floor(Math.log2(m))
  for (let k = 0; k < K; k++) {
    const d = 1 << k
    const edges: Edge[] = []
    const next = cloneBlocks(cur)
    const changed = new Set<number>()
    // 有向环中选择归约对象：块编号 b ≡ 接收方 (mod 2^(k+1))（低位 k+1 位对齐），
    // 而不是只比第 k 位——i−2^k 会借位翻转低位，仅比第 k 位会污染其它块。
    const mask = (d << 1) - 1
    for (let i = 0; i < m; i++) {
      const sendTo = (i - d + m) % m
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
      note: `rank i 发送到 rank (i−${d})，接收自 rank (i+${d}) 并归约`,
      edges,
      ranks: snapshotBlocks(cur, changed),
    })
  }
  return cur
}

// 有向层次环收集（顺时针，距离 …→2→1）
function nhrAGCore(n: number, m: number, cur: BlockGrid, steps: Step[]): BlockGrid {
  const K = Math.floor(Math.log2(m))
  for (let k = K - 1; k >= 0; k--) {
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