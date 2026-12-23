<template>
  <aside ref="panel" class="shelf" aria-label="我的摘录">
    <PanelSizer label="调节摘录宽度" storage="mdv-shelf-width" :min="240" :max="580"/>
    <header><strong>我的摘录 · {{ shelf.items.length }}</strong>
      <button data-tip="收起摘录" aria-label="收起摘录" @click="shelf.visible=false"><PanelRightClose :size="16"/></button>
    </header>
    <div class="notes custom-scrollbar">
      <article v-for="(item,i) in shelf.items" :key="item.key">
        <div class="source">
          <button class="origin" :data-tip="(item.entry?.path || item.name)+' · 回到原文'" @click="origin(item)">
            {{ item.name }} · 第 {{ (byKey.get(item.key)?.current?.line ?? item.line)+1 }} 行
          </button>
          <button :disabled="!i" aria-label="上移摘录" data-tip="上移" @click="move(i,-1)"><ArrowUp :size="14"/></button>
          <button :disabled="i===shelf.items.length-1" aria-label="下移摘录" data-tip="下移" @click="move(i,1)"><ArrowDown :size="14"/></button>
          <button aria-label="移除摘录" data-tip="移除摘录" @click="remove(i)"><X :size="15"/></button>
        </div>
        <ReadBlock :entry="item.entry" :text="item.text" :theme="options.chartTheme"/>
        <ExcerptReview v-if="pending(item)" :review="byKey.get(item.key)" @revise="$emit('revise',$event)" />
      </article>
    </div>
    <footer>
      <label data-tip="关闭会清除本机保存的摘录，保留本次会话中的内容">
        <input type="checkbox" v-model="shelf.keep" :disabled="!shelf.ready"> 在本机保留摘录
      </label>
      <span role="status">{{ shelf.saving ? '正在保存…' : shelf.failed ? '本机存储失败，请导出备份' :
        shelf.keep ? '已保存在本机，关闭后清除本机副本' : '仅本次会话有效，退出前请导出。' }}</span>
      <div>
        <button @click="save(false)">导出 Markdown</button>
        <button :disabled="busy" @click="save(true)">{{busy ? '导出中…' : '导出离线 HTML'}}</button>
      </div>
    </footer>
  </aside>
</template>
<script setup>
import { ref, computed } from 'vue'
import PanelSizer from './PanelSizer.vue'
import ExcerptReview from './ExcerptReview.vue'
import { ArrowUp, ArrowDown, PanelRightClose, X } from '@lucide/vue'
import ReadBlock from './ReadBlock.vue'
import { collectNotes } from '../services/reading.js'
import { exportAsHTML, exportAsMarkdown } from '../utils/exportUtils.js'

const props = defineProps({ shelf:Object, options:Object, reviews:Array })
const emit=defineEmits(['origin','revise'])
const panel=ref(null)
function origin(item) {
  if (getComputedStyle(panel.value).position==='absolute') props.shelf.visible=false
  emit('origin',item)
}
const byKey=computed(()=>new Map(props.reviews.map(review=>[review.item.key,review])))
function pending(item) {
  const review=byKey.value.get(item.key)
  return review && (!review.current || review.changed || item.previous)
}
const busy=ref(false)
function move(i,by) {
  const items=props.shelf.items.slice()
  items.splice(i+by,0,items.splice(i,1)[0])
  props.shelf.items=items
}
function remove(i) {
  props.shelf.items=props.shelf.items.filter((_,index)=>index!==i)
  if (!props.shelf.items.length) props.shelf.visible=false
}
async function save(html) {
  busy.value=true
  try {
    const { text, ranges }=collectNotes(props.shelf.items)
    if (!html) return exportAsMarkdown(text,'我的摘录.md')
    await exportAsHTML(text,'我的摘录.md',{ ...props.options, entry:null, ranges, title:'我的摘录' })
  } catch (e) { props.options.onNotify(e.message,'error') }
  finally { busy.value=false }
}
</script>
<style scoped>
.shelf{position:relative;height:100%;display:flex;flex-direction:column;flex:0 0 min(53%,var(--panel-size,clamp(296px,33%,580px)));min-width:0;border-left:1px solid var(--border-color);background:var(--preview-bg);color:var(--text-primary);font-size:13px}
header,.source,footer div{display:flex;align-items:center;gap:3px}
header,footer{padding:9px 14px;background:var(--top-bar-bg)}
header{border-bottom:1px solid var(--border-color);justify-content:space-between}
.notes{flex:1;min-height:0;overflow:auto;padding:0 14px}
article{padding:10px 0 16px;overflow-wrap:anywhere}
article+article{border-top:1px solid var(--border-color)}
.source{margin-bottom:10px;font-size:12px}
.origin{display:block;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;color:var(--reading-accent);flex:1;text-align:left}
.shelf{animation:reveal-shelf .16s ease-out}
@keyframes reveal-shelf{from{opacity:.55;transform:translateX(10px)}}
button{border-radius:6px;padding:6px;display:flex}
button:not(:disabled):hover{background:var(--hover-bg)}
button:disabled{opacity:.35}
footer{border-top:1px solid var(--border-color);font-size:12px;color:var(--text-secondary)}
footer label{display:flex;align-items:center;gap:6px;color:var(--text-primary);margin-bottom:5px}
footer input{accent-color:var(--reading-accent)}
footer div{margin-top:6px;justify-content:space-between;flex-wrap:wrap}
footer button{color:var(--brand);background:var(--brand-soft)}
@container (max-width:710px){.shelf{position:absolute;right:0;top:0;z-index:8;width:min(100%,var(--panel-size,350px));box-shadow:var(--dialog-shadow)}}
</style>
