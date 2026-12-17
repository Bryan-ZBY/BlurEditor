<template>
  <dialog ref="panel" class="reading-view" aria-label="阅读视图" @close="$emit('close')" @click.self="panel.close()">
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
        <div v-if="!kind" class="levels" role="group" aria-label="章节缩放">
          <button v-for="(label,i) in ['标题','摘要','正文']" :key="i" :aria-pressed="level===i" @click="level=i">{{label}}</button>
        </div>
      </div>
      <div ref="body" class="reading-body custom-scrollbar">
        <ChangesView v-if="changes && baseline != null" :old-text="baseline" :old-label="mark ? '上次标记' : '上次保存'"
          :text="doc.content" jump :headings="model.headings" @jump="jump"/>
        <template v-else-if="pair.length===2">
          <button @click="pair=[]">← 返回代码列表</button>
          <ChangesView :old-text="pair[0].blocks[0].token.text" :text="pair[1].blocks[0].token.text"
            :old-label="'第 '+(pair[0].line+1)+' 行'" :new-label="'第 '+(pair[1].line+1)+' 行'"/>
        </template>
        <template v-else>
          <p v-if="!rows.length" class="empty">当前文档没有{{kinds[kind] || '正文'}}</p>
          <article v-for="row in rows.slice(0,limit)" :key="row.line">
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
import { ref, shallowRef, computed, watch, onMounted } from 'vue'
import { ArrowUpRight, BookOpen, ChevronRight, GitCompareArrows, Pin, X } from '@lucide/vue'
import { kinds, readingRows, excerpt } from '../services/reading.js'
import { session } from '../services/session.js'
import { sameEntry } from '../services/disk.js'
import ReadBlock from './ReadBlock.vue'
import TableReader from './TableReader.vue'
import ChangesView from './ChangesView.vue'

const props = defineProps({ doc:Object, model:Object, theme:String, initial:String })
const emit = defineEmits(['close','jump','pin'])
const panel=ref(null), body=ref(null), changes=ref(false), kind=ref(props.initial || '')
const level=ref(1), limit=ref(40), toggled=ref(new Set())
const rows=computed(()=>readingRows(props.model,kind.value))
const pair=shallowRef([])
function compareCode(row) {
  pair.value = pair.value[0]===row ? [] : [...pair.value,row]
  if (pair.value.length===2) body.value.scrollTop=0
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
  emit('pin',excerpt(row.blocks),row.line)
  panel.value.close()
}
watch([kind,level,changes,()=>props.model],()=>{
  pair.value=[]
  toggled.value.clear()
  limit.value=40
  body.value.scrollTop=0
})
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
.levels{margin-left:auto;gap:2px}
.reading-body{flex:1;min-height:0;overflow:auto;padding:6px clamp(10px,4vw,35px);user-select:text}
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
