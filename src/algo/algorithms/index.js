import { mesh } from './mesh.js'
import { ring } from './ring.js'
import { nhr } from './nhr.js'
import { rhd } from './rhd.js'
import { nb } from './nb.js'
import { hd } from './hd.js'
import { pairwise } from './pairwise.js'
import { transposeAlltoAll, reduceToRoot, scatterFromRoot, batchSendRecv } from '../algo-spec.js'

// 新增算法：在此注册即可
export const algorithms = [mesh, ring, nhr, rhd, hd, nb, pairwise]
export const algorithmsById = Object.fromEntries(algorithms.map(a => [a.id, a]))

// 算法无关的算子（各算法共用一套逻辑视图）
const SHARED_OPS = {
  alltoall: (a, rt, n) => transposeAlltoAll(n, a.name),
  reduce: (a, rt, n) => reduceToRoot(rt, n, a.name),
  scatter: (a, rt, n) => scatterFromRoot(n, a.name),
  batchsendrecv: (a, rt, n) => batchSendRecv(n, a.name),
}

export function getSteps(algoId, op, reduceType, n) {
  const a = algorithmsById[algoId]
  return a[op] ? a[op](reduceType, n) : SHARED_OPS[op](a, reduceType, n)
}