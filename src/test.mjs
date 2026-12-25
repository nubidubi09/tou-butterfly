// Checks the built model: closed wings, every animation present, and no jumps where animations loop or hand over to idle.
import assert from 'node:assert/strict'
import { NodeIO } from '@gltf-transform/core'
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions'
import { CLIPS } from './motion.mjs'

const root = (await new NodeIO().registerExtensions(KHRONOS_EXTENSIONS).read('dist/butterfly.glb')).getRoot()
for (const name of ['forewingL', 'forewingR', 'hindwingL', 'hindwingR']) {
  const mesh = root.listMeshes().find(m => m.getName() === name); assert(mesh, name + ' is missing')
  const idx = mesh.listPrimitives()[0].getIndices().getArray(), edges = new Map()
  for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = [idx[i + a], idx[i + b]].sort((p, q) => p - q).join(); edges.set(k, (edges.get(k) ?? 0) + 1) }
  assert([...edges.values()].every(n => n % 2 === 0), name + ' has holes') // 4 where a front and a back edge join the same two rim points
  assert.equal(root.listNodes().filter(n => n.getMesh() === mesh && n.getSkin()?.listJoints().length === 3).length, 1, name + ' is not attached to its bones')
}
assert.deepEqual(root.listAnimations().map(a => a.getName()).sort(), Object.keys(CLIPS).sort())

const TAU = Math.PI * 2, same = (a, b, limit, what) => { for (const k in a) { if (k === 'joy' && a.shut + b.shut < .01) continue /* only shows on closed eyes */; let gap = Math.abs(a[k] - b[k]); if (k === 'spin') gap = Math.min(gap % TAU, TAU - gap % TAU); assert(gap < limit, `${what}: ${k} jumps by ${gap.toFixed(3)}`) } }
for (const [name, [fn, s, loop]] of Object.entries(CLIPS)) {
  for (let t = 0; t <= s; t += .01) for (const [k, v] of Object.entries(fn(t))) assert(Number.isFinite(v), `${name} ${t}: ${k}`)
  if (loop) same(fn(0), fn(s), .02, name + ' loop')
  else if (name !== 'flyOut') same(fn(s), CLIPS.idle[0](0), .6, name + ' into idle') // the player blends the small rest
}
console.log('ok: 4 closed wings on bones,', Object.keys(CLIPS).length, 'animations, no jumps')
