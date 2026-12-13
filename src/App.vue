<script setup lang="ts">
import { ref } from 'vue'
import Selector from './selector/Selector.vue'
import CollectiveDemo from './algo/CollectiveDemo.vue'

const tabs: { id: string; label: string; en: string }[] = [
  { id: 'selector', label: '算法选择策略', en: 'Algorithm Selector' },
  { id: 'algo', label: '集合通信算法', en: 'Collective Algorithms' },
]
const active = ref<string>('selector')
</script>

<template>
  <div class="shell">
    <nav class="tabs" aria-label="页面页签">
      <div class="tabs-inner">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          class="tab"
          :class="{ active: active === t.id }"
          @click="active = t.id"
        >
          <span class="tab-label">{{ t.label }}</span>
          <span class="tab-en">{{ t.en }}</span>
        </button>
      </div>
    </nav>

    <main class="tab-panel">
      <Selector v-show="active === 'selector'" />
      <CollectiveDemo v-show="active === 'algo'" />
    </main>
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
}
.tabs {
  position: sticky;
  top: 0;
  z-index: 20;
  background: #fff;
  border-bottom: 1px solid var(--line);
}
.tabs-inner {
  max-width: 1060px;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  gap: 4px;
}
.tab {
  appearance: none;
  border: none;
  background: none;
  cursor: pointer;
  font-family: inherit;
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  padding: 14px 18px 12px;
  border-bottom: 3px solid transparent;
  transition: color 0.15s ease, border-color 0.15s ease;
}
.tab-label {
  font-size: 15px;
  font-weight: 700;
  color: var(--gray);
}
.tab-en {
  font-size: 11px;
  color: #b8b8b8;
  letter-spacing: 0.02em;
}
.tab:hover .tab-label {
  color: var(--black);
}
.tab.active {
  border-bottom-color: var(--red);
}
.tab.active .tab-label {
  color: var(--red);
}
.tab.active .tab-en {
  color: var(--red);
}
</style>