import {shallowRef, watch} from 'vue'
import {changedLines} from '../services/changes.js'

// Retain chapter visits only for the lifetime of an open document.
const trails=new WeakMap()
export function usePassages(doc,root,model,heading,showChanges){
  if(!trails.has(doc))trails.set(doc,shallowRef(new Set()))
  const visited=trails.get(doc)
  watch([root,heading],([el,id],_,cleanup)=>{
    if(!el || !id || visited.value.has(id))return
    const timer=setTimeout(()=>{
      if(!document.hidden && el.isConnected && el.clientHeight)visited.value=new Set([...visited.value,id])
    },750)
    cleanup(()=>clearTimeout(timer))
  },{immediate:true})
  let marked=[]
  function clear(){
    for(const node of marked)node.removeAttribute('data-revision')
    marked=[]
  }
  watch([root,()=>doc.saved,()=>doc.content,showChanges,()=>model.value.source],([el,saved,content,on,source],_,cleanup)=>{
    clear()
    if(!on || !el || doc.guide || !doc.entry || saved===content || content!==source)return
    const timer=setTimeout(()=>{
      if(!el.isConnected)return
      const ranges=changedLines(saved,content).filter(h=>h.added).map(h=>({
        start:h.line,end:h.line+h.added.trimEnd().split('\n').length,kind:h.removed?'modified':'added'
      }))
      const blocks=model.value.blocks
      let i=0,j=0
      for(const node of el.children){
        const offset=Number(node.dataset.offset)
        while(i<blocks.length && blocks[i].offset<offset)i++
        const b=blocks[i]
        if(!b || b.offset!==offset)continue
        while(j<ranges.length && ranges[j].end<=b.line)j++
        if(!ranges[j])break
        if(ranges[j].start>=b.line+b.token.raw.trimEnd().split('\n').length)continue
        node.dataset.revision=ranges[j].kind
        marked.push(node)
      }
    },280)
    cleanup(()=>{clearTimeout(timer);clear()})
  },{immediate:true,flush:'post'})
  return visited
}
