<template>
  <dialog ref="panel" class="peek" aria-label="快速透视" @cancel.prevent="close()"
    @keydown="key" @click.self="close()">
    <header>
      <ScanSearch :size="17"/><strong>快速透视</strong>
      <span class="name">{{doc.name}}</span>
      <button aria-label="关闭快速透视" data-tip="关闭  Esc" @click="close()"><X :size="17"/></button>
    </header>
    <nav aria-label="透视内容">
      <button v-for="(name,i) in types" :key="name" :aria-pressed="kind===name" @click="choose(name)">
        <kbd>{{i+1}}</kbd>{{kinds[name]}}<small>{{counts[name]}}</small>
      </button>
    </nav>
    <div ref="body" class="peek-body custom-scrollbar" tabindex="-1">
      <div v-if="!rows.length" class="empty">本文没有{{kinds[kind]}}</div>
      <button v-if="first" class="more" @click="select(first-1)">查看前面的{{kinds[kind]}}</button>
      <article v-for="(row,i) in rows.slice(first,first+pageSize)" :key="kind+row.line"
        :aria-current="index===first+i ? 'location' : undefined" @click="visit($event,row)">
        <button class="go" @click.stop="close(row.line)">
          <strong>{{row.title}}</strong><span>第 {{row.line+1}} 行</span><ArrowUpRight :size="15"/>
        </button>
        <ReadBlock :blocks="row.blocks" :entry="doc.entry" :theme="theme"/>
      </article>
      <button v-if="first+pageSize<rows.length" class="more" @click="select(first+pageSize)">查看后面的{{kinds[kind]}}</button>
    </div>
    <footer>
      <span class="hint">{{held ? '松开 '+held+' 返回 · 空格保持' : 'Esc 返回'}}　↑ ↓ 选择　Enter 定位</span>
      <div v-if="rows.length" class="steps">
        <button aria-label="上一项" :disabled="!index" @click="select(index-1)"><ChevronUp :size="16"/></button>
        <span aria-live="polite">{{index+1}} / {{rows.length}}</span>
        <button aria-label="下一项" :disabled="index===rows.length-1" @click="select(index+1)"><ChevronDown :size="16"/></button>
      </div>
    </footer>
  </dialog>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowUpRight, ChevronDown, ChevronUp, ScanSearch, X } from '@lucide/vue'
import { kinds, peekTypes as types, readingRows } from '../services/reading.js'
import ReadBlock from './ReadBlock.vue'

const props=defineProps({ doc:Object, model:Object, line:Number, theme:String, shortcut:String })
const emit=defineEmits(['close'])
const panel=ref(null), body=ref(null), held=ref(props.shortcut)
const pageSize=12, index=ref(0)
const first=computed(()=>Math.floor(index.value/pageSize)*pageSize)
const counts=computed(()=>{
  const result=Object.fromEntries(types.map(name=>[name,0]))
  for (const block of props.model.blocks) for (const name of block.kinds) result[name]++
  return result
})
const kind=ref(types[Number(held.value)-1] || types.find(name=>counts.value[name]) || types[0])
const rows=computed(()=>readingRows(props.model,kind.value))
function select(i) {
  index.value=Math.max(0,Math.min(rows.value.length-1,i))
  nextTick(()=>{
    const container=body.value
    const item=container?.querySelector('[aria-current]')
    if (!item) return
    const rect=item.getBoundingClientRect(), box=container.getBoundingClientRect()
    if (rect.top<box.top || rect.bottom>box.bottom)
      container.scrollTop+=rect.top-box.top-10
  })
}
watch(rows,list=>{
  if (body.value) body.value.scrollTop=0
  const next=list.findIndex(row=>row.line>=props.line)
  select(next<0 ? list.length-1 : next)
},{immediate:true})
function choose(name) {
  held.value=''
  kind.value=name
  body.value.focus({preventScroll:true})
}
function close(line) {
  if (!panel.value?.open) return
  panel.value.close()
  emit('close',line)
}
function visit(e,row) {
  const selection=window.getSelection()
  if (e.target.closest('button,a,input') || (!selection?.isCollapsed && body.value.contains(selection?.anchorNode))) return
  close(row.line)
}
function key(e) {
  if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
  if (e.key==='ArrowDown' || e.key==='ArrowUp') {
    body.value.focus({preventScroll:true})
    select(index.value+(e.key==='ArrowDown'?1:-1))
  }
  else if (/^[1-5]$/.test(e.key)) {
    if (!e.repeat) {
      if (held.value) held.value=e.key
      kind.value=types[Number(e.key)-1]
    }
  } else if (e.key===' ' && held.value) held.value=''
  else if (e.key==='Enter' && !e.target.closest('button') && rows.value.length) close(rows.value[index.value].line)
  else return
  e.preventDefault()
  e.stopPropagation()
}
function release(e) {
  if (held.value && (e.key===held.value || e.code==='Digit'+held.value || e.code==='Numpad'+held.value)) close()
}
function blur() { if (held.value) close() }
onMounted(()=>{
  panel.value.showModal()
  body.value.focus({preventScroll:true})
  window.addEventListener('keyup',release,true)
  window.addEventListener('blur',blur)
})
onBeforeUnmount(()=>{
  window.removeEventListener('keyup',release,true)
  window.removeEventListener('blur',blur)
})
</script>
<style scoped>
.peek{width:min(840px,94vw);height:min(80vh,820px);padding:0;margin:auto;overflow:hidden;background:var(--preview-bg);
  border:1px solid var(--border-color-strong);border-radius:15px;color:var(--text-primary);box-shadow:var(--dialog-shadow);font:14px/1.6 var(--font-family-ui)}
.peek[open]{display:flex;flex-direction:column}
.peek::backdrop{background:var(--backdrop)}
header,footer,nav,button,.steps{display:flex;align-items:center;gap:8px}
header,footer,nav{padding:9px 16px;border-bottom:1px solid var(--border-color);flex:none}
header,footer{background:var(--top-bar-bg)}
header svg,.more{color:var(--reading-accent)}
.name,.go strong{flex:1;min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.name,.go span,footer,small{color:var(--text-secondary);font-size:12px}
nav{flex-wrap:wrap;gap:4px}
button{border-radius:7px;padding:6px 9px;font-size:13px;gap:6px}
button:not(:disabled):hover{background:var(--hover-bg)}
button:disabled{opacity:.4}
nav button[aria-pressed=true],.more{background:var(--reading-tint);color:var(--reading-accent);font-weight:600}
kbd{background:var(--top-bar-bg);color:var(--text-secondary);border:1px solid var(--border-color-strong);border-radius:4px;min-width:19px;font:12px/1.45 var(--font-family-ui)}
.peek-body{flex:1;min-height:0;overflow:auto;padding:4px clamp(10px,3vw,30px) 20px;outline:none;overscroll-behavior:contain}
article{margin:12px 0;padding:6px 12px 10px;border-left:3px solid var(--border-color);cursor:pointer;overflow-wrap:anywhere}
article[aria-current]{border-color:var(--reading-accent)}
article[aria-current] .go{color:var(--reading-accent)}
article:hover{background:var(--top-bar-bg)}
.go{width:100%;padding:6px 0;text-align:left}
.read-block{max-height:38vh;user-select:text}
.more,.empty{margin:24px auto;text-align:center}
footer{border-top:1px solid var(--border-color);border-bottom:0;justify-content:space-between;flex-wrap:wrap;font-variant-numeric:tabular-nums}
@media(max-width:580px){header,nav,footer{padding:7px 9px}nav button{padding:6px;gap:3px}nav small{display:none}article{padding-left:8px}}
</style>
