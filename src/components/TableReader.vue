<template>
  <section class="table-reader">
    <div class="bar">
      <input type="search" v-model="query" placeholder="筛选表格…" aria-label="筛选表格" />
      <select v-model="column" aria-label="排序列">
        <option :value="-1">原始顺序</option>
        <option v-for="(cell,i) in block.token.header" :key="i" :value="i">{{cell.text || '第 '+(i+1)+' 列'}}</option>
      </select>
      <button v-if="column>=0" type="button" @click="desc=!desc">{{desc?'降序 ↓':'升序 ↑'}}</button>
      <span role="status">{{visible.length}} / {{block.token.rows.length}} 行</span>
      <button type="button" @click="copy">{{label}}</button>
    </div>
    <ReadBlock ref="table" :blocks="blocks" :entry="entry" :theme="theme" />
  </section>
</template>
<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import ReadBlock from './ReadBlock.vue'

const props=defineProps({ block:Object, entry:Object, theme:String })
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
const label=ref('复制表格')
let timer
async function copy() {
  const rows=Array.from(table.value.$el.querySelector('table').rows)
  const text=rows.map(row=>Array.from(row.cells,cell=>{
    const value=cell.textContent.replace(/[\t\n\r]+/g,' ').trim()
    // Paste into spreadsheets as text, including cells starting with a formula.
    return /^[=+@-]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value) ? "'"+value : value
  }).join('\t')).join('\n')
  try {
    await navigator.clipboard.writeText(text)
    label.value='已复制'
  } catch { label.value='复制失败' }
  clearTimeout(timer)
  timer=setTimeout(()=>{label.value='复制表格'},1600)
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
</style>
