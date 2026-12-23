import { test } from 'node:test'
import assert from 'node:assert/strict'
import { markdown, parseDocument } from '../src/services/structure.js'

function formulas(source) {
  const result = []
  markdown.walkTokens(markdown.lexer(source), t => {
    if (t.type === 'math') result.push(t.text)
  })
  return result
}

test('display formulas keep Markdown punctuation, TeX line breaks and source positions', () => {
  const tex = String.raw`\begin{aligned} x_i &= a * b \\
y_j &= \text{a\_b} \end{aligned}`
  const source = '说明\n\\[\n' + tex + '\n\\]\n下一段\n\n$$x < y$$\n\n# 结束'
  const { blocks, headings } = parseDocument(source)
  assert.deepEqual(formulas(source), [tex, 'x < y'])
  assert.deepEqual(blocks.map(b => b.token.type), ['paragraph','math','paragraph','math','heading'])
  for (const { offset, token } of blocks)
    assert.equal(source.slice(offset, offset + token.raw.length), token.raw)
  assert.equal(headings[0].line, source.split('\n').length - 1)
})

test('code examples, escaped delimiters, money and unclosed expressions stay outside math', () => {
  const example = String.raw`\[x_i\] $$x$$ \(v_i\)`
  const source = ['`' + example + '`', '~~~md\n' + example + '\n~~~',
    String.raw`\\[literal\\] $5 to $10`, '\\[missing', '~~~\n\\]\n~~~',
    String.raw`![\(alt\)](./example.png) 行内 \(t^2\) 和 **标题**`].join('\n\n')
  assert.deepEqual(formulas(source), ['t^2'])
})
