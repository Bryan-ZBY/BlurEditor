import test from 'node:test'
import assert from 'node:assert/strict'
import iconv from 'iconv-lite'
import { decodeDocument, encodeDocument, validName } from '../src/services/documentCodec.js'

for (const encoding of ['UTF-8','UTF-8 BOM','GB18030']) {
  for (const eol of ['\r\n','\n','\r']) {
    test(encoding + ' ' + JSON.stringify(eol), () => {
      const bytes = new Uint8Array(iconv.encode('中文路径' + eol + '段落' + eol,
        encoding === 'GB18030' ? encoding : 'utf8', { addBOM: encoding.endsWith('BOM') }))
      const doc = decodeDocument(bytes)
      assert.equal(doc.content, '中文路径\n段落\n')
      assert.equal(doc.encoding, encoding)
      assert.equal(doc.eol, eol)
      assert.deepEqual(encodeDocument(doc.content, doc), bytes)
    })
  }
}
for (const encoding of ['UTF-8','UTF-8 BOM','GB18030']) {
  test('mixed line endings survive changes, insertions and deletions in ' + encoding, () => {
    const bytes = text => new Uint8Array(iconv.encode(text, encoding === 'GB18030' ? encoding : 'utf8',
      { addBOM: encoding.endsWith('BOM') }))
    const original = '标题\r\n第一行\n第二行\r第三行\r\n末尾'
    const doc = decodeDocument(bytes(original))
    assert.deepEqual(encodeDocument(doc.content, doc), bytes(original))
    assert.deepEqual(encodeDocument(doc.content.replace('尾','行'), doc), bytes(original.replace('尾','行')))
    assert.deepEqual(encodeDocument('标题\n新增\n第一行\n第二行\n第三行\n末尾', doc),
      bytes('标题\r\n新增\r\n第一行\n第二行\r第三行\r\n末尾'))
    assert.deepEqual(encodeDocument('标题\n第二行\n第三行\n末尾', doc), bytes('标题\r\n第二行\r第三行\r\n末尾'))
  })
}

test('Reject binary and illegal names', () => {
  assert.throws(() => decodeDocument(Uint8Array.of(255,0)))
  for (const name of ['', '../file.md','C:\\file.md','NUL.md','aux','a.md:temp','file.']) {
    assert.throws(() => validName(name))
  }
  assert.equal(validName('示例 文档.md'), '示例 文档.md')
})
