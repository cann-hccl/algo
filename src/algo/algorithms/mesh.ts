import {
  INPUT_VALUE,
  fullBlocks,
  selfBlocks,
  snapshotBlocks,
  reduceValues,
  makeBlock,
  range,
  allIds,
  initStep,
  allGatherInit,
  numberSteps,
  composeAllReduce,
  reduceScatterFinal,
  allGatherFinal,
  cloneBlock,
} from '../algo-spec'
import type { Algorithm, BlockGrid, Edge, ReduceType, Step, StepResult } from '../algo-spec'

export const mesh: Algorithm = {
  id: 'mesh',
  name: 'Mesh',
  nameEn: 'Full Mesh',
  tagline: '全互联拓扑：任意两个 NPU 直接通信',
  complexity: 'O(1)',
  topology: 'FullMesh 全连接拓扑',
  formula: '任意 rank r ↔ rank s（r ≠ s）直接通信，一步直达',
  description:
    'Mesh 是 FullMesh 互联拓扑内的基础算法，任意两个 NPU 之间都能直接收发数据，一步完成通信，时延最低。',
  compare: '对比其它拓扑算法：步数最少（O(1)），但链路开销最大（p×(p-1)），仅适合小规模全互联。',
  features: [
    '任意两两直连，并发利用双工链路的双向带宽',
    '通信步数最少（O(1)），但需要 p×(p-1) 条链路，资源开销大',
    '适合节点数较少、硬件为 FullMesh 互联的场景',
  ],
  reducescatter(reduceType: ReduceType, n: number): StepResult {
    const rs = meshReduceScatter(reduceType, n)
    return { steps: numberSteps(rs.steps), final: reduceScatterFinal(reduceType, n) }
  },
  allgather(_rt: ReduceType, n: number): StepResult {
    return { steps: numberSteps([allGatherInit(n), ...meshAllGatherSteps(n, selfBlocks(n)).steps]), final: allGatherFinal(n) }
  },
  allreduce(reduceType: ReduceType, n: number): StepResult {
    const rs = meshReduceScatter(reduceType, n)
    return composeAllReduce(rs.steps, meshAllGatherSteps(n, rs.blocks).steps, reduceType, n)
  },
}

function meshReduceScatter(reduceType: ReduceType, n: number): { steps: Step[]; blocks: BlockGrid } {
  const steps: Step[] = [initStep(n, fullBlocks(n))]
  const edges: Edge[] = []
  for (let r = 0; r < n; r++) {
    for (let j = 0; j < n; j++) {
      if (j !== r) edges.push({ from: r, to: j, kind: 'reduce' })
    }
  }
  const total = reduceValues(Array(n).fill(INPUT_VALUE), reduceType)
  const blocks: BlockGrid = Array.from({ length: n }, (_, r) => {
    const a = Array.from({ length: n }, () => makeBlock(INPUT_VALUE, [r]))
    a[r] = makeBlock(total, range(n))
    return a
  })
  steps.push({
    title: '归约（ReduceScatter）',
    phase: 'reduce',
    note: `全互联一步归约：rank r 把第 j 块发给 rank j，归约出第 r 块 = ${total}`,
    edges,
    ranks: snapshotBlocks(blocks, allIds(n)),
  })
  return { steps, blocks }
}

function meshAllGatherSteps(n: number, blocks: BlockGrid): { steps: Step[] } {
  const edges: Edge[] = []
  for (let r = 0; r < n; r++) {
    for (let j = 0; j < n; j++) {
      if (j !== r) edges.push({ from: r, to: j, kind: 'send' })
    }
  }
  const after: BlockGrid = Array.from({ length: n }, () =>
    Array.from({ length: n }, (_, j) => cloneBlock(blocks[j][j])),
  )
  return {
    steps: [
      {
        title: '收集（AllGather）',
        phase: 'gather',
        note: 'rank r 把第 r 块广播给所有 rank',
        edges,
        ranks: snapshotBlocks(after, allIds(n)),
      },
    ],
  }
}