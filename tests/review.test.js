import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize, findMatches } from '../src/services/search.js'
import { parseDocument } from '../src/services/structure.js'
import { changeSpans } from '../src/services/changes.js'
import { excerptAnchor, reviewExcerpts, reviseExcerpt } from '../src/services/excerpts.js'

test('structure search uses actual GFM tasks, images and charts, including non-cached files', () => {
  const source=['# 任务','~~~md','- [ ] 例子','![a](a.png)','~~~','','- [x] 已办','- [ ] 任务',
    '  1. [ ] 子项','','> - [ ] 引用','','`![a](a.png)` ![a](a.png) ![b][b]','','[b]: b.png',
    '','~~~mermaid','graph TD','~~~'].join('\n')
  const { features } = summarize(source,{name:'test.md'})
  for (const [kind,q,expected] of [
    ['is:','todo',[[7,0],[8,2],[10,2]]],['has:','image',[[12,14],[12,26]]],['has:','mermaid',[[16,0]]]
  ]) {
    const rows = findMatches(source,kind,q)
    assert.deepEqual(rows.map(hit=>[hit.line,hit.column]),expected)
    assert.deepEqual(findMatches('',kind,q,false,1,features),rows.slice(0,1))
  }
  assert.equal(findMatches('~~~md\n- [ ] example\n~~~','is:','todo').length,0)
})

test('review tracks moved blocks, compares changed text and can undo without modifying the original',()=>{
  const original='# 手册\n\n## 重试\n\n最多 3 次\n\n结束'
  const anchor=excerptAnchor(parseDocument(original),4)
  const item={line:4,text:'最多 3 次',anchor}
  const moved='说明\n\n'+original
  const check=source=>reviewExcerpts([item],parseDocument(source))[0]
  assert.equal(check(moved).current.line,6)
  assert.equal(check(moved).changed,false)
  const model=parseDocument(moved.replace('3','5'))
  const updated=reviseExcerpt(reviewExcerpts([item],model)[0])
  assert.equal(updated.text,'最多 5 次')
  assert.equal(item.text,'最多 3 次')
  const undo=reviseExcerpt(reviewExcerpts([updated],model)[0])
  assert.equal(undo.text,item.text)
  assert.equal(undo.line,item.line)
  assert.equal(check(original.replace('最多 3 次\n\n','')).current,null)
  assert.equal(check('最多 3 次\n\n最多 3 次').current,null)
  assert.equal(excerptAnchor(model,6,'selection'),null)
})

test('a pinned chapter ends at the next heading and is never replaced with a different chapter',()=>{
  const model=parseDocument('# A\n\nalpha\n\n## B\n\nbeta')
  const item={anchor:excerptAnchor(model,0,'section'),text:'# A\n\nalpha',line:0}
  const review=source=>reviewExcerpts([item],parseDocument(source))[0]
  assert.equal(review('# A\n\nchanged\n\n## B\n\nbeta').current.text,'# A\n\nchanged')
  assert.equal(review('## B\n\nbeta').current,null)
})

test('short replacements highlight the changed characters and keep the raw text intact',()=>{
  const input={removed:'尝试 3 次\n',added:'尝试 5 次\n'}
  const spans=changeSpans(input)
  for (const side of ['added','removed']) assert.equal(spans[side].map(s=>s.value).join(''),input[side])
  assert.equal(spans.added.find(s=>s.added).value,'5')
  assert.equal(changeSpans({...input,partial:true}).added[0].value,input.added)
})
