import { pairwiseAlltoAll, type Algorithm, type ReduceType, type StepResult } from '../algo-spec'

export const pairwise: Algorithm = {
  id: 'pairwise',
  name: 'Pairwise',
  nameEn: 'Pairwise',
  tagline: '逐对通信：每步与一个对端成对交换',
  complexity: 'O(p)',
  topology: '逐对交换（仅 AlltoAll）',
  formula: '第 k 步：rank r 与 rank (r+k) mod p 成对交换',
  description:
    'Pairwise 是逐对通信算法，仅用于 AlltoAll / AlltoAllV，通信步数较多（线性复杂度），但可避免网络“一打多”现象。',
  compare: '逐对交换，步数 O(p)，避免网络“一打多”；仅用于 AlltoAll。',
  features: [
    '每步只与一个对端成对收发，无“一打多”',
    '通信步数为线性（O(p)），时延相对较高',
    '适合需要规避网络拥塞的 AlltoAll 场景',
  ],
  alltoall(_rt: ReduceType, n: number): StepResult {
    return pairwiseAlltoAll(n)
  },
}