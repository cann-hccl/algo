# Ascend 950 算法选择表

根据机型、集群规模、算子类型、数据量，查询算法选择结果

## 约定

- `(a, b]` 表示 `a < x ≤ b`。`ranks` 是卡数。`2G` = 2147483648。
- **`bytes` = 传给 hccl_test 的 `-b`/`-e` 参数**（字节数，`count = -b / dtypeSize`）。到算子接口的换算：
  - **allreduce / reduce / broadcast**：不改写 `count`，算子单卡输入 = `bytes`（不除以 ranksize）。
  - **其余算子**（allgather / reduce_scatter / scatter / alltoall 及 V 变体）：`count = count / rank_size`，算子单卡输入 = `bytes / ranksize`（除以 ranksize）。
  - 即 `bytes = -b`；是否除 ranksize 是算子内部行为，查表无需关心。
- `op_expansion`：展开模式。`AI_CPU` = 默认（`-a default`）；`CCU_MS`/`CCU_SCHED` = 显式 `-a ccu_ms`/`-a ccu_sched`。
- `engine`：实际落点引擎（CCU 遇 int8/64bit/prod 或大数据量回退时 ≠ op_expansion）。
- `executor`：编排类型，决定 `stages` 的时序：
  - `sole` = 单模板；`parallel` = 同一 phase 下多个 net_layer 并行、不同 phase 串行；`sequence` = 全串行。
- `stages`：统一扁平，每条 = `{phase, net_layer, algo, template}`，列表顺序 = 拓扑序。
  - `net_layer`：`0` = 只 Server 内、`1` = 只 Server 间、`0/1` = 跨 Server 内 + Server 间（扁平 mesh/ring 横跨全卡）。
- 引擎前缀：`Aicpu`→AICPU_TS、`CcuMS`→CCU_MS、`CcuSched`→CCU_SCHED。

## 选路原理

不设展开模式时，A5 默认加速器 = AICPU_TS → 候选 {AICPU_TS, HOSTCPU}，硬过滤后 cost 最低者胜。
显式 `-a ccu_ms`/`-a ccu_sched` 才走 CCU：候选 {CCU_MS, CCU_SCHED, AICPU_TS, HOSTCPU}；CCU 不支持 int8/64bit/prod 或大数据量时自动回退 AICPU（回退后算法同默认 `AI_CPU`）。16p+ 无 2 层 CCU_MS 算法，`ccu_ms` 自动落 `ccu_sched`。

## 算法选择结果（bytes = `-b`）

覆盖规模：8p(`118`)、16p(`11b2`)、32p(`11b4`)、64p(`11_64`)，soc=Ascend950DT；default(AI_CPU) 与 CCU 两个展开。切点如下（"≤X → Y" 表示 X 及以下走前者、以上走后者）。

### 默认展开（AI_CPU）

| 算子 | 8p | 16p | 32p | 64p |
|---|---|---|---|---|
| allreduce | OneShot≤512K → TwoShot≤16M → Concur | SoleNHR≤8M → ParallelMeshNHR | 同16p | 同16p |
| reduce | SoleMesh≤512K → TwoShot | SoleMesh≤256K → SoleNHR≤1M → ParallelMeshNHR | SoleMesh≤128K → SoleNHR≤2M → ParallelMeshNHR | SoleNHR≤8M → ParallelMeshNHR |
| broadcast | SoleMeshTwoShot | ParallelMeshNHR | 同16p | 同16p |
| allgather | SoleMesh≤16M → Concur | SoleNHR≤8M → ParallelMeshNHR | SoleNHR≤8M → ParallelMeshNHR | SoleNHR≤16M → ParallelMeshNHR |
| reduce_scatter | SoleMesh≤32M → Chunk | SoleNHR≤16M → ParallelMeshNHR | SoleNHR≤16M → ParallelMeshNHR | SoleNHR≤32M → ParallelMeshNHR |
| scatter | SoleMesh | SoleNHR≤256K → ParallelMeshNHR | ParallelMeshNHR | ParallelMeshNHR |
| alltoall | 单通道≤8M → 多通道 | 单通道≤32M → 多通道 | 单通道≤32M → 多通道 | 单通道≤64M → 多通道 |
| V 变体 | SoleMesh | SoleMesh | SoleMesh | SoleMesh |

### CCU 展开（`ccu_ms`/`ccu_sched`；16p+ `ccu_ms` 落 `ccu_sched`）

| 算子 | 8p | 16p | 32p | 64p |
|---|---|---|---|---|
| allreduce | ccu_ms: OneShot≤256K→SoleMesh≤16M；ccu_sched: SoleMesh≤8M→TwoShot | SoleMesh≤256K → Seq≤16M → AicpuParallel | 同16p | Seq≤16M → AicpuParallel |
| reduce | SoleMesh/TwoShot | SoleNHR≤4M → AicpuParallel | 同16p | SoleNHR≤8M → AicpuParallel |
| broadcast | SoleMesh | SoleMesh≤4M → SoleNHR≤16M → AicpuParallel | 同16p | SoleMesh≤4M → SoleNHR(到32M) |
| allgather | SoleMesh≤16M → Concur(回退) | SoleMesh≤2M → Seq | SoleMesh≤1M → Seq | Seq |
| reduce_scatter | SoleMesh | SoleMesh≤256K → Seq≤2M → 2Die≤16M → AicpuParallel | SoleMesh≤256K → Seq≤8M → SoleNHR → AicpuParallel | Seq≤8M → SoleNHR |
| scatter | SoleMesh | CcuParallel≤4M → AicpuParallel | 同16p | CcuParallel |
| alltoall | SoleMesh | MultiLink | MultiLink | MultiLink |

## 说明

- **64bit / prod**（fp64/int64/uint64 或 `reduce_op=prod`）：多 board 下不走 SoleNHR/ParallelMeshNHR，固定走 `Sequence*NHRAicpuReduce*`（串行）；8p 下走 `SoleMesh`/`TwoShot`。yml 中 64bit 规则 `reduce_op` 已含 prod；非 64bit 的 prod 同走该专有路径（selector `IsDataTypeOrReduceTypeSpecial`）。
- **2G 内无 Sequence 切换**：allgather/reduce_scatter 的 `SequenceMeshConcurNHR` 由 `-b > 4G` 触发，超出"2G 以内"范围；allreduce 同理 `-b > 4G`。
- **切点为 cost 最低者胜**：selector 的 `selectAlgName` 只是候选提示，最终 `SelectMinCost` 在候选中取最小 cost，因此实际切点常早于 selector 的硬阈值（如 alltoall 150M、allreduce 32M、allgather 1M/卡）。
- **小数据切点随卡数漂移**（cost model `ratio=DEFAULT_RANK_SIZE/ranksize²`）：如 reduce 16p 是 SoleMesh→SoleNHR→Parallel=256K/1M，64p 无 SoleMesh、SoleNHR→Parallel≈8M。
- **V 变体**：默认展开全规模 `SoleMesh`（reduce_scatter_v 8p 在 `-b`>64M 转 `SoleMeshChunk`）。CCU 下 8p 走 `CcuSched*SoleMesh`，16p+ 回退 AICPU `SoleMesh`（allgather_v/reduce_scatter_v）或走 `MultiLink`（alltoall_v/alltoall_vc）。
- **未覆盖**：128p（2 POD）超出运行环境内存上限。

## 文件

| 文件 | 算子 |
|---|---|
| `allreduce.yml` | AllReduce |
| `allgather.yml` | AllGather |
| `allgather_v.yml` | AllGatherV |
| `reduce_scatter.yml` | ReduceScatter |
| `reduce_scatter_v.yml` | ReduceScatterV |
| `broadcast.yml` | Broadcast |
| `scatter.yml` | Scatter |
| `reduce.yml` | Reduce |
| `alltoall.yml` | AllToAll |
| `alltoall_v.yml` | AllToAllV |
| `alltoall_vc.yml` | AllToAllVC |
| `barrier.yml` | Barrier |
| `batch_send_recv.yml` | BatchSendRecv |
| `send.yml` | Send |
| `recv.yml` | Recv |
