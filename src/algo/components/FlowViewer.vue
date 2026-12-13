<script setup lang="ts">
import { computed } from 'vue'
import { BRAND, colorOf } from '../algo-spec'
import type { Block, Edge, Step } from '../algo-spec'

const props = defineProps<{
  step: Step
  rankSize: number
}>()

const W = 700
const H = 410
const CX = W / 2
const CY = H / 2
const R = 162
const CHIP_H = 40
const CHIP_R = 9

const positions = computed(() => {
  const n = props.rankSize
  if (n === 1) return [{ x: CX, y: CY }]
  return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n
    return { x: CX + R * Math.cos(angle), y: CY + R * Math.sin(angle) }
  })
})

// 芯片宽度随相邻 rank 间距自适应，尽量放大数据块
function chipW() {
  const n = props.rankSize
  if (n === 1) return 76
  const chord = 2 * R * Math.sin(Math.PI / n)
  return Math.max(46, Math.min(112, chord * 0.94))
}

// 第 j 个数据块在芯片内的矩形（单行一字排开）
function cellRect(pos: { x: number; y: number }, j: number) {
  const n = props.rankSize
  const cw = (chipW() - 6) / n
  const x0 = pos.x - chipW() / 2 + 3
  const y0 = pos.y - CHIP_H / 2 + 3
  return { x: x0 + j * cw, y: y0, w: cw - 1, h: CHIP_H - 6 }
}

// 数据块渲染：单来源=纯色；多来源=按来源数横向等分；空块=本 rank 颜色浅色占位
function blockRects(block: Block | null, rect: { x: number; y: number; w: number; h: number }, rankIndex: number) {
  if (block == null) {
    return [{ x: rect.x, y: rect.y, w: rect.w, h: rect.h, color: colorOf(rankIndex), opacity: 0.13 }]
  }
  if (block.o.length === 1) {
    return [{ x: rect.x, y: rect.y, w: rect.w, h: rect.h, color: colorOf(block.o[0]), opacity: 1 }]
  }
  const sh = rect.h / block.o.length
  return block.o.map((origin, s) => ({
    x: rect.x,
    y: rect.y + s * sh,
    w: rect.w,
    h: sh,
    color: colorOf(origin),
    opacity: 1,
  }))
}

// 连线两端落在芯片边界上
function edge(e: Edge) {
  const a = positions.value[e.from]
  const b = positions.value[e.to]
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const t = Math.min(
    ux !== 0 ? (chipW() / 2 + 2) / Math.abs(ux) : Infinity,
    uy !== 0 ? (CHIP_H / 2 + 2) / Math.abs(uy) : Infinity,
  )
  return { x1: a.x + ux * t, y1: a.y + uy * t, x2: b.x - ux * t, y2: b.y - uy * t }
}

function markerId(e: Edge) {
  return e.kind === 'reduce' ? 'url(#arrow-red)' : 'url(#arrow-blue)'
}
function strokeColor(e: Edge) {
  return e.kind === 'reduce' ? BRAND.red : BRAND.blue
}
function strokeWidth(e: Edge) {
  return e.kind === 'reduce' ? 2.2 : 1.8
}
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" class="flow-svg" role="img" aria-label="算法通信步骤图">
    <defs>
      <linearGradient id="chip-normal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF" />
        <stop offset="1" stop-color="#E7EBF1" />
      </linearGradient>
      <linearGradient id="chip-changed" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FDEAEC" />
        <stop offset="1" stop-color="#F6D2D8" />
      </linearGradient>
      <marker id="arrow-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0,0 L10,5 L0,10 Z" :fill="BRAND.red" />
      </marker>
      <marker id="arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0,0 L10,5 L0,10 Z" :fill="BRAND.blue" />
      </marker>
    </defs>

    <!-- 通信连线 -->
    <g>
      <line
        v-for="(e, i) in step.edges"
        :key="'e' + i"
        :x1="edge(e).x1"
        :y1="edge(e).y1"
        :x2="edge(e).x2"
        :y2="edge(e).y2"
        :stroke="strokeColor(e)"
        :stroke-width="strokeWidth(e)"
        :marker-end="markerId(e)"
      />
    </g>

    <!-- rank 节点 -->
    <g v-for="(r, i) in step.ranks" :key="'r' + i">
      <rect
        :x="positions[i].x - chipW() / 2 + 2"
        :y="positions[i].y - CHIP_H / 2 + 3"
        :width="chipW()"
        :height="CHIP_H"
        :rx="CHIP_R"
        fill="#000"
        opacity="0.08"
      />
      <rect
        :x="positions[i].x - chipW() / 2"
        :y="positions[i].y - CHIP_H / 2"
        :width="chipW()"
        :height="CHIP_H"
        :rx="CHIP_R"
        :fill="r.changed ? 'url(#chip-changed)' : 'url(#chip-normal)'"
        :stroke="r.changed ? BRAND.red : BRAND.black"
        stroke-width="1.5"
      />

      <template v-for="(v, j) in r.blocks" :key="'b' + j">
        <rect
          v-for="(sg, si) in blockRects(v, cellRect(positions[i], j), i)"
          :key="'s' + si"
          :x="sg.x"
          :y="sg.y"
          :width="sg.w"
          :height="sg.h"
          :fill="sg.color"
          :opacity="sg.opacity"
        />
      </template>

      <text :x="positions[i].x" :y="positions[i].y + CHIP_H / 2 + 14" class="rank-label" text-anchor="middle">
        rank {{ i }}
      </text>
    </g>
  </svg>
</template>

<style scoped>
.flow-svg {
  width: 100%;
  height: auto;
  display: block;
}
.rank-label {
  font-size: 10px;
  font-weight: 600;
  fill: #595757;
  font-family: 'Inter', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif;
}
</style>