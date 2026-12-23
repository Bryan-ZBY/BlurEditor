<template>
  <dialog ref="panel" class="mark-library" aria-label="阅读标记" @click.self="panel.close()" @close="$emit('close')">
    <section @click="editing=null">
      <header>
        <Bookmark :size="18"/><strong>阅读标记</strong><span class="count">{{items.length}}</span>
        <button v-if="removed" class="undo" @click="api.undo"><Undo2 :size="14"/>撤销移除</button>
        <button class="close" aria-label="关闭阅读标记" @click="panel.close()"><X :size="18"/></button>
      </header>
      <div class="jump-row">
        <button :disabled="current==null || marked" @click="$emit('add')">
          <BookmarkPlus :size="16"/>{{marked ? '当前段落已标记' : '标记当前段落'}}
        </button>
        <span>按 M 标记，用 [ 和 ] 跳转</span>
      </div>
      <div class="rows custom-scrollbar">
        <p v-if="!items.length" class="empty">阅读时按住 Alt 单击段落，就能在这里找到它。</p>
        <article v-for="(item,index) in sorted" :key="index">
          <div class="row">
            <button class="jump" :disabled="item.missing" @click="go(item)">
              <span class="line">{{item.missing ? '原文已变化，暂时无法定位' : '第 '+ (item.line+1)+' 行'}}<ArrowUpRight v-if="!item.missing" :size="14"/></span>
              <span class="quote">{{item.raw.slice(0,160)}}</span>
            </button>
            <button aria-label="编辑备注" data-tip="编辑备注" :aria-expanded="editing===item" @click.stop="edit(item)">
              <Pencil :size="15"/>
            </button>
            <button aria-label="移除标记" data-tip="移除标记" @click="remove(item)"><Trash2 :size="15"/></button>
          </div>
          <textarea v-if="editing===item" v-model="draft" aria-label="标记备注" maxlength="500" rows="2"
            placeholder="添加备注，离开输入框自动保存" @click.stop @blur="saveNote" @keydown.ctrl.enter.prevent="!$event.isComposing && finish()"
            @keydown.esc.stop.prevent="!$event.isComposing && (editing=null)"/>
          <button v-else-if="item.note" class="note" @click.stop="edit(item)">{{item.note}}</button>
        </article>
      </div>
      <footer>
        <label v-if="canKeep">
          <input type="checkbox" :checked="retained" @change="changeRetention"/>
          在本机保留这份文档的标记
        </label>
        <p v-if="storageError" role="alert">{{storageError}}</p>
        <p v-else>{{canKeep ? '勾选后保存标记段落的原文和备注。取消勾选会清除本机副本，当前标签中仍保留。' : '标记和备注仅保留到关闭标签。保存为本地文件后可选择保留。'}}</p>
      </footer>
    </section>
  </dialog>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { ArrowUpRight, Bookmark, BookmarkPlus, Pencil, Trash2, Undo2, X } from '@lucide/vue'

const props=defineProps({api:Object,current:Number,writeNote:Boolean})
const emit=defineEmits(['add','close','jump'])
const {items,retained,removed,key:canKeep,marks,storageError}=props.api
const sorted=computed(()=>[...items.value].sort((a,b)=>a.offset-b.offset))
const marked=computed(()=>marks.value.has(props.current))
const panel=ref(null), editing=shallowRef(null), draft=ref('')
onMounted(()=>{
  panel.value.showModal()
  if(props.writeNote && marked.value)edit(marks.value.get(props.current))
})
async function edit(item) {
  draft.value=item.note
  editing.value=item
  await nextTick()
  panel.value?.querySelector('textarea')?.focus()
}
// Blur precedes the next button's click. Save immediately, but keep the
// textarea in place until that click reaches its target.
function saveNote() {
  const item=editing.value
  const note=draft.value.trim()
  if (item && item.note!==note) editing.value=props.api.annotate(item,note)
}
function finish() {
  saveNote()
  editing.value=null
}
function go(item) {
  panel.value.close()
  emit('jump',item.offset)
}
function remove(item) {
  props.api.remove(item)
  nextTick(()=>panel.value?.querySelector('.undo')?.focus())
}
function changeRetention(e) {
  props.api.retain(e.target.checked)
  e.target.checked=retained.value
}
</script>

<style scoped>
.mark-library {
  width:min(540px,100vw - 24px);max-width:none;margin:auto;padding:0;overflow:hidden;
  background:var(--menu-bg);color:var(--text-primary);border:1px solid var(--border-color);
  border-radius:14px;box-shadow:var(--overlay-shadow);font:13px/1.5 var(--font-family-ui)
}
dialog::backdrop {background:var(--backdrop)}
section {max-height:min(78dvh,660px);display:flex;flex-direction:column}
header,.row,.jump-row,button,.line,label {display:flex;align-items:center;gap:8px}
header {padding:13px 16px;border-bottom:1px solid var(--border-color)}
header>svg,.line {color:var(--reading-accent)}
strong {font-size:15px}
button {padding:7px;border-radius:6px;color:var(--text-secondary);text-align:left}
button:enabled:hover {color:var(--reading-accent);background:var(--hover-bg)}
button:disabled {cursor:default;opacity:.8}
.count {color:var(--text-secondary);margin-right:auto}
.jump-row {padding:12px 18px;justify-content:space-between;flex-wrap:wrap;font-size:12px;color:var(--text-secondary)}
.jump-row button {color:var(--reading-accent);background:var(--reading-tint);padding-inline:11px;font-size:13px}
.rows {overflow:auto;overscroll-behavior:contain;min-height:0;padding:0 12px}
article {padding:7px 0;border-top:1px solid var(--border-color)}
.row {align-items:flex-start;gap:2px}
.jump {min-width:0;flex:1;flex-direction:column;align-items:flex-start;gap:4px}
.jump:disabled .line,footer [role=alert] {color:var(--warning)}
.line {font-size:12px;font-variant-numeric:tabular-nums}
.quote {font-size:14px;overflow-wrap:anywhere;color:var(--text-primary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.empty {color:var(--text-secondary);text-align:center;margin:25px 10px 38px}
.note,textarea {display:block;margin:3px 7px 6px;overflow-wrap:anywhere;width:calc(100% - 14px);white-space:pre-wrap}
.note {border-left:2px solid var(--reading-accent);border-radius:0;padding:2px 10px}
textarea {background:var(--editor-bg);color:var(--text-primary);border-radius:7px;padding:9px;resize:vertical;max-height:25vh}
textarea:focus-visible {outline:2px solid var(--reading-accent)}
footer {border-top:1px solid var(--border-color);padding:13px 18px}
input {accent-color:var(--reading-accent)}
footer p {color:var(--text-secondary);font-size:12px;margin:5px 0 0}
@media(pointer:coarse) {button,label {min-height:44px}button {min-width:44px}}
</style>
