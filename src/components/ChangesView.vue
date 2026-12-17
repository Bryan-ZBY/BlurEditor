<template>
  <div class="changes">
    <div class="legend"><span>− {{ oldLabel }}</span><span>＋ {{newLabel || '当前内容'}}</span><span>{{ changes.length }} 处变化</span></div>
    <p v-if="!changes.length">文本内容一致</p>
    <article v-for="(change,i) in changes.slice(0,limit)" :key="i">
      <header>
        <button v-if="jump" @click="$emit('jump',change.line)">第 {{ change.line+1 }} 行 · {{ headingAt(change.line) || '回到原文' }}</button>
        <span v-else>原第 {{change.oldLine+1}} 行 → 当前第 {{change.line+1}} 行</span>
        <span v-if="change.partial">大段修改，合并显示差异范围</span>
      </header>
      <pre v-if="change.removed" class="removed"><b>−</b><code>{{ showText(change.removed,i) }}</code></pre>
      <pre v-if="change.added" class="added"><b>＋</b><code>{{ showText(change.added,i) }}</code></pre>
      <button v-if="Math.max(change.removed.length,change.added.length)>4000 && !expanded.has(i)" @click="expanded.add(i)" type="button">展开完整差异</button>
    </article>
    <button v-if="changes.length>limit" @click="limit+=50" type="button">显示更多变化</button>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { changedLines } from '../services/changes.js'
const props = defineProps({ oldText: String, text: String, oldLabel: String, newLabel: String, headings: Array, jump: Boolean })
defineEmits(['jump'])
const changes = computed(() => changedLines(props.oldText, props.text))
const limit = ref(50), expanded = ref(new Set())
watch(changes, () => { limit.value = 50; expanded.value.clear() })
function headingAt(line) {
  return props.headings?.findLast(h => h.line <= line)?.text
}
function showText(text, i) {
  if (!expanded.value.has(i) && text.length > 4000) return text.slice(0,4000)+'…'
  return text.endsWith('\n') ? text.slice(0,-1) + '↵' : text
}
</script>
<style scoped>
.changes { color:var(--text-primary);font-size:13px;line-height:1.65;overflow-wrap:anywhere }
header,.legend {display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--text-secondary)}
article {margin:12px 0 16px}
header {margin-bottom:5px}
pre {margin:0;display:flex;gap:8px;padding:6px 10px;white-space:pre-wrap;font:13px/1.65 Consolas,monospace}
b {min-width:16px;user-select:none}
code {font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0}
button {color:var(--brand);text-align:left}
button:hover {text-decoration:underline}
.removed {background:color-mix(in srgb,var(--danger-fill) 13%,transparent)}
.added {background:color-mix(in srgb,var(--success) 14%,transparent)}
.removed b,.legend span:first-child {color:var(--danger)}
.added b,.legend span:nth-child(2) {color:var(--success)}
</style>
