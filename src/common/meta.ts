// 共享元数据：Ascend 品牌配色 + 选路页的标签/枚举映射（配色与 style.css 的 CSS 变量一致）。

export const BRAND: Record<string, string> = {
  red: '#C7000B',
  black: '#000000',
  gray: '#595757',
  blue: '#002FA7',
  line: '#E5E5E5',
  bg: '#F7F7F9',
  redSoft: '#FDEAEC',
  blueSoft: '#EEF1FB',
}

export interface NetLayerMeta {
  label: string
  color: string
  soft: string
}

// ---- net_layer（对应 yml 中 stage.net_layer；0/1 表示跨 Server 内 + Server 间的合并模板）----
export const NET_LAYERS: Record<string, NetLayerMeta> = {
  0: { label: 'Server 内', color: '#002FA7', soft: '#EEF1FB' },
  1: { label: 'Server 间', color: '#2F9E44', soft: '#EAF6ED' },
  2: { label: 'SuperPod 间', color: '#7C3AED', soft: '#F3EDFD' },
  '0/1': { label: 'Server 内 + Server 间', color: '#0E7490', soft: '#E0F2F7' },
}

// ---- 阶段（对应 yml 中 stage.phase）----
export const PHASES: Record<string, string> = {
  allreduce: 'AllReduce',
  reduce_scatter: 'ReduceScatter',
  allgather: 'AllGather',
  broadcast: 'Broadcast',
  reduce: 'Reduce',
  scatter: 'Scatter',
  alltoall: 'AlltoAll',
  barrier: 'Barrier',
  send: 'Send',
  recv: 'Recv',
  batch_send_recv: 'BatchSendRecv',
}

// ---- 底层算法（对应 stage.algo）----
export const ALGOS: Record<string, string> = {
  mesh: 'Mesh',
  nhr: 'NHR',
  ring: 'Ring',
  hd: 'HD',
  nb: 'NB',
  rhd: 'RHD',
  pairwise: 'Pairwise',
  mesh_concur: 'Mesh Concur',
  mesh_chunk: 'Mesh Chunk',
  nhr_reduce: 'NHR Reduce',
  nhr_multilink: 'NHR MultiLink',
  host: 'Host',
}

// ---- 算子显示顺序与标签（顺序未列出的自动追加到末尾）----
export const OP_ORDER: string[] = [
  'allreduce',
  'reduce_scatter',
  'reduce_scatter_v',
  'allgather',
  'allgather_v',
  'broadcast',
  'reduce',
  'scatter',
  'alltoall',
  'alltoall_v',
  'alltoall_vc',
  'barrier',
  'send',
  'recv',
  'batch_send_recv',
]
export const OP_LABELS: Record<string, string> = {
  allreduce: 'AllReduce',
  reduce_scatter: 'ReduceScatter',
  reduce_scatter_v: 'ReduceScatterV',
  allgather: 'AllGather',
  allgather_v: 'AllGatherV',
  broadcast: 'Broadcast',
  reduce: 'Reduce',
  scatter: 'Scatter',
  alltoall: 'AlltoAll',
  alltoall_v: 'AlltoAllV',
  alltoall_vc: 'AlltoAllVC',
  barrier: 'Barrier',
  send: 'Send',
  recv: 'Recv',
  batch_send_recv: 'BatchSendRecv',
}

// ---- 数据类型规范顺序与标签（对应 yml 中 data_type）----
export const DTYPE_ORDER: string[] = ['fp16', 'bf16', 'fp32', 'fp64', 'int8', 'int16', 'int32', 'int64', 'uint64']
export const DTYPE_LABELS: Record<string, string> = {
  fp16: 'fp16',
  bf16: 'bf16',
  fp32: 'fp32',
  fp64: 'fp64',
  int8: 'int8',
  int16: 'int16',
  int32: 'int32',
  int64: 'int64',
  uint64: 'uint64',
}

// ---- 规约类型（对应 yml 中 reduce_op）----
export const REDUCE_OP_ORDER: string[] = ['sum', 'min', 'max', 'prod']
export const REDUCE_OP_LABELS: Record<string, string> = {
  sum: 'sum（求和）',
  min: 'min（最小值）',
  max: 'max（最大值）',
  prod: 'prod（乘积）',
}

// ---- 产品类型（对应 yml 中 soc）----
export const SOC_LABELS: Record<string, string> = {
  Ascend950PR: 'Ascend 950PR',
  Ascend950DT: 'Ascend 950DT',
}

// ---- 展开模式（对应 yml 中 op_expansion，顺序未列出的自动追加到末尾）----
export const OP_EXPANSION_ORDER: string[] = ['AI_CPU', 'CCU_MS', 'CCU_SCHED']
export const OP_EXPANSION_LABELS: Record<string, string> = {
  AI_CPU: 'AI_CPU（默认）',
  CCU_MS: 'CCU_MS',
  CCU_SCHED: 'CCU_SCHED',
}