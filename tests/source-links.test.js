import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument } from '../src/services/structure.js'
import { sourceTarget } from '../src/services/sourceLinks.js'
import { sourceView } from '../src/services/sourceView.js'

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
