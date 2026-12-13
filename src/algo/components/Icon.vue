<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  name: string
  size?: number
}>(), {
  size: 16,
})

// 极简线性图标（stroke 风格）；播放/暂停/快进快退为 fill 风格
const ICONS: Record<string, string> = {
  'chevron-left': '<path d="M15 5l-7 7 7 7"/>',
  'chevron-right': '<path d="M9 5l7 7-7 7"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none"/>',
  pause:
    '<rect x="6" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14.4" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/>',
  'skip-back':
    '<path d="M19 5v14l-10-7z" fill="currentColor" stroke="none"/><rect x="4" y="5" width="2.6" height="14" rx="1" fill="currentColor" stroke="none"/>',
  'skip-forward':
    '<path d="M5 5v14l10-7z" fill="currentColor" stroke="none"/><rect x="17.4" y="5" width="2.6" height="14" rx="1" fill="currentColor" stroke="none"/>',
  op: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  algo: '<circle cx="5" cy="5" r="1.6"/><circle cx="19" cy="5" r="1.6"/><circle cx="12" cy="19" r="1.6"/><path d="M6.5 6.3l4.7 10.9M17.5 6.3l-4.7 10.9M6.5 6.5h11"/>',
  reduce: '<path d="M18 6H8l5 6-5 6h10"/>',
  rank: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4"/>',
  data: '<ellipse cx="12" cy="5" rx="7.5" ry="2.8"/><path d="M4.5 5v14c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V5"/><path d="M4.5 12c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8"/>',
  mesh: '<circle cx="6" cy="18" r="1.7"/><circle cx="18" cy="18" r="1.7"/><circle cx="12" cy="6" r="1.7"/><path d="M7.6 16.7L10.9 7.5M16.4 16.7L13.1 7.5M7.7 18h8.6"/>',
  ring: '<circle cx="12" cy="12" r="8"/><path d="M12 4l2.2 2-2.2 2"/>',
  nhr: '<circle cx="12" cy="4" r="1.7"/><circle cx="5" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/><circle cx="3.5" cy="20" r="1.7"/><circle cx="12" cy="20" r="1.7"/><circle cx="20.5" cy="20" r="1.7"/><path d="M12 4.2L5 11.7M12 4.2L19 11.7M5 12.3L3.7 19.7M5 12.3L11.8 19.7M19 12.3L12.2 19.7M19 12.3L20.3 19.7"/>',
  rhd: '<circle cx="12" cy="3" r="1.7"/><circle cx="5" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/><circle cx="12" cy="21" r="1.7"/><path d="M12 4.7L6.2 12l5.8 7.3L17.8 12z"/>',
  pairwise: '<circle cx="6" cy="12" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M8.2 12h7.6"/><path d="M11.2 9l-3 3 3 3"/><path d="M12.8 15l3-3-3-3"/>',
  hd: '<circle cx="12" cy="4" r="1.7"/><circle cx="12" cy="20" r="1.7"/><circle cx="4" cy="12" r="1.7"/><circle cx="20" cy="12" r="1.7"/><path d="M12 5.7v8.6M5.7 12h12.6"/>',
  nb: '<circle cx="12" cy="12" r="1.7"/><circle cx="4" cy="12" r="1.7"/><circle cx="20" cy="12" r="1.7"/><path d="M5.7 12h10.6"/>',
}

const html = computed<string>(() => ICONS[props.name] || '')
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="html"
  />
</template>