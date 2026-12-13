import { mesh } from './mesh'
import { ring } from './ring'
import { nhr } from './nhr'
import { rhd } from './rhd'
import { nb } from './nb'
import { hd } from './hd'
import { pairwise } from './pairwise'
import { transposeAlltoAll, reduceToRoot, scatterFromRoot, batchSendRecv, type Algorithm, type OpId, type ReduceType, type StepResult } from '../algo-spec'

// 新增算法：在此注册即可
export const algorithms: Algorithm[] = [mesh, ring, nhr, rhd, hd, nb, pairwise]
export const algorithmsById: Record<string, Algorithm> = Object.fromEntries(algorithms.map((a): [string, Algorithm] => [a.id, a]))

type SharedOpFn = (a: Algorithm, reduceType: ReduceType, n: number) => StepResult

// 算法无关的算子（各算法共用一套逻辑视图）
const SHARED_OPS: Partial<Record<OpId, SharedOpFn>> = {
  alltoall: (a, _rt, n) => transposeAlltoAll(n, a.name),
  reduce: (a, rt, n) => reduceToRoot(rt, n, a.name),
  scatter: (a, _rt, n) => scatterFromRoot(n, a.name),
  batchsendrecv: (a, _rt, n) => batchSendRecv(n, a.name),
}

export function getSteps(algoId: string, op: OpId, reduceType: ReduceType, n: number): StepResult {
  const a = algorithmsById[algoId]
  if (a[op]) return a[op](reduceType, n)
  const shared = SHARED_OPS[op]
  if (shared) return shared(a, reduceType, n)
  throw new Error(`算法 ${algoId} 不支持算子 ${op}`)
}