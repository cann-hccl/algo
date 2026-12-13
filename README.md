# HCCL 算法选择策略 & 算法原理

1. **算法选择策略**：展示不同产品 / 算子 / 数据类型 / 集群规模 / 数据量 / 规约类型场景下的算法选择结果
2. **集合通信算法**：图文介绍 HCCL 基础算法（Mesh / Ring / NHR / RHD / NB / HD / Pairwise），演示各算子的通信步骤

在线地址：<https://cann-hccl.github.io/algo>

## 目录结构

```
├── ops/                # 算法选择规则表，yml 格式
└── src/
    ├── App.vue         # 双页签壳
    ├── style.css       # 全局样式
    ├── common/meta.ts  # 配色与枚举/标签映射
    ├── algo/           # 页签二：算法演示
    └── selector/       # 页签一：算法选择
```

## 本地开发

```bash
npm install
npm run dev       # http://localhost:5173/
npm run typecheck # 类型检查（vue-tsc）
npm run build     # 生产构建到 dist/
npm run preview   # 预览构建产物
```

## 部署

基于 GitHub Actions 部署到 GitHub Pages

## License

[Apache License 2.0](./License)
