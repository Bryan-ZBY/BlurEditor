<template>
  <section ref="section" class="table-reader" :class="{expanded}" @pointerover="highlightColumn" @pointerout="highlightColumn">
    <div class="bar">
      <input type="search" v-model="query" placeholder="筛选表格…" aria-label="筛选表格" />
      <select v-model="column" aria-label="排序列">
        <option :value="-1">原始顺序</option>
        <option v-for="(cell,i) in block.token.header" :key="i" :value="i">{{cell.text || '第 '+(i+1)+' 列'}}</option>
      </select>
      <button v-if="column>=0" type="button" @click="desc=!desc">{{desc?'降序 ↓':'升序 ↑'}}</button>
      <span role="status">{{visible.length}} / {{block.token.rows.length}} 行</span>
      <button v-if="expanded" type="button" :aria-pressed="fit" @click="toggleFit"
        :data-tip="fit ? '切换到原始表宽' : '将各列铺满可用宽度'">适应窗口</button>
      <button type="button" class="table-width-button" aria-label="调整表格宽度" aria-haspopup="dialog"
        data-tip="拖动调整总宽，点击设置或重置宽度">表宽</button>
      <button v-if="expanded" type="button" :aria-pressed="pinned" @click="pinned=!pinned">固定首列</button>
      <button type="button" @click="copy(false)">{{label || (expanded?'复制 TSV':'复制表格')}}</button>
      <button v-if="expanded" type="button" data-tip="复制未筛选、未排序的原始表格" @click="copy(true)">{{sourceLabel || '复制原始 Markdown'}}</button>
    </div>
    <div ref="frame" class="table-frame">
      <ReadBlock ref="table" :class="{pinned}" :blocks="blocks" :entry="entry" :theme="theme"
        @rendered="prepareGrid" @scroll="updateEdges" />
    </div>
    <TableSizing :root="section" @change="rememberWidths" />
  </section>
</template>
<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import ReadBlock from './ReadBlock.vue'
import TableSizing from './TableSizing.vue'
import { highlightColumn, tableEdges, toTSV } from '../services/previewTable.js'
import { addDividers, applyWidths, measureWidths, resizeWidths, savedWidths } from '../services/tableWidths.js'

const props=defineProps({ block:Object, entry:Object, theme:String, expanded:Boolean, original:Object })
const query=ref(''), column=ref(-1), desc=ref(false), table=ref(null)
const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'})
const visible=computed(()=>{
  const term=query.value.trim().toLowerCase()
  const rows=props.block.token.rows.filter(row=>!term || row.some(cell=>cell.text.toLowerCase().includes(term)))
  const i=column.value
  if (i>=0) rows.sort((a,b)=>(desc.value?-1:1)*collator.compare(a[i].text,b[i].text))
  return rows
})
// Only replace the row list of this preview. The shared document stays intact.
const blocks=computed(()=>[{...props.block, token:{...props.block.token,rows:visible.value}}])
const label=ref(''), sourceLabel=ref(''), pinned=ref(false)
let timer
const frame = ref(null), section = ref(null), fit = ref(props.expanded)
let widths = savedWidths(props.original)
function rememberWidths(next, column) {
  widths = next
  fit.value = props.expanded && !next
  if (!props.original) return
  // A column edit should not copy the temporary fit of its neighbours back to the article.
  const original = next && column >= 0
    ? resizeWidths(measureWidths(props.original), 0, column, next[column])
    : next
  applyWidths(props.original, original)
}
function layout(port, grid) {
  if (fit.value) {
    // Automatic tables wrap naturally. Only explicit column widths need scaling.
    applyWidths(grid, widths ? resizeWidths(widths, grid.clientLeft * 2, -1, port.clientWidth) : null)
  } else {
    applyWidths(grid, widths || (props.original && measureWidths(props.original)))
  }
}
function toggleFit() {
  fit.value = !fit.value
  const port = table.value.$el
  layout(port, port.querySelector('table'))
}
let sizes
function prepareGrid(port) {
  const grid = port.querySelector('table')
  sizes?.disconnect()
  if (!grid?.tHead) return
  addDividers(grid)
  let available = port.clientWidth
  if (available) layout(port, grid)
  sizes = new ResizeObserver(() => {
    if (port.clientWidth && available !== port.clientWidth) {
      available = port.clientWidth
      if (!section.value?.querySelector('.sizing')) layout(port, grid)
    }
    updateEdges()
  })
  sizes.observe(port)
  sizes.observe(grid)
}
onBeforeUnmount(()=>sizes?.disconnect())
function updateEdges() {
  if (frame.value && table.value) tableEdges(frame.value, table.value.$el)
}
async function copy(original) {
  const feedback=original ? sourceLabel : label
  sourceLabel.value=label.value=''
  try {
    await navigator.clipboard.writeText(original ? props.block.token.raw.trimEnd() : toTSV(table.value.$el.querySelector('table')))
    feedback.value='已复制'
  } catch { feedback.value='复制失败' }
  clearTimeout(timer)
  timer=setTimeout(()=>{sourceLabel.value=label.value=''},1600)
}
watch(column,()=>{desc.value=false})
onBeforeUnmount(()=>clearTimeout(timer))
</script>
<style scoped>
.table-reader{margin:10px 0}
.bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--text-secondary);font-size:12px;margin-bottom:8px}
input,select,button{padding:6px 10px;border:1px solid var(--border-color);background:var(--menu-bg);color:var(--text-primary);border-radius:6px}
input{flex:1;min-width:120px}
select{max-width:38%}
button:hover{background:var(--hover-bg)}
.read-block{max-height:47vh}
.read-block :deep(table){margin:0;overflow:visible}
.read-block :deep(th){position:sticky;top:0;background:var(--menu-bg);z-index:1}
.read-block :deep(:is(th,td)){min-width:6em}
.expanded{margin:0;min-height:0;display:flex;flex-direction:column}
.expanded .table-frame{min-height:0;display:flex;flex-direction:column}
.expanded .read-block{min-height:0;max-height:none;overscroll-behavior:contain;
  font-family:var(--table-font,inherit);font-size:max(16px,var(--table-size,16px))}
.expanded .read-block :deep(table){max-width:none}
.expanded .read-block :deep(:is(td,th)){vertical-align:top;overflow-wrap:anywhere}
.expanded .read-block :deep(th){font-size:.925em}
.expanded .read-block :deep(td code){white-space:pre-wrap}
.expanded .pinned :deep(:is(th,td):first-child){position:sticky;left:0;max-width:min(22em,36vw);background:var(--menu-bg);box-shadow:1px 0 var(--border-color)}
.expanded .pinned :deep(th:first-child){z-index:2}
button[aria-pressed=true]{background:var(--reading-tint);color:var(--reading-accent)}
</style>
