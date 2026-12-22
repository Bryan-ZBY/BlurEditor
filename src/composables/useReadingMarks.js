import { computed, ref, shallowRef, watch } from 'vue'
import { positionKey } from './useReadingHistory.js'

// Temporary by default. Only an explicit per-file opt-in writes marked blocks
// and notes. Keep them out of the document, export and saved scroll position.
const byDocument = new WeakMap()

export function useReadingMarks(doc, root, model, notify) {
  const key = computed(() => {
    const id = positionKey(doc.entry)
    return id ? 'mdv-marks:' + id : null
  })
  if (!byDocument.has(doc)) byDocument.set(doc,{
    items:shallowRef([]), retained:ref(false), removed:shallowRef(null), storageError:ref(''), key:undefined
  })
  const state = byDocument.get(doc)
  const {items,retained,removed,storageError} = state
  const marks = computed(() => new Map(items.value.filter(item => !item.missing).map(item=>[item.offset,item])))
  let last

  watch(key, id => {
    if (state.key === id) return
    const previous = state.key
    state.key = id
    retained.value = false
    storageError.value = ''
    removed.value = null
    // A Save As must not opt a different document into persistence.
    if (!id || previous !== undefined) return
    try {
      const entries = JSON.parse(localStorage.getItem(id))
      if (!Array.isArray(entries)) return
      items.value = entries.filter(e => typeof e?.raw==='string' && typeof e.note==='string' &&
        Number.isInteger(e.line) && Number.isInteger(e.offset))
      retained.value = true
    } catch { reportError('无法读取保存在本机的阅读标记') }
  }, {immediate:true})

  function reportError(message) {
    storageError.value = message
    notify(message,'warning')
  }
  function retain(enabled) {
    if (!key.value) return
    try {
      if (enabled) localStorage.setItem(key.value,JSON.stringify(items.value))
      else localStorage.removeItem(key.value)
      retained.value = enabled
      storageError.value = ''
    } catch {
      reportError(enabled ? '最新标记未能写入本机，请检查存储空间。' : '无法清除本机标记，请检查存储权限。')
    }
  }
  function update(next) {
    items.value = next
    if (retained.value) retain(true)
  }

  function sync() {
    if (!root.value) return
    if (!items.value.length) {
      root.value.querySelectorAll(':scope > [data-reading-mark]').forEach(n=>n.removeAttribute('data-reading-mark'))
      return
    }
    // Preserve notes if a passage was deleted or now matches multiple places.
    const wanted = new Set(items.value.map(item=>item.raw))
    const matches = new Map()
    const at = new Map()
    for (const block of model.value.blocks) {
      const raw = block.token.raw.trimEnd()
      if (!wanted.has(raw)) continue
      at.set(block.offset,block)
      matches.set(raw,matches.has(raw) ? null : block)
    }
    const occupied = new Set()
    const next = items.value.map(item => {
      const exact = at.get(item.offset)
      const block = exact?.token.raw.trimEnd()===item.raw ? exact : matches.get(item.raw)
      if (!block || occupied.has(block.offset)) return item.missing ? item : {...item,missing:true}
      occupied.add(block.offset)
      if (item.offset===block.offset && item.line===block.line && !item.missing) return item
      return {...item,offset:block.offset,line:block.line,missing:false}
    })
    if (next.some((item,i)=>item!==items.value[i])) update(next)
    for (const node of root.value.children)
      node.toggleAttribute('data-reading-mark', marks.value.has(Number(node.dataset.offset)))
    last = undefined
  }

  function remove(item) {
    removed.value = item
    update(items.value.filter(record=>record!==item))
    sync()
  }
  function undo() {
    if (!removed.value) return
    update([...items.value,removed.value])
    removed.value = null
    sync()
  }
  function annotate(item,note) {
    const edited = {...item,note}
    update(items.value.map(record=>record===item ? edited : record))
    return edited
  }
  function toggle(node) {
    if (!node || node.parentElement !== root.value) return
    const offset = Number(node.dataset.offset)
    const block = model.value.blocks.find(b=>b.offset===offset)
    if (!block) return
    const existing = marks.value.get(offset)
    if (existing) remove(existing)
    else {
      update([...items.value,{offset,line:block.line,raw:block.token.raw.trimEnd(),note:''}])
      node.setAttribute('data-reading-mark','')
      removed.value = null
    }
    last = offset
  }

  function step(direction, current) {
    const nodes = [...root.value.querySelectorAll(':scope > [data-reading-mark]')]
    if (!nodes.length) return
    if (direction<0) nodes.reverse()
    const previous = nodes.find(n=>Number(n.dataset.offset)===last)?.getBoundingClientRect()
    const viewport = root.value.getBoundingClientRect()
    const anchor = previous && previous.bottom > viewport.top && previous.top < viewport.bottom
      ? last : Number(current?.dataset.offset ?? -1)
    const node = nodes.find(n=>direction*(Number(n.dataset.offset)-anchor)>0) || nodes[0]
    last = Number(node.dataset.offset)
    return node
  }
  return {marks,sync,toggle,step,items,key,retained,removed,storageError,retain,remove,undo,annotate}
}
