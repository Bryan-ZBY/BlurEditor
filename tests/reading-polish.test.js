import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plainText } from '../src/services/plainText.js'
import { parseDocument } from '../src/services/structure.js'
import { collectNotes, excerpt, readingRows } from '../src/services/reading.js'
import { lineStarts, lineOf, uniqueSelection } from '../src/services/lines.js'
import { resolvePath, wikiPath } from '../src/services/search.js'

test('TXT export preserves values, punctuation, nested lists, tables and code',()=>{
  const value='-10°C，v2.0-rc，--dry-run，user_id.md。'
  const source='# **部署**\n\n'+value+'\n\n- [x] 先备份\n  - 开始\n\n|A|B|\n|-|-|\n|x|y|\n\n~~~js\nconst n = (a-b)*2\n~~~'
  assert.equal(plainText(source),'部署\n\n'+value+'\n\n- [x] 先备份\n  - 开始\n\nA\tB\nx\ty\n\nconst n = (a-b)*2')
})

test('chapter clipping keeps source boundaries and referenced definitions outside the chapter',()=>{
  const section='# 运行步骤\n\n> 先备份\n\n- [ ] 开始升级\n\n[说明][ref] ![图片][img]'
  const model=parseDocument(section+'\n\n## 其他\n\n[ref]: ./指南.md\n\n[img]: a.png\n\n[unused]: b.png')
  const clipped=excerpt(readingRows(model)[0].blocks,model)
  assert.equal(clipped,section+'\n\n[ref]: ./指南.md\n\n[img]: a.png')
  assert.deepEqual(parseDocument(clipped).blocks.map(b=>b.kinds),[[],[],['task'],['image']])
  assert.throws(()=>collectNotes([clipped,'[ref]: ./另一份.md'].map(text=>({text,name:'A.md',line:0}))),/不同目标/)
})

test('wiki completion round trips to the chosen file even with namesakes and reserved characters',()=>{
  for (const sep of ['/','\\']) {
    const entries=['资料/指南.md','资料/异地/指南.md','资料/异地/100%#1.md','资料/测试.md.md']
      .map(p=>({path:p.replaceAll('/',sep),name:p.split('/').at(-1)}))
    for (const from of ['资料/设计.md','资料/分组/设计.md']) {
      for (const item of entries) {
        const value=wikiPath(from.replaceAll('/',sep),item,entries)
        assert.deepEqual(resolvePath(from,value,true,entries),[item])
      }
    }
  }
})

test('cursor indices use textarea offsets, preserving trailing blank lines and ambiguous selections',()=>{
  const lines=lineStarts('中😀\n\n文本\n')
  assert.deepEqual(lines,[0,4,5,8])
  assert.deepEqual([0,3,4,5,8].map(i=>lineOf(lines,i)),[0,0,1,2,3])
  assert.deepEqual(uniqueSelection('先 **检查** 设置','检查 '),{start:4,end:6})
  assert.equal(uniqueSelection('a **a**','a'),null)
})
