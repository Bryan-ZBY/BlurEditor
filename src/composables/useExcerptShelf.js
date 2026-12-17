import { shallowReactive, watch, onMounted } from 'vue'
import { session } from '../services/session.js'
import { sameEntry } from '../services/disk.js'

const key = 'excerpt-shelf-v1'

export function useExcerptShelf(currentFile, documents, notify) {
  const shelf = shallowReactive({
    items: [], visible:false, keep:false, ready:false, saving:false, failed:false
  })
  let version = 0
  onMounted(async () => {
    try {
      const saved = await session(key)
      if (Array.isArray(saved) && saved.length) {
        shelf.keep = true
        shelf.items = [...shelf.items,...saved]
      }
    } catch {
      notify('无法读取本机摘录，本次摘录请手动导出。','warning')
      return
    }
    shelf.ready = true
  })

  watch([()=>shelf.keep,()=>shelf.items], async ([keep,items],[wasKept]) => {
    if (!shelf.ready || (!keep && !wasKept)) return
    const id = ++version
    shelf.saving = true
    try {
      // Undo history stays in memory. Turning persistence off clears
      // the local copy, leaving the current shelf available for export.
      await session(key,keep ? items.map(({previous,...item})=>item) : null)
      if (id===version) shelf.failed=false
    } catch {
      if (id!==version) return
      shelf.failed=true
      notify(keep ? '摘录未能保存到本机，请导出备份。' : '清除本机摘录失败，请重试。','warning')
    } finally {
      if (id===version) shelf.saving=false
    }
  },{flush:'sync'})

  // Browser file handles with the same display name can refer to distinct
  // files. Check their identity before attaching a previous session's notes.
  watch([currentFile,()=>shelf.ready,()=>currentFile.value?.entry],async ([doc,ready,entry],_,cleanup)=>{
    if (!entry) return
    if (shelf.items.some(n=>n.id===doc.id && n.entry!==entry))
      shelf.items=shelf.items.map(n=>n.id===doc.id ? {...n,entry,name:doc.name} : n)
    if (!ready) return
    let active=true
    cleanup(()=>{ active=false })
    const matches=new Set(), checked=new Set()
    for (const item of shelf.items) {
      if (!active) return
      if (!item.entry || checked.has(item.id) || documents.some(d=>d.id===item.id)) continue
      checked.add(item.id)
      if (await sameEntry(entry,item.entry).catch(()=>false)) matches.add(item.id)
    }
    if (active && matches.size)
      shelf.items=shelf.items.map(n=>matches.has(n.id) ? {...n,id:doc.id,entry:doc.entry,name:doc.name} : n)
  })
  return shelf
}
