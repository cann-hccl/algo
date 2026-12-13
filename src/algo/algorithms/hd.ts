import { buildHierarchical, type Algorithm, type ReduceType, type StepResult } from '../algo-spec'
import { rhdRSCore, rhdAGCore } from './rhd'

export const hd: Algorithm = {
  id: 'hd',
  name: 'HD',
  nameEn: 'Halving-Doubling',
  tagline: '折半 / 倍增：i ⊕ 2^k 蝶形（纯 2 的幂）',
  complexity: 'O(⌈log₂ p⌉)',
  topology: '星型 / 胖树拓扑（折半 / 倍增）',
  formula: '对端 rank = i ⊕ 2^k（k = 0,1,…,⌊log₂ p⌋−1）',
  description:
    'HD 是折半 / 倍增算法，rank i 与 rank (i ⊕ 2^k) 蝶形成对通信，通信步数为对数级，仅适用于 2 的幂规模。',
  compare: '纯蝶形，仅支持 2 的幂；非 2 的幂需用 RHD 的递归折叠。',
  features: [
    '蝶形配对：rank i 与 rank (i ⊕ 2^k) 成对交换',
    '通信步数为 ⌈log₂ p⌉，时延低',
    '仅支持 2 的幂规模（非 2 的幂需 RHD 的递归折叠）',
  ],
  reducescatter(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true, noFold: true }, rhdRSCore, rhdAGCore)
  },
  allgather(_rt: ReduceType, n: number): StepResult {
    return buildHierarchical(n, null, { ag: true, gatherInit: true, noFold: true }, rhdRSCore, rhdAGCore)
  },
  allreduce(reduceType: ReduceType, n: number): StepResult {
    return buildHierarchical(n, reduceType, { rs: true, ag: true, noFold: true }, rhdRSCore, rhdAGCore)
  },
}