<template>
  <div class="changes">
    <div class="legend">
      <span>− {{ oldLabel }}</span><span>＋ {{newLabel || '当前内容'}}</span><span>{{ changes.length }} 处变化</span>
      <div class="steps" v-if="jump && changes.length>1">
        <button aria-label="上一处变化" :disabled="!active" @click="step(-1)"><ChevronLeft :size="16"/></button>
        <span aria-live="polite">{{active+1}} / {{changes.length}}</span>
        <button aria-label="下一处变化" :disabled="active===changes.length-1" @click="step(1)"><ChevronRight :size="16"/></button>
      </div>
    </div>
    <p v-if="!changes.length">文本内容一致</p>
    <article v-for="(change,i) in visible" :key="i" :ref="el=>articles[i]=el" :class="{active:jump && i===active}">
      <header>
        <button v-if="jump" @click="$emit('jump',change.line)">第 {{ change.line+1 }} 行 · {{ headingAt(change.line) || '回到原文' }}</button>
        <span v-else>原第 {{change.oldLine+1}} 行 → 当前第 {{change.line+1}} 行</span>
        <span v-if="change.partial">大段修改，合并显示差异范围</span>
        <button v-if="jump && !change.partial" class="context-toggle" :aria-expanded="context.has(i)"
          @click="context.has(i) ? context.delete(i) : context.add(i)">{{context.has(i) ? '收起上下文' : '展开上下文'}}</button>
      </header>
      <pre v-if="context.has(i) && change.line" class="context">{{nearby(change,-1)}}</pre>
      <template v-for="side in ['removed','added']" :key="side">
        <pre v-if="change[side]" :class="side"><b>{{side==='added' ? '＋' : '−'}}</b><code><span v-for="(part,n) in change.spans[side]" :key="n" :class="{delta:part.added || part.removed}">{{showText(part.value,i,n===change.spans[side].length-1)}}</span></code></pre>
      </template>
      <pre v-if="context.has(i) && nearby(change,1)" class="context">{{nearby(change,1)}}</pre>
      <button v-if="Math.max(change.removed.length,change.added.length)>4000 && !expanded.has(i)" @click="expanded.add(i)" type="button">展开完整差异</button>
      <ExcerptReview v-for="review in change.notes" :key="review.item.key" :review="review" context @revise="$emit('revise',$event)"/>
    </article>
    <button v-if="changes.length>limit" @click="limit+=50" type="button">显示更多变化</button>
  </div>
</template>
<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import ExcerptReview from './ExcerptReview.vue'
import { changedLines, changeSpans } from '../services/changes.js'
const props = defineProps({ oldText: String, text: String, oldLabel: String, newLabel: String, headings: Array, jump: Boolean, reviews:Array })
defineEmits(['jump','revise'])
const changes = computed(() => changedLines(props.oldText, props.text))
const limit = ref(50), expanded = ref(new Set()), context=ref(new Set()), active=ref(0)
const articles=[]
const lines=computed(()=>props.text.split('\n'))
const hunks=computed(()=>changes.value.slice(0,limit.value).map(change=>({
  ...change, spans:changeSpans(change),
  end:change.line+(change.added ? change.added.replace(/\n$/,'').split('\n').length : 0)
})))
const visible=computed(()=>{
  const rows=hunks.value.map(change=>({...change,notes:[]}))
  for (const review of props.reviews || []) {
    if (!review.current || (!review.changed && !review.item.previous)) continue
    const {line,text}=review.current
    const end=line+text.split('\n').length
    rows.find(row=>row.line<end && Math.max(row.line+1,row.end)>line)?.notes.push(review)
  }
  return rows
})
watch(changes, () => { limit.value=50; active.value=0; expanded.value.clear(); context.value.clear() })
async function step(direction) {
  active.value+=direction
  if (active.value>=limit.value) limit.value+=50
  await nextTick()
  articles[active.value]?.scrollIntoView({block:'start'})
}
function nearby(change,direction) {
  const start=direction<0 ? Math.max(0,change.line-2) : change.end
  const end=direction<0 ? change.line : change.end+2
  return lines.value.slice(start,end).map(s=>s.length>300 ? s.slice(0,300)+'…' : s).join('\n').trim()
}
function headingAt(line) {
  return props.headings?.findLast(h => h.line <= line)?.text
}
function showText(text, i, last) {
  if (!expanded.value.has(i) && text.length > 4000) return text.slice(0,4000)+'…'
  return last && text.endsWith('\n') ? text.slice(0,-1) + '↵' : text
}
</script>
<style scoped>
.changes { color:var(--text-primary);font-size:13px;line-height:1.65;overflow-wrap:anywhere }
header,.legend {display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--text-secondary)}
.legend{position:sticky;top:0;z-index:1;background:var(--preview-bg);padding:9px 0;border-bottom:1px solid var(--border-color)}
.steps{display:flex;align-items:center;gap:6px;margin-left:auto;font-variant-numeric:tabular-nums}
.steps button{display:flex;padding:6px;border:1px solid var(--border-color);border-radius:6px}
.steps button:disabled{opacity:.35}
.context-toggle{margin-left:auto}
.context{color:var(--text-secondary);background:var(--top-bar-bg);padding-left:33px}
.removed .delta{background:color-mix(in srgb,var(--danger-fill) 24%,transparent)}
.added .delta{background:color-mix(in srgb,var(--success) 26%,transparent)}
.delta{font-weight:600;border-radius:3px}
article{scroll-margin-top:65px}
article.active header button:first-child{font-weight:600;color:var(--reading-accent)}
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
