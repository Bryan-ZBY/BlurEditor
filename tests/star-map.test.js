import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeStarMap, searchStars, starLayout } from '../src/services/starMap.js'
import { makeScene, pickStar } from '../src/services/starScene.js'
import { summarize } from '../src/services/search.js'

const root = 'D:\\知识库'
function file(relative, body='') {
  return summarize(body, { path:root+'\\'+relative, name:relative.split('\\').pop() })
}

test('resolved links keep direction, counts and source lines while pairs share one arc', () => {
  const a = file('主页.md'), b = file('设计\\颜色.md'), c = file('草稿\\颜色.md')
  const missing = file('missing.md')
  const references = new Map([
    [a.entry.path,[{entry:b.entry,line:9},{entry:a.entry,line:1},{entry:missing.entry,line:4}]],
    [b.entry.path,[{entry:a.entry,line:2},{entry:a.entry,line:5}]],
    [missing.entry.path,[{entry:c.entry,line:0}]]
  ])
  const graph = makeStarMap([c,b,a], references, root)
  const home = graph.nodes.get(a.entry.path)
  assert.equal(home.neighbors.size, 1)
  assert.equal(home.outgoing.get(b.entry.path).count, 2)
  assert.equal(home.outgoing.get(b.entry.path).line, 2)
  assert.equal(home.incoming.get(b.entry.path).line, 9)
  assert.equal(graph.edges.length, 1)
  assert.equal(graph.nodes.get(c.entry.path).neighbors.size, 0)
  const scene = makeScene(graph.list, graph.edges)
  assert.equal(scene.arcs[0].both, true)
  assert.equal(scene.byPath.get(b.entry.path).links[0], scene.arcs[0])
  assert.equal(makeScene([home],graph.edges).arcs.length, 0)
})

test('search supports filename initials, headings and directories, even for duplicate basenames', () => {
  const a = file('设计\\颜色.md','# 主题定制'), b = file('草稿\\颜色.md')
  const {list} = makeStarMap([a,b], new Map(), root)
  assert.equal(searchStars(list,' YS ').length, 2)
  assert.deepEqual(searchStars(list,'主题').map(n=>n.path),[a.entry.path])
  assert.deepEqual(searchStars(list,'草稿').map(n=>n.path),[b.entry.path])
  assert.equal(searchStars(list,'模板').length,0)
  assert.equal(starLayout([]).size,0)
})

test('large folder layout is bounded, repeatable, and picks the nearest visible star', () => {
  const files = Array.from({length:5000}, (_,i)=>({
    entry:{name:i+'.md',path:root+'\\dir'+(i%25)+'\\'+i+'.md'}
  }))
  const graph = makeStarMap(files,new Map(),root)
  assert.equal(new Set(graph.folders.map(f=>f.color)).size,25)
  const scene = makeScene(graph.list,graph.edges)
  const layout = starLayout(graph.list)
  assert.equal(layout.size,5000)
  assert.equal(new Set([...layout.values()].map(p=>p.x+','+p.y)).size,5000)
  for (const p of scene.points) {
    assert.deepEqual(layout.get(p.node.path),p.position)
    assert.ok(Math.hypot(p.position.x,p.position.y) < 1)
  }
  Object.assign(scene.points[0],{visible:true,x:54,y:40})
  Object.assign(scene.points[1],{visible:true,x:51,y:40})
  assert.equal(pickStar(scene,50,40),scene.points[1].node.path)
  assert.equal(pickStar(scene,50,80),undefined)
})
