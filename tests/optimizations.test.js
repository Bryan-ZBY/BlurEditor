import test from 'node:test'
import assert from 'node:assert/strict'
import { useEditHistory } from '../src/composables/useEditHistory.js'
import { documentModel, parseDocument } from '../src/services/structure.js'
import { readingRows, collectNotes } from '../src/services/reading.js'
import { changedLines } from '../src/services/changes.js'

test('large files keep 100 small changes and discard the redo branch on edit', () => {
  const base = 'a'.repeat(3_000_000)
  let text = base
  const h = useEditHistory(() => text, next => text = next)
  for (let i=0; i<105; i++) {
    h.saveState(text += '字', { before:{ start:text.length-1, end:text.length-1 }, after:{ start:text.length } })
  }
  for (let i=0; i<100; i++) assert.equal(h.undo(), true)
  assert.equal(text,base+'字'.repeat(5))
  assert.equal(h.undo(),false)
  h.redo()
  assert.equal(text,base+'字'.repeat(6))
  h.saveState(text += '测试')
  assert.equal(h.redo(),false)
  h.resetHistory()
  assert.equal(h.undo(),false)
})

test('typing joins at the caret but stops at saves, replaces, paste and undo', () => {
  let text = '原文', selection
  const h = useEditHistory(() => text, (next,s) => { text=next; selection=s })
  const append = (value,atSave=false) => {
    const start=text.length
    h.saveState(text+=value,{typing:true,atSave,before:{start,end:start},after:{start:text.length,end:text.length}})
  }
  append('a')
  append('b')
  append('c',true)
  h.undo()
  assert.equal(text,'原文ab')
  assert.equal(selection.start,4)
  h.undo()
  assert.equal(text,'原文')
  assert.equal(selection.start,2)
  h.redo()
  assert.equal(selection.start,4)
  append('!')
  h.saveState(text='原来🙂')
  h.undo()
  assert.equal(text,'原文ab!')
  h.undo()
  assert.equal(text,'原文ab')
  h.redo()
  h.redo()
  assert.equal(text,'原来🙂')
})

test('shared analysis follows the active revision and matches actual Markdown blocks', () => {
  const doc = {content:'# 章节\n\n示例\n\n~~~js\n# 不是标题\n![alt](ignore.png)\n~~~\n\n## 子节\n\n- [ ] 任务\n\n![图](图.png)\n\n~~~mermaid\nflowchart LR\nA-->B\n~~~'}
  const model = documentModel(doc)
  assert.equal(documentModel(doc),model)
  assert.deepEqual(readingRows(model).map(row=>row.title),['章节','子节'])
  for (const kind of ['image','code','chart','task']) assert.equal(readingRows(model,kind).length,1)
  const old=doc.content
  doc.content+='\n\n新增'
  const fresh=documentModel(doc)
  assert.notEqual(fresh,model)
  documentModel(doc,old)
  assert.equal(documentModel(doc),fresh)
  const notes = collectNotes([{name:'A.md',text:'第一个',entry:1,line:1},{name:'B.md',text:'第二个',entry:2,line:0}])
  assert.equal(parseDocument(notes.text).blocks.at(-1).offset,notes.ranges[1].offset)
})

test('diff retains line positions on additions, replacements, deletions and empty texts', () => {
  assert.deepEqual(changedLines('a','a'),[])
  const diff=changedLines('a\nb\nc\nd\ne','a\n替换\nc\nd\n')
  assert.deepEqual(diff.map(d=>[d.line,d.removed,d.added]),[[1,'b\n','替换\n'],[4,'e','']])
  assert.equal(changedLines('', '新增')[0].added,'新增')
  assert.equal(changedLines('删除','')[0].removed,'删除')
})
