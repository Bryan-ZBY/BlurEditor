<template>
  <dialog ref="panel" class="reading-view" aria-label="阅读视图" @close="$emit('close')" @click.self="panel.close()" @keydown="turnKey" @wheel="zoom">
    <div class="sheet">
      <header>
        <BookOpen :size="17"/><strong>{{ doc.name }}</strong>
        <button v-if="baseline != null" class="compare" :aria-pressed="changes" @click="changes=!changes">
          <GitCompareArrows :size="15"/>只看变化
        </button>
        <button aria-label="关闭阅读视图" @click="panel.close()"><X :size="17"/></button>
      </header>
      <div v-if="!changes" class="tools">
        <select v-model="kind" aria-label="内容透视">
          <option value="">全部章节</option>
          <option v-for="(label,k) in kinds" :key="k" :value="k">只看{{label}}</option>
        </select>
        <span aria-live="polite">{{ rows.length }} {{kind ? '项' : '节'}}</span>
        <div v-if="!kind" class="levels" role="group" aria-label="章节缩放" title="按住 Alt 滚动，切换标题、摘要、正文和原文">
          <button v-for="(label,i) in ['标题','摘要','正文','翻阅']" :key="i" :aria-pressed="level===i" @click="level=i">
            <BookOpen v-if="i===3" :size="14"/>{{label}}
          </button>
        </div>
      </div>
      <div ref="body" class="reading-body custom-scrollbar">
        <ChangesView v-if="changes && baseline != null" :old-text="baseline" :old-label="mark ? '上次标记' : '上次保存'"
          :text="doc.content" jump :headings="model.headings" :reviews="reviews" @revise="$emit('revise',$event)" @jump="jump"/>
        <template v-else-if="pair.length===2">
          <button @click="pair=[]">← 返回代码列表</button>
          <ChangesView :old-text="pair[0].blocks[0].token.text" :text="pair[1].blocks[0].token.text"
            :old-label="'第 '+(pair[0].line+1)+' 行'" :new-label="'第 '+(pair[1].line+1)+' 行'"/>
        </template>
        <div v-else-if="browsing" class="flip-view">
          <div class="spread">
            <button aria-label="上一节" title="上一节  ←" :disabled="!chapter" @click="turn(-1)"><ChevronLeft/></button>
            <button class="book-jump" aria-label="在原文中打开本节" title="左右滑动翻页，点击回到原文"
              @pointerdown="startSwipe" @pointerup="finishSwipe" @pointercancel="swipe=null"
              @click="(!swiped || !$event.detail) && jump(section.line)">
              <BookScene :page="chapter" :theme="theme"/>
            </button>
            <button aria-label="下一节" title="下一节  →" :disabled="chapter===rows.length-1" @click="turn(1)"><ChevronRight/></button>
          </div>
          <div class="position">
            <span>{{ String(chapter+1).padStart(2,'0') }}</span>
            <input v-if="rows.length>1" type="range" aria-label="选择章节" :aria-valuetext="section.title"
              min="1" :max="rows.length" :value="chapter+1" @input="chapter=$event.target.valueAsNumber-1">
            <span v-else>/</span>{{String(rows.length).padStart(2,'0')}}
          </div>
          <div :key="section.line" class="excerpt" aria-live="polite">
            <h2>{{section.title}}</h2>
            <p>{{section.summary || '本节只有标题'}}</p>
          </div>
          <div class="flip-actions">
            <button class="open-section" @click="jump(section.line)">回到原文<ArrowUpRight :size="16"/></button>
            <button @click="pin(section)"><Pin :size="15"/>固定到摘录</button>
          </div>
        </div>
        <template v-else>
          <p v-if="!rows.length" class="empty">当前文档没有{{kinds[kind] || '正文'}}</p>
          <button v-if="start" class="more" @click="prepend">显示前面的章节 · 还剩 {{start}} 项</button>
          <article v-for="row in rows.slice(start,limit)" :key="row.line" :data-line="row.line"
            :aria-current="row===section ? 'location' : undefined">
            <div class="row">
              <button class="topic" :aria-expanded="open(row)" @click="toggle(row)">
                <ChevronRight :size="15" />
                <span :class="{major: row.level===1}">{{row.title}}</span>
              </button>
              <button v-if="kind==='code'" :aria-pressed="pair[0]===row"
                @click="compareCode(row)">{{pair[0]===row ? '取消对比' : pair.length ? '与其对比' : '对比'}}</button>
              <button :aria-label="'固定到摘录 · '+row.title" title="固定到摘录" @click="pin(row)"><Pin :size="15"/></button>
              <button class="goto" title="回到原文" @click="jump(row.line)">第 {{row.line+1}} 行<ArrowUpRight :size="14"/></button>
            </div>
            <TableReader v-if="open(row) && kind==='table'" :block="row.blocks[0]" :entry="doc.entry" :theme="theme" />
            <ReadBlock v-else-if="open(row)" :omit-heading="!kind" :blocks="row.blocks" :entry="doc.entry" :theme="theme" />
            <p v-else-if="(level===1 || kind) && row.summary">{{row.summary}}</p>
          </article>
          <button class="more" v-if="limit < rows.length" @click="limit+=40">继续显示 · 剩余 {{ rows.length-limit }} 项</button>
        </template>
      </div>
      <footer v-if="doc.entry">
        <span role="status">{{message || (mark ? '已读标记 · '+new Date(mark.date).toLocaleString() : '标记后会在本机保留一份正文用于对比')}}</span>
        <button v-if="mark" :disabled="busy" @click="saveMark(true)">清除标记</button>
        <button :disabled="busy" @click="saveMark(false)">标记为已读</button>
      </footer>
    </div>
  </dialog>
</template>
<script setup>
import { ref, shallowRef, computed, watch, onMounted, nextTick } from 'vue'
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, GitCompareArrows, Pin, X } from '@lucide/vue'
import BookScene from './BookScene.vue'
import { kinds, readingRows, excerpt } from '../services/reading.js'
import { session } from '../services/session.js'
import { sameEntry } from '../services/disk.js'
import ReadBlock from './ReadBlock.vue'
import TableReader from './TableReader.vue'
import ChangesView from './ChangesView.vue'

const props = defineProps({ doc:Object, model:Object, theme:String, initial:String, line:Number, reviews:Array })
const emit = defineEmits(['close','jump','pin','revise'])
const flip=props.initial==='flip'
const panel=ref(null), body=ref(null), changes=ref(false), kind=ref(flip || props.initial==='zoom' ? '' : props.initial || '')
const level=ref(flip ? 3 : 1), start=ref(0), limit=ref(40), toggled=ref(new Set())
const rows=computed(()=>readingRows(props.model,kind.value))
const chapter=ref(0)
const section=computed(()=>rows.value[chapter.value])
const browsing=computed(()=>!changes.value && !kind.value && level.value===3 && !!section.value)
function turn(delta) {
  if (rows.value[chapter.value + delta]) chapter.value+=delta
}
let swipe=null, swiped=false
function startSwipe(e) {
  if (!e.isPrimary || e.button!==0) return
  swiped=false
  swipe={ id:e.pointerId, x:e.clientX }
  e.currentTarget.setPointerCapture(e.pointerId)
}
function finishSwipe(e) {
  if (e.pointerId!==swipe?.id) return
  const dx=e.clientX-swipe.x
  swipe=null
  swiped=Math.abs(dx)>12
  if (Math.abs(dx)>36) turn(-Math.sign(dx))
}
function turnKey(e) {
  if (!browsing.value || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target.matches('select,input')) return
  if (e.key!=='ArrowRight' && e.key!=='ArrowLeft') return
  e.preventDefault()
  turn(e.key==='ArrowRight' ? 1 : -1)
}
const pair=shallowRef([])
function compareCode(row) {
  pair.value = pair.value[0]===row ? [] : [...pair.value,row]
}
const mark=shallowRef(null), message=ref(''), busy=ref(false)
const baseline=computed(()=>mark.value?.text ?? (props.doc.guide ? null : props.doc.saved))
const open=row=>Boolean(kind.value || level.value===2) !== toggled.value.has(row.line)
function toggle(row) {
  if (toggled.value.has(row.line)) toggled.value.delete(row.line)
  else toggled.value.add(row.line)
}
function jump(line) {
  panel.value.close()
  emit('jump',line)
}
function pin(row) {
  emit('pin',excerpt(row.blocks),row.line,kind.value ? 'block' : 'section')
  panel.value.close()
}
// The line, not the list index, survives switches between a filtered list,
// chapter summaries and the book. Keep a bounded window around distant targets.
let anchor = props.line ?? 0, previousTop = 0, pointerLine = null
let lastZoom = props.initial === 'zoom' ? performance.now() : -Infinity
function zoom(event) {
  if (!event.altKey || event.ctrlKey || event.shiftKey || event.metaKey || !event.deltaY ||
      kind.value || changes.value || browsing.value) return
  event.preventDefault()
  const now=performance.now()
  if (now-lastZoom<180) return
  lastZoom=now
  const target=event.target.closest('article[data-line]')
  const next=level.value-Math.sign(event.deltaY)
  if (next<0) return
  pointerLine=target ? Number(target.dataset.line) : null
  if (next>2) jump(pointerLine ?? visibleLine())
  else level.value=next
}
function visibleLine() {
  const el=body.value
  if (!el || Math.abs(el.scrollTop-previousTop)<2) return anchor
  const y=el.getBoundingClientRect().top+el.clientHeight*.22
  const row=Array.from(el.querySelectorAll('article[data-line]')).find(node=>node.getBoundingClientRect().bottom>y)
  return row ? Number(row.dataset.line) : anchor
}
function locateSection() {
  const row=body.value?.querySelector('article[aria-current]')
  if (!row) return
  const el=body.value
  el.scrollTop+=row.getBoundingClientRect().top-el.getBoundingClientRect().top-el.clientHeight*.18
  previousTop=el.scrollTop
}
async function prepend() {
  const el=body.value, height=el.scrollHeight, top=el.scrollTop
  start.value=Math.max(0,start.value-40)
  await nextTick()
  el.scrollTop=top+el.scrollHeight-height
}
watch([rows,level,changes,()=>pair.value.length===2],([list,,diff,comparing],old)=>{
  const [before,oldLevel,wasDiff,wasComparing]=old
  if (before && !wasDiff && !wasComparing) {
    if (oldLevel===3 && body.value?.querySelector('.flip-view')) anchor=before[chapter.value]?.line ?? anchor
    else anchor=pointerLine ?? visibleLine()
  }
  pointerLine=null
  if (list!==before || diff) pair.value=[]
  toggled.value.clear()
  if (body.value) body.value.scrollTop=0
  if (diff || comparing) return
  chapter.value=Math.max(0,list.findLastIndex(row=>row.line<=anchor))
  start.value=chapter.value<40 ? 0 : Math.min(chapter.value-5,list.length-40)
  limit.value=start.value+40
  nextTick(locateSection)
},{immediate:true})
const key = entry => 'reading-mark:'+entry.path
watch(()=>props.doc.entry, async (entry,_,cleanup)=>{
  mark.value=null
  if (!entry) return
  let active=true
  cleanup(()=>{active=false})
  busy.value=true
  try {
    const saved=await session(key(entry))
    if (saved && await sameEntry(entry,saved.entry) && active) mark.value=saved
  } catch { if(active) message.value='本机已读标记不可用' }
  finally { if(active) busy.value=false }
},{immediate:true})
async function saveMark(clear) {
  const entry=props.doc.entry
  const value=clear ? null : {entry, text:props.doc.content, date:Date.now()}
  busy.value=true
  try {
    await session(key(entry),value)
    if (entry!==props.doc.entry) return
    mark.value=value
    message.value=''
    changes.value=false
  } catch { message.value='保存标记失败，请检查本机存储空间' }
  finally { busy.value=false }
}
onMounted(()=>panel.value.showModal())
</script>
<style scoped>
.reading-view{margin:auto;border:1px solid var(--border-color-strong);border-radius:14px;padding:0;width:min(780px,94vw);background:var(--preview-bg);color:var(--text-primary);box-shadow:var(--dialog-shadow)}
.reading-view::backdrop{background:var(--backdrop)}
.sheet{display:flex;flex-direction:column;height:min(78vh,820px);font:14px/1.6 var(--font-family-ui)}
header,footer,.tools,.row,.levels,button{display:flex;align-items:center;gap:7px}
header,footer,.tools{padding:10px 18px;flex-wrap:wrap;flex:none}
header,footer{background:var(--top-bar-bg)}
header,.tools{border-bottom:1px solid var(--border-color)}
header strong,footer span{flex:1;min-width:4em;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
button,select{border-radius:6px;padding:6px 9px;white-space:nowrap;font-size:13px}
button:hover{background:var(--hover-bg);color:var(--text-primary)}
button[aria-pressed=true]{background:var(--brand-soft);color:var(--brand);font-weight:600}
select{background:var(--menu-bg);color:var(--text-primary);border:1px solid var(--border-color)}
.tools,.goto,footer,.row>button:not(.topic){color:var(--text-secondary);font-size:12px}
.levels{margin-left:auto;gap:2px;background:var(--side-bg);padding:3px;border-radius:9px}
.levels button[aria-pressed=true]{color:var(--reading-accent);background:var(--reading-tint)}
.flip-view,.spread,.position,.flip-actions{display:flex;align-items:center;justify-content:center}
.flip-view{flex-direction:column;text-align:center;min-height:100%;padding:14px 0 20px;gap:14px}
.spread{width: min(100%,500px);justify-content:space-between}
.spread button{border:1px solid var(--border-color);border-radius:50%;padding:9px;color:var(--text-secondary)}
.spread button:disabled{opacity:.3;cursor:default}
.spread .book-jump{display:block;width:min(70%,330px);background:none;border:none;border-radius:12px;padding:0;touch-action:pan-y}
.position{gap:14px;font-size:12px;color:var(--text-secondary);font-variant-numeric:tabular-nums}
.position span:first-child{color:var(--reading-accent);font-weight:bold}
.position input{accent-color:var(--reading-accent);width:min(42vw,200px);cursor:pointer}
.excerpt{width:min(100%,540px);animation:reveal-section .2s ease-out}
.excerpt h2{font-size:23px;line-height:1.4;overflow-wrap:anywhere}
.flip-view .excerpt p{margin:10px 0 0;min-height:3.7em;text-wrap:balance}
.flip-actions{gap:8px}
.flip-actions button{padding:9px 15px;border-radius:9px}
.flip-actions .open-section{background:var(--reading-fill);color:var(--reading-ink);font-weight:600}
@keyframes reveal-section{from{opacity:.5;transform:translateY(4px)}}
@media(max-height:740px){.spread .book-jump{width:min(50%,220px)}.flip-view{gap:8px;padding:8px 0}}
.reading-body{flex:1;min-height:0;overflow:auto;overflow-anchor:none;padding:6px clamp(10px,4vw,35px);user-select:text}
article[aria-current] .topic{color:var(--reading-accent)}
article{padding:12px 0}
article+article{border-top:1px solid var(--border-color)}
.topic{flex:1;min-width:0;white-space:normal;overflow-wrap:anywhere;text-align:left;font-size:15px;font-weight:600}
.major{font-size:17px}
.topic svg{flex:none}
.topic[aria-expanded=true] svg{transform:rotate(90deg)}
p,.read-block{margin:6px 14px 6px 30px;line-height:1.85;overflow-wrap:anywhere}
p{color:var(--text-secondary)}
.empty,.more{margin:24px auto;text-align:center}
footer{border-top:1px solid var(--border-color)}
footer button:last-child,.more{color:var(--brand);background:var(--brand-soft)}
@media(max-width:560px){.tools,header,footer{padding:8px;gap:4px}.tools>span{display:none}.topic,.row>button:not(.topic),button,select{padding:6px}.row{gap:0;flex-wrap:wrap}.topic{min-width:6em}footer span{flex-basis:100%}.read-block{margin:6px 0}}
</style>
