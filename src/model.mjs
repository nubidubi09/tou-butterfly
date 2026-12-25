// Builds dist/butterfly.glb: real Morpho wings (see wings.py), a soft furry body, eyes, skeleton and all animations.
import fs from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { KHRMaterialsClearcoat, KHRMaterialsSheen, KHRMaterialsSpecular, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, resample } from '@gltf-transform/functions'
import Delaunator from 'delaunator'
import * as T from 'three'
import { CLIPS } from './motion.mjs'

const V = (...p) => new T.Vector3(...p), clamp = k => Math.max(0, Math.min(1, k)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
const linear = hex => new T.Color(hex).toArray() // sRGB hex to the linear values glTF uses
const file = name => fs.readFileSync(new URL('./wings/' + name, import.meta.url))
let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647

// ---------- Wings ----------
const cut = JSON.parse(file('outline.json')), [W, H] = cut.size, UNIT = 16
const place = ([px, py]) => [(cut.box[0] + px / cut.scale - 744) / UNIT, (505 - cut.box[1] - py / cut.scale) / UNIT] // texture pixel to model space
const HINGE = { fore: [-1.7, 2.4], hind: [-1.7, .2] }, SPAN = { fore: [-.8, .6], hind: [-.72, -.69] }, DEPTH = -1.2

function wing(kind, mirror) {
  const rim = cut[kind].map(place), m = mirror ? -1 : 1
  const edge = (x, y) => { let d = 1e9; for (let i = 0; i < rim.length; i++) { const [ax, ay] = rim[i], [bx, by] = rim[(i + 1) % rim.length], dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)); d = Math.min(d, Math.hypot(x - ax - dx * k, y - ay - dy * k)) } return d }
  const inside = (x, y) => { let c = false; for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) { const [xi, yi] = rim[i], [xj, yj] = rim[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c } return c }
  const pts = [...rim]
  for (let y = -28, row = 0; y < 30; y += .95, row++) for (let x = -36 + row % 2 * .55; x < 0; x += 1.1) if (inside(x, y) && edge(x, y) > .45) pts.push([x, y])
  const flat = Delaunator.from(pts).triangles, tris = []
  for (let i = 0; i < flat.length; i += 3) {
    const t = [flat[i], flat[i + 1], flat[i + 2]], [a, b, c] = t.map(k => pts[k]), area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(area) > 1e-6 && inside((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) tris.push(area > 0 ? t : [t[0], t[2], t[1]])
  }
  const pos = [], uv = [], joints = [], weights = [], index = [], back = [], [hx, hy] = HINGE[kind], [dx, dy] = SPAN[kind]
  const add = ([x, y], side) => {
    const r = Math.hypot(x - hx, y - hy), along = (x - hx) * dx + (y - hy) * dy, fan = Math.atan2(y - hy, x - hx)
    // a gentle dome, pleats fanning out along the veins, and a softly waving rim
    const z = 1.5 * Math.sin(clamp(r / 40) * Math.PI) - r * r * .0012 + .3 * smooth(6, 30, r) * Math.sin(fan * (kind === 'fore' ? 17 : 13)) + (kind === 'fore' ? .3 : -.15)
    pos.push(m * x, y, DEPTH + z + side * .05); uv.push(((x * UNIT + 744 - cut.box[0]) * cut.scale) / W, ((505 - y * UNIT - cut.box[1]) * cut.scale) / H)
    const tip = smooth(13, 44, along), mid = smooth(1, 26, along) - tip
    joints.push(0, 1, 2, 0); weights.push(1 - tip - mid, mid, tip, 0)
    return pos.length / 3 - 1
  }
  pts.forEach(p => add(p, 1)); pts.forEach((p, i) => { back[i] = i < rim.length ? i : add(p, -1) })
  for (const [a, b, c] of tris) { index.push(...(mirror ? [a, c, b] : [a, b, c])); const [d, e, f] = [back[a], back[b], back[c]]; index.push(...(mirror ? [d, e, f] : [d, f, e])) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals()
  // rim points belong to both faces: give them the front face's normal so the edge has no dark line
  const n = g.attributes.normal; for (let i = 0; i < rim.length; i++) n.setXYZ(i, 0, 0, 1)
  g.userData = { joints, weights }
  return g
}

// ---------- Fur ----------
/** Soft tapered hairs on an egg shape. Each hair is lit like the skin below it, which is what makes fur look soft instead of spiky. */
function fur({ count, r, at = [0, 0, 0], length, droop, wide = .062, root, tip, keep = () => true }) {
  const pos = [], nor = [], col = [], index = [], R = V(...r), A = V(...at), pick = (c, u) => linear(typeof c === 'function' ? c(u) : c)
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * (i + .5) / count, a = i * 2.399963, q = Math.sqrt(1 - y * y), unit = V(q * Math.sin(a), y, q * Math.cos(a))
    if (!keep(unit)) continue
    const from = unit.clone().multiply(R).add(A), n = unit.clone().divide(R).normalize(), len = length(unit) * (.7 + .6 * rand())
    const flow = V(...droop(unit)).addScaledVector(V(rand() - .5, rand() - .5, rand() - .5), .55), side = V().crossVectors(n, flow).normalize(), dir = n.clone().multiplyScalar(.75).add(flow).normalize()
    const half = from.clone().addScaledVector(dir, len * .5), end = half.clone().addScaledVector(dir.clone().addScaledVector(flow, .7).normalize(), len * .5), k = pos.length / 3, c0 = pick(root, unit), c1 = pick(tip, unit), shade = .82 + .3 * rand()
    for (const [p, w, f] of [[from, -1, 0], [from, 1, 0], [half, -.75, .55], [half, .75, .55], [end, 0, 1]]) {
      pos.push(...p.clone().addScaledVector(side, w * wide).toArray()); nor.push(...n.toArray()); col.push(...c0.map((v, j) => clamp(mix(v, c1[j], f) * shade)))
    }
    for (const [p, q, s] of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) index.push(k + p, k + q, k + s, k + p, k + s, k + q) // both faces, one normal
  }
  const g = new T.BufferGeometry()
  for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new T.Float32BufferAttribute(list, 3))
  return g.setIndex(index)
}

// ---------- glTF ----------
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('ToU butterfly')
doc.getRoot().getAsset().generator = 'tou-butterfly'
doc.getRoot().getAsset().copyright = 'Wings from specimen RMNH.INS.1104006, Naturalis Biodiversity Center (CC0)'
const accessor = (array, type) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer), texture = name => doc.createTexture(name).setImage(file(name + '.jpg')).setMimeType('image/jpeg')
const sheenExt = doc.createExtension(KHRMaterialsSheen), coatExt = doc.createExtension(KHRMaterialsClearcoat)
const material = (name, hex, rough) => doc.createMaterial(name).setBaseColorFactor([...linear(hex), 1]).setRoughnessFactor(rough).setMetallicFactor(0)
const velvet = (hex, rough) => sheenExt.createSheen().setSheenColorFactor(linear(hex)).setSheenRoughnessFactor(rough)
const color = texture('color'), surface = texture('surface')
const M = {
  // the glow lets a little colour through on the shaded side, like light through a real wing
  wing: material('wing', '#ffffff', 1).setMetallicFactor(1).setBaseColorTexture(color).setMetallicRoughnessTexture(surface).setNormalTexture(texture('normal')).setNormalScale(.8).setEmissiveTexture(color).setEmissiveFactor([.12, .12, .12]).setExtension('KHR_materials_specular', doc.createExtension(KHRMaterialsSpecular).createSpecular().setSpecularFactor(.35)),
  fur: material('fur', '#ffffff', .95).setExtension('KHR_materials_sheen', velvet('#3a1796', .6)),
  skin: material('skin', '#3a1796', .9), face: material('face', '#9d7bf7', .95), lid: material('lid', '#c9b6fb', .9), dark: material('dark', '#220b5b', .55), antenna: material('antenna', '#5a2bd6', .6),
  eye: material('eye', '#ffffff', .4).setExtension('KHR_materials_clearcoat', coatExt.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(.22)), glint: material('glint', '#ffffff', .4).setEmissiveFactor([1, 1, 1]),
}
const node = (name, parent, at = [0, 0, 0]) => { const n = doc.createNode(name).setTranslation(at); parent.addChild(n); return n }
function mesh(name, geo, mat, parent, at) {
  const { joints, weights } = geo.userData, F = k => new Float32Array(geo.attributes[k].array), prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', accessor(F('position'), 'VEC3')).setAttribute('NORMAL', accessor(F('normal'), 'VEC3')).setIndices(accessor(new Uint16Array(geo.index.array), 'SCALAR'))
  if (geo.attributes.position.count > 65535) throw new Error(name + ' has too many points')
  if (mat === M.wing) prim.setAttribute('TEXCOORD_0', accessor(F('uv'), 'VEC2'))
  if (geo.attributes.color) prim.setAttribute('COLOR_0', accessor(F('color'), 'VEC3'))
  if (joints) prim.setAttribute('JOINTS_0', accessor(new Uint8Array(joints), 'VEC4')).setAttribute('WEIGHTS_0', accessor(new Float32Array(weights), 'VEC4'))
  return node(name, parent, at).setMesh(doc.createMesh(name).addPrimitive(prim))
}

const root = doc.createNode('butterfly').setScale([1 / 30, 1 / 30, 1 / 30]); scene.addChild(root)
const rig = node('rig', root), core = node('core', rig), N = { rig, core }

for (const [side, m] of [['L', 1], ['R', -1]]) for (const kind of ['fore', 'hind']) {
  const [hx, hy] = HINGE[kind], [dx, dy] = SPAN[kind], at = [0, 13, 25].map(d => [m * (hx + dx * d), hy + dy * d, DEPTH]), bones = []
  at.forEach((p, i) => { const parent = bones[i - 1] ?? core, o = at[i - 1] ?? [0, 0, 0]; bones.push(N[kind + side + i] = node(kind + side + i, parent, p.map((v, j) => v - o[j]))) })
  const skin = doc.createSkin(kind + side).setSkeleton(bones[0]).setInverseBindMatrices(accessor(new Float32Array(at.flatMap(p => new T.Matrix4().makeTranslation(...p.map(v => -v)).toArray())), 'MAT4'))
  bones.forEach(b => skin.addJoint(b))
  mesh(kind + 'wing' + side, wing(kind, m < 0), M.wing, root).setSkin(skin)
}

const egg = (r, at = [0, 0, 0]) => new T.SphereGeometry(1, 32, 24).scale(...r).translate(...at)
// thorax with a pale ruff at the neck
const chest = [2.7, 4.1, 2.5]
mesh('thorax', egg(chest.map(v => v * .94)), M.skin, core, [0, 1.6, 0])
mesh('thoraxFur', fur({ count: 2800, r: chest, length: u => mix(1.1, 2.3, smooth(.1, .9, u.y)), droop: u => [u.x * .25, -.8, u.z * .25], root: u => u.y > .25 ? '#8a63fb' : '#1f0a5e', tip: u => u.y > .25 ? '#f1ecfd' : u.y > .05 ? '#a586f8' : '#4013b1' }), M.fur, core, [0, 1.6, 0])
// slim abdomen
N.tail = node('tail', core, [0, -1, -.2])
const belly = [1.75, 6.1, 1.65]
mesh('abdomen', egg(belly.map(v => v * .95), [0, -5, 0]), M.skin, N.tail)
mesh('abdomenFur', fur({ count: 2200, r: belly, at: [0, -5, 0], length: () => .95, droop: u => [u.x * .1, -1.3, u.z * .1], root: '#1d0a55', tip: u => Math.sin(u.y * 17) > .2 ? '#6a3cf0' : '#36109a' }), M.fur, N.tail)

// head
N.head = node('head', core, [0, 7.6, .9])
const skull = [3.7, 3.35, 3.3], EYE = 1.75, eyes = [-1, 1].map(m => V(m * 1.95, -.15, 1.72))
N.head.setScale([1.18, 1.18, 1.18]) // a slightly big head keeps the face readable at small sizes
mesh('skull', egg(skull.map(v => v * .95)), M.face, N.head)
mesh('headFur', fur({ count: 4400, r: skull, length: u => mix(.75, 1.5, smooth(-.2, .8, u.y) * (1 - smooth(.1, .8, u.z))), droop: u => [u.x * .5, u.y > .3 ? .35 : -.55, -.35], root: u => u.y > .62 || u.z < 0 ? '#5a2bd6' : '#9d7bf7', tip: u => u.y > .62 || u.z < 0 ? '#a586f8' : '#f1ecfd',
  keep: u => eyes.every(e => u.clone().multiply(V(...skull)).distanceTo(e) > EYE * 1.16) }), M.fur, N.head)
const cap = (r, angle, x, y) => new T.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, angle).rotateX(Math.PI / 2).rotateX(-y).rotateY(x)
for (const [side, m] of [['L', -1], ['R', 1]]) {
  const at = eyes[m < 0 ? 0 : 1].toArray(), ball = new T.SphereGeometry(EYE, 40, 32), p = ball.attributes.position, col = []
  for (let i = 0; i < p.count; i++) { // dark violet eye, with light pooling in the lower half
    const x = p.getX(i) / EYE - m * .1, y = p.getY(i) / EYE, z = p.getZ(i) / EYE, d = Math.hypot(x, y), glow = z > 0 ? smooth(.42, .72, d) * (1 - smooth(.8, .97, d)) * smooth(.25, -.65, y) : 0
    col.push(...linear('#0d0428').map((v, k) => mix(v, linear('#8a63fb')[k], glow)))
  }
  ball.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  const socket = N['socket' + side] = node('socket' + side, N.head, at)
  N['eye' + side] = mesh('eye' + side, ball, M.eye, socket)
  const shine = node('shine' + side, socket); mesh('glintA' + side, cap(EYE * 1.02, .3, -.32, .42), M.glint, shine); mesh('glintB' + side, cap(EYE * 1.02, .13, .34, -.3), M.glint, shine)
  N['lid' + side] = mesh('lid' + side, new T.SphereGeometry(EYE * 1.04, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), M.lid, socket)
  mesh('lash' + side, new T.TorusGeometry(EYE * 1.04, .1, 8, 40).rotateX(Math.PI / 2), M.dark, N['lid' + side])
  // closed eye: the eyeball flattens away, face fur grows over it and a curved line appears
  N['patch' + side] = mesh('patch' + side, fur({ count: 4400, r: skull, at: at.map(v => -v), length: () => .8, droop: u => [u.x * .5, -.55, -.35], root: '#9d7bf7', tip: '#f1ecfd', keep: u => u.z > 0 && u.clone().multiply(V(...skull)).distanceTo(V(...at)) < EYE * 1.3 }), M.fur, N.head, at)
  const arc = Array.from({ length: 21 }, (_, i) => { const q = (i / 10 - 1) * 1.15, x = 1.25 * Math.sin(q), y = .5 - .95 * Math.cos(q), X = (at[0] + x) / skull[0], Y = at[1] / skull[1]; return V(x, y, skull[2] * Math.sqrt(1 - X * X - Y * Y) - at[2] + .5) })
  N['arc' + side] = mesh('arc' + side, new T.TubeGeometry(new T.CatmullRomCurve3(arc), 32, .17, 8), M.dark, N.head, at)
  // antennae: hair-thin with a slim club, like the real ones
  const a = N['ant' + side] = node('ant' + side, N.head, [m * .95, 2.7, .5]), path = new T.CatmullRomCurve3([[0, -.6, 0], [m * .9, 3.6, .7], [m * 2.6, 8, .9], [m * 5.2, 12.2, .3]].map(q => V(...q))), tube = new T.TubeGeometry(path, 90, 1, 8), tp = tube.attributes.position
  for (let i = 0; i <= 90; i++) { const f = i / 90, c = path.getPointAt(f), w = (mix(.17, .11, f) + .24 * smooth(.82, .92, f)) * Math.sqrt(Math.min(1, (1 - f) / .05)); for (let j = 0; j <= 8; j++) { const q = i * 9 + j; tp.setXYZ(q, c.x + (tp.getX(q) - c.x) * w, c.y + (tp.getY(q) - c.y) * w, c.z + (tp.getZ(q) - c.z) * w) } }
  mesh('antenna' + side, tube, M.antenna, a)
}

// ---------- Animations ----------
const quat = (x, y, z, order = 'XYZ') => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, order)).toArray(), about = (x, y, angle) => new T.Quaternion().setFromAxisAngle(V(x, y, 0).normalize(), angle)
/** Turns one pose into a value for every animated node property. */
const channels = p => {
  const out = [[rig, 'translation', [p.x, p.y, p.z]], [rig, 'scale', [p.s, p.s, p.s]], [rig, 'rotation', quat(p.pitch, 0, p.roll)], [core, 'rotation', quat(0, p.spin, 0)], [N.head, 'rotation', quat(p.nod, p.turn, p.tip)], [N.tail, 'rotation', quat(p.tail, 0, 0)]]
  for (const [side, m] of [['L', -1], ['R', 1]]) {
    for (const [kind, fold] of [['fore', p.fold], ['hind', p.hind]]) {
      const [dx, dy] = SPAN[kind], ax = -dy, ay = -m * dx // bending axis: across the wing, positive folds back
      out.push([N[kind + side + 0], 'rotation', about(0, m, fold).multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), kind === 'fore' ? -m * p.sweep : 0)).toArray()])
      for (const i of [1, 2]) out.push([N[kind + side + i], 'rotation', about(ax, ay, p.bend * (i === 1 ? .7 : 1)).toArray()])
    }
    out.push([N['eye' + side], 'rotation', quat(p.lookY, p.lookX, 0)], [N['lid' + side], 'rotation', quat(-p.lid, 0, -m * p.brow, 'ZXY')], [N['socket' + side], 'scale', [1, mix(1, .05, p.shut), mix(1, .3, p.shut)]], [N['patch' + side], 'scale', Array(3).fill(mix(.01, 1, smooth(.2, .9, p.shut)))], [N['arc' + side], 'scale', [1, 1 - 2 * p.joy, 1].map(v => v * mix(.01, 1, smooth(.5, 1, p.shut)))], [N['ant' + side], 'rotation', quat((m < 0 ? p.antL : p.antR) * .5, 0, -m * (m < 0 ? p.antL : p.antR))])
  }
  return out
}
for (const [name, [fn, seconds, , fps]] of Object.entries(CLIPS)) {
  const count = Math.round(seconds * fps) + 1, frames = Array.from({ length: count }, (_, i) => channels(fn(i / fps))), anim = doc.createAnimation(name), times = accessor(new Float32Array(frames.map((_, i) => i / fps)), 'SCALAR')
  frames[0].forEach(([target, prop], c) => {
    const values = frames.map(f => f[c][2]), turn = prop === 'rotation'
    if (turn) for (let i = 1; i < count; i++) if (values[i].reduce((s, v, k) => s + v * values[i - 1][k], 0) < 0) values[i] = values[i].map(v => -v)
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(accessor(turn ? new Int16Array(values.flat().map(v => Math.round(v * 32767))) : new Float32Array(values.flat()), turn ? 'VEC4' : 'VEC3').setNormalized(turn)).setInterpolation('LINEAR')
    anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(prop).setSampler(sampler))
  })
}
channels(CLIPS.idle[0](0)).forEach(([n, prop, v]) => n[{ translation: 'setTranslation', scale: 'setScale', rotation: 'setRotation' }[prop]](v)) // resting pose for viewers without animation

await doc.transform(resample({ tolerance: 2e-4 }), quantize({ pattern: /^(POSITION|NORMAL|COLOR_0|WEIGHTS_0)$/, quantizationVolume: 'mesh' }))
fs.mkdirSync('dist', { recursive: true })
await new NodeIO().registerExtensions([KHRMaterialsClearcoat, KHRMaterialsSheen, KHRMaterialsSpecular, KHRMeshQuantization]).write('dist/butterfly.glb', doc)
console.log('butterfly.glb', (fs.statSync('dist/butterfly.glb').size / 1024).toFixed(0), 'KB')
