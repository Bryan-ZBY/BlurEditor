<template>
  <Teleport to="body">
    <dialog v-if="selected" ref="dialog" class="width-dialog" aria-label="表格宽度" @close="selected=null"
      @click.self="dialog.close()" @keydown.esc.stop>
      <form @submit.prevent="submit">
        <header>表格宽度<button type="button" aria-label="关闭宽度设置" @click="dialog.close()"><X :size="17"/></button></header>
        <div class="fields">
          <select v-model="index" aria-label="调整对象" @change="fillWidth">
            <option :value="-1">表格总宽</option>
            <option v-for="(name,i) in names" :key="i" :value="i">第 {{ i+1 }} 列{{ name ? ' · '+name : '' }}</option>
          </select>
          <input ref="field" v-model.number="value" type="number" required :min="minimum" step="1" max="1000000"
            aria-label="宽度（像素）" />
          <span>px</span>
        </div>
        <p v-if="value < minimum" role="status">最小宽度为 {{ minimum }} px，每列至少保留 {{ minColumn }} px。</p>
        <p v-else>{{ index < 0 ? '各列按比例缩放。也可以左右拖动「表宽」。' : '只调整这一列，其他列保持原宽。也可以拖动表头分隔线。' }}</p>
        <footer>
          <button type="button" @click="reset"><RotateCcw :size="14"/>恢复自动宽度</button>
          <button class="apply" type="submit">应用</button>
        </footer>
      </form>
    </dialog>
  </Teleport>
  <output v-if="tip" class="width-tip" :style="{left:tip.x+'px',top:tip.y+'px'}">{{ tip.label }}</output>
</template>

<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { RotateCcw, X } from '@lucide/vue'
import { applyWidths, measureWidths, minColumn, resizeWidths, savedWidths, totalWidth } from '../services/tableWidths.js'

const props = defineProps({root:Object})
const emit = defineEmits(['change'])
const dialog = ref(null), field = ref(null), tip = ref(null)
const selected = shallowRef(null), index = ref(-1), value = ref(0)
const names = computed(() => selected.value
  ? Array.from(selected.value.table.tHead.rows[0].cells, cell => cell.textContent.trim().slice(0,48)) : [])
const minimum = computed(() => index.value < 0 ? names.value.length * minColumn + (selected.value?.border || 0) : minColumn)

function snapshot(handle) {
  const table = handle.closest('.preview-table,.table-reader')?.querySelector('table')
  if (!table?.tHead || !table.querySelector('colgroup')) return
  const column = handle.closest('th')?.cellIndex ?? -1
  const widths = measureWidths(table)
  const border = table.clientLeft * 2
  return { table, widths, border, column, total:totalWidth(widths, border) }
}
function fillWidth() {
  const info = selected.value
  value.value = Math.round(index.value < 0 ? info.total : info.widths[index.value])
  nextTick(() => { field.value.focus(); field.value.select() })
}
async function open(handle) {
  selected.value = snapshot(handle)
  if (!selected.value) return
  index.value = selected.value.column
  await nextTick()
  if (!dialog.value) return
  dialog.value.showModal()
  fillWidth()
}
function commit(table, widths) {
  applyWidths(table, widths)
  emit('change', widths, index.value)
}
function submit() {
  if (!Number.isFinite(value.value)) return
  const {table, widths, border} = selected.value
  commit(table, resizeWidths(widths, border, index.value, value.value))
  dialog.value.close()
}
function reset() {
  commit(selected.value.table, null)
  dialog.value.close()
}

// Capture on the handle so a drag still works outside the table and over links.
watch(() => props.root, (root, _, cleanup) => {
  if (!root) return
  const controller = new AbortController()
  const options = {signal:controller.signal, capture:true}
  let drag, moved
  const selector = '.table-divider,.table-width-button'
  function finish(cancel) {
    if (!drag) return
    const {handle, id, table, previous, column} = drag
    drag = null
    if (moved) {
      if (cancel) applyWidths(table, previous)
      else emit('change', savedWidths(table), column)
    }
    tip.value = null
    handle.classList.remove('sizing')
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
    window.removeEventListener('keydown', cancelDrag, true)
  }
  root.addEventListener('pointerdown', e => {
    const handle = e.target.closest(selector)
    if (!handle || !e.isPrimary || e.button !== 0 || drag) return
    const info = snapshot(handle)
    if (!info) return
    moved = false
    drag = {...info, previous:savedWidths(info.table), handle, id:e.pointerId, x:e.clientX}
    handle.setPointerCapture(e.pointerId)
    window.addEventListener('keydown', cancelDrag, true)
    e.preventDefault()
  }, options)
  root.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return
    const delta = e.clientX - drag.x
    if (!moved && Math.abs(delta)<3) return
    const {column, widths, border, table, total, handle} = drag
    moved = true
    handle.classList.add('sizing')
    const size = (column < 0 ? total : widths[column]) + delta
    const next = resizeWidths(widths, border, column, size)
    applyWidths(table, next)
    const px = Math.round(column < 0 ? totalWidth(next, border) : next[column])
    tip.value = { x:Math.max(85, Math.min(innerWidth-85,e.clientX)), y:Math.max(8,e.clientY-48),
      label:(column < 0 ? '总宽' : '第 '+(column+1)+' 列')+' · '+px+' px' }
  }, options)
  for (const type of ['pointerup','pointercancel','lostpointercapture'])
    root.addEventListener(type, e => {
      if (e.pointerId === drag?.id) finish(type !== 'pointerup')
    }, options)
  root.addEventListener('click', e => {
    const handle = e.target.closest(selector)
    if (!handle) return
    e.stopPropagation()
    if (e.detail && moved) return
    if (handle.matches('.table-width-button') || e.detail === 2) open(handle)
  }, options)
  function cancelDrag(e) {
    if (!drag || e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    finish(true)
  }
  cleanup(() => {
    controller.abort()
    finish(true)
    dialog.value?.close()
  })
}, {immediate:true})
</script>

<style scoped>
.width-dialog {margin:auto;padding:0;color:var(--text-primary);background:var(--menu-bg);border:1px solid var(--border-color);
  width:min(380px,94vw);border-radius:14px;box-shadow:var(--dialog-shadow);font:13px/1.55 var(--font-family-ui)}
.width-dialog::backdrop {background:rgb(15 21 31 / .32)}
form {padding:18px}
header,footer,button,.fields {display:flex;align-items:center;gap:7px}
header,footer {justify-content:space-between}
header {font-size:16px;font-weight:600;margin-bottom:16px}
button {padding:6px;color:var(--text-secondary);border-radius:6px}
button:hover {background:var(--hover-bg)}
input,select {border:1px solid var(--border-color);border-radius:6px;padding:7px 9px;min-width:0;
  background:var(--preview-bg);color:var(--text-primary);font:inherit}
select {flex:1}
input {width:90px;font-variant-numeric:tabular-nums}
p,.fields span {color:var(--text-secondary)}
p {font-size:12px;margin:10px 0 18px}
.apply {background:var(--reading-fill);color:var(--reading-ink);padding:7px 20px}
.width-tip {position:fixed;z-index:1300;pointer-events:none;transform:translateX(-50%);font:12px/1.5 var(--font-family-ui);
  white-space:nowrap;font-variant-numeric:tabular-nums;padding:5px 10px;border-radius:6px;
  background:var(--reading-fill);color:var(--reading-ink);box-shadow:var(--surface-shadow)}
</style>
