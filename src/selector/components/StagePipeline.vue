<script setup lang="ts">
import { computed } from 'vue'
import { NET_LAYERS, PHASES, ALGOS, BRAND } from '../../common/meta'
import type { Rule, Stage } from '../rules'

const props = defineProps<{
  rule: Rule
}>()

const stages = computed(() => props.rule.stages || [])
const executor = computed(() => props.rule.executor || 'sole')

// 拓扑序时间片：parallel 时同 phase 的多个 stage 并行（归并为一组），否则每个 stage 各自串行。
const steps = computed(() => {
  const list = stages.value
  if (!list.length) return []
  if (executor.value === 'parallel') {
    const groups: Stage[][] = []
    for (const st of list) {
      const last = groups[groups.length - 1]
      if (last?.length && last[0].phase === st.phase) last.push(st)
      else groups.push([st])
    }
    return groups
  }
  return list.map((st) => [st])
})

function netLayerOf(v: number | string | null | undefined) {
  return NET_LAYERS[v as string] || { label: v == null ? '—' : `net_layer ${v}`, color: BRAND.gray, soft: BRAND.bg }
}
function phaseOf(phase: string | null | undefined) {
  return PHASES[phase as string] || phase || '—'
}
function algoOf(algo: string | null | undefined) {
  return algo ? ALGOS[algo] || algo : '—'
}
</script>

<template>
  <div class="pipeline">
    <div class="pipeline-row">
      <template v-for="(group, gi) in steps" :key="gi">
        <div class="step-group">
          <article
            v-for="(st, i) in group"
            :key="i"
            class="stage-card"
            :style="{ '--lv-color': netLayerOf(st.net_layer).color, '--lv-soft': netLayerOf(st.net_layer).soft }"
          >
            <div class="stage-phase">{{ phaseOf(st.phase) }}</div>
            <div class="stage-level">{{ netLayerOf(st.net_layer).label }}</div>
            <div class="stage-algo">{{ algoOf(st.algo) }}</div>
            <div class="stage-template" :class="{ empty: !st.template }">{{ st.template || '—' }}</div>
          </article>
        </div>
        <div v-if="gi < steps.length - 1" class="step-arrow" aria-hidden="true">→</div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.pipeline {
  margin-top: 18px;
}
.pipeline-row {
  display: flex;
  align-items: center;
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 6px;
}
.step-group {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stage-card {
  min-width: 190px;
  background: var(--white);
  border: 1px solid var(--line);
  border-top: 3px solid var(--lv-color);
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stage-phase {
  font-size: 13px;
  font-weight: 800;
  color: var(--black);
}
.stage-level {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 700;
  color: var(--lv-color);
  background: var(--lv-soft);
  border-radius: 999px;
  padding: 2px 10px;
}
.stage-algo {
  font-size: 14px;
  font-weight: 700;
  color: var(--blue);
}
.stage-template {
  font-size: 13px;
  font-weight: 800;
  font-family: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace;
  color: var(--black);
  background: var(--bg);
  border: 1px solid var(--line);
  border-left: 3px solid var(--lv-color);
  border-radius: 6px;
  padding: 5px 8px;
  word-break: break-all;
}
.stage-template.empty {
  color: #aaa;
  font-style: italic;
  font-weight: 400;
}
.step-arrow {
  flex: 0 0 auto;
  font-size: 20px;
  color: var(--gray);
}
</style>