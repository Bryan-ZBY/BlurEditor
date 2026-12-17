import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument, resolveHeading } from '../src/services/structure.js'
import { readingRows } from '../src/services/reading.js'
import { collectNotes } from '../src/services/migration.js'
import { findMatches, resolvePath, searchable, summarize, fuzzy } from '../src/services/search.js'

test('chapter summaries show the opening code or diagram content', () => {
  const model = parseDocument('# 示例\n\n~~~js\nconst limit = 4\n~~~\n\n## 流程\n\n~~~mermaid\nflowchart LR\n A --> B\n~~~')
  assert.deepEqual(readingRows(model).map(row=>row.summary), ['js · const limit = 4', '图表 · A --> B'])
})

test('GFM headings, section ranges and distinct duplicate fragments', () => {
  const text = 'Start\n=====\n\n## **重复**\n\n~~~\n# hidden\n~~~\n\n## 重复\n\n## 重复-1'
  const { headings } = parseDocument(text)
  assert.deepEqual(
    headings.map((h) => [h.id, h.line]),
    [
      ['start', 0],
      ['重复', 3],
      ['重复-1', 9],
      ['重复-1-1', 11]
    ]
  )
  assert.equal(headings[1].end, 9)
  assert.equal(resolveHeading(headings, '重复-1').line, 9)
  assert.equal(headings[2].parent, 'start')
})

test('fzf, pinyin, regex and multiple hits per line', () => {
  const names = ['接口设计', '目录']
  for (const q of ['接设', 'jksj']) assert.deepEqual(fuzzy(names, q, searchable), ['接口设计'])
  assert.deepEqual(
    findMatches('AAa\na', 'all', 'a').map((h) => h.column),
    [0, 1, 2, 0]
  )
  assert.equal(findMatches('aa\naa', 'regex', '^a+').length, 2)
  assert.equal(findMatches('Aa', 'exact', 'a', true).length, 1)
  assert.equal(findMatches('x [abc]', 'all', '[abc]')[0].column, 2)
})

test('wiki and relative references ignore code, prefer exact neighbours and report ambiguity', () => {
  const doc = { path: 'docs/a/file.md', name: 'file.md' }
  const data = summarize('[[文档#标题|别名]]\n\n[文档](../b/文档.md)\n\n~~~md\n[[忽略]]\n~~~', doc)
  assert.equal(data.links.length, 2)
  const entries = ['a', 'b'].map((dir) => ({ path: 'docs/' + dir + '/文档.md' }))
  assert.deepEqual(resolvePath(doc.path, data.links[0].href, true, entries), [entries[0]])
  assert.deepEqual(resolvePath(doc.path, data.links[1].href, false, entries), [entries[1]])
  assert.equal(resolvePath('docs/c/file.md', '文档', true, entries).length, 2)
})

test('legacy notes export never traverses directories, clobbers duplicates or mutates the originals', () => {
  const input = {
    files: [
      { id: 1, name: '..', type: 'folder', parentId: 1 },
      { id: 2, name: 'test', parentId: 1, content: '原文' },
      { id: 3, name: 'Test.md', parentId: 1, content: '第二份' }
    ]
  }
  const before = JSON.stringify(input)
  const output = collectNotes(input)
  assert.deepEqual(Object.keys(output), ['_/test.md', '_/Test (2).md'])
  assert.equal(new TextDecoder().decode(output['_/test.md']), '原文')
  assert.equal(JSON.stringify(input), before)
})
