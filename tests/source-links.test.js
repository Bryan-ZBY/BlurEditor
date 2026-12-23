import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument } from '../src/services/structure.js'
import { localFileTarget, sourceTarget } from '../src/services/sourceLinks.js'
import { sourceView } from '../src/services/sourceView.js'

test('Explorer locations keep encoded file names but discard parameters, headings and line numbers', () => {
  for (const href of ['file:///D:/文档/项目%20%231.pdf#page=4', 'D:/文档/项目%20%231.pdf?view=1',
    'D:\\文档\\项目 %231.pdf']) {
    assert.deepEqual(localFileTarget(href), {absolute:true, path:'D:/文档/项目 #1.pdf'})
  }
  assert.deepEqual(localFileTarget('../notes/说明.md#章节'), {absolute:false, path:'../notes/说明.md'})
  assert.deepEqual(localFileTarget('./code/test.cpp#L6-L7'), {absolute:false, path:'./code/test.cpp'})
  for (const href of ['', '#章节', '?q=a', 'https://example.com/file.pdf', 'mailto:a@b.com', 'file://host/a.md',
    '//host/path', '%5c%5cserver/share', 'C:relative.pdf', 'D:/data:stream', 'x%00.md', '%ff']) {
    assert.equal(localFileTarget(href), null, href)
  }
  const doc = parseDocument('[附录](./项目 资料.pdf)\n\n[普通](说明.md "文档说明")')
  assert.equal(doc.blocks[0].token.tokens[0].href, './项目 资料.pdf')
  assert.equal(doc.blocks[1].token.tokens[0].title, '文档说明')
})

test('local source links accept Windows, file URI and relative paths with one-based anchors', () => {
  for (const url of ['E:/代码 1/Mirror.cpp', 'file:///E:/代码%201/Mirror.cpp', '/E:/代码%201/Mirror.cpp',
    String.raw`E:\代码 1\Mirror.cpp`]) {
    assert.deepEqual(sourceTarget(url+'#L1038'), {
      absolute:true, path:'E:/代码 1/Mirror.cpp', language:'cpp', line:1038, end:1038
    })
  }
  assert.deepEqual(sourceTarget('../src/文件.HPP#L2-L7'), {
    absolute:false, path:'../src/文件.HPP', language:'cpp', line:2, end:7
  })
  for (const href of ['https://host/f.js#L1', 'javascript:alert.js', 'file://host/f.js',
    '//host/f.cpp', '%5C%5Chost/f.cpp', '/tmp/f.py', 'test.exe', 'a.js:evil.ts',
    'a.md#L2', 'a.cpp#L0', 'a.cpp#L8-L2', 'x/%ff.js', 'x%00.js', '#L3']) {
    assert.equal(sourceTarget(href), null, href)
  }
})

test('pasted and standard source captions leave literal code and document positions intact', () => {
  const link = String.raw`[查看 Mirror.cpp，第1038行]\(E:/JobWorkTree/PowerCAD/Mirror.cpp#L1038)`
  const input = link+'\n\n[带空格](./my folder/a.cs#L4)\n\n`'+link+'`\n\n## 后文'
  const { blocks, headings, source } = parseDocument(input)
  assert.equal(source, input)
  assert.equal(blocks[0].token.tokens[0].href, 'E:/JobWorkTree/PowerCAD/Mirror.cpp#L1038')
  assert.equal(blocks[1].token.tokens[0].href, './my folder/a.cs#L4')
  assert.equal(blocks[2].token.tokens[0].type, 'codespan')
  assert.equal(headings[0].line, 6)
  assert.equal(blocks[3].offset, input.indexOf('##'))
})

test('line markup escapes source and folds nested blocks outside comments and strings', () => {
  const view = sourceView('class A {\n  void x() {\n    /* }\n    } */\n    return "<img> }";\n  }\n};', 'cpp')
  assert.equal(view.label, 'C++')
  assert.equal(view.count, 7)
  assert.equal(view.folds.get(0), 6)
  assert.equal(view.folds.get(1), 5)
  assert.equal((view.html.match(/hljs-comment/g) || []).length, 2)
  assert.doesNotMatch(view.html, /<img>/)
  assert.equal(sourceView('def foo():\n    print(1)\nfoo()', 'python').folds.get(0), 1)
})
