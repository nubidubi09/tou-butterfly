// Builds dist/butterfly.glb: cartoon wings with a real Morpho's shape (see wings.py), a smooth body, eyes, skeleton and all animations.
import fs from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { KHRMaterialsSheen, KHRMaterialsSpecular, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, resample } from '@gltf-transform/functions'
import Delaunator from 'delaunator'
import * as T from 'three'
import { CLIPS } from './motion.mjs'

const V = (...p) => new T.Vector3(...p), clamp = k => Math.max(0, Math.min(1, k)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
const linear = hex => new T.Color(hex).toArray() // sRGB hex to the linear values glTF uses
const file = name => fs.readFileSync(new URL('./wings/' + name, import.meta.url))

// ---------- Wings ----------
const cut = JSON.parse(file('outline.json')), [W, H] = cut.size, UNIT = 16
const place = ([px, py]) => [(cut.box[0] + px / cut.scale - 744) / UNIT, (505 - cut.box[1] - py / cut.scale) / UNIT] // texture pixel to model space
const HINGE = { fore: [-1.7, 2.4], hind: [-1.7, .2] }, SPAN = { fore: [-.8, .6], hind: [-.72, -.69] }, DEPTH = -1.2

function wing(kind, mirror) {
  const rim = cut[kind].map(place), m = mirror ? -1 : 1
  /** Distance to the rim and the direction pointing away from it. */
  const near = (x, y) => { let best = [1e9, 0, 0]; for (let i = 0; i < rim.length; i++) { const [ax, ay] = rim[i], [bx, by] = rim[(i + 1) % rim.length], dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)), ex = x - ax - dx * k, ey = y - ay - dy * k, d = Math.hypot(ex, ey); if (d < best[0]) best = [d, ex / (d || 1), ey / (d || 1)] } return best }
  const edge = (x, y) => near(x, y)[0]
  const inside = (x, y) => { let c = false; for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) { const [xi, yi] = rim[i], [xj, yj] = rim[j]; if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c } return c }
  const pts = rim.map((p, i) => { const a = rim.at(i - 1), b = rim[(i + 1) % rim.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], s = inside(p[0] + n[0] * .1, p[1] + n[1] * .1) ? 1 : -1; return [...p, 0, s * n[0], s * n[1]] }), THICK = .5, ROUND = .8
  for (const inset of [.07, .24, .5, .82, 1.25]) rim.forEach((p, i) => { // rings close to the rim, so its rounding is smooth
    const a = rim.at(i - 1), b = rim[(i + 1) % rim.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l
    for (const s of [1, -1]) { const x = p[0] + s * nx * inset, y = p[1] + s * ny * inset; if (inside(x, y) && edge(x, y) > inset * .8) pts.push([x, y, ...near(x, y)]) }
  })
  for (let y = -28, row = 0; y < 30; y += .95, row++) for (let x = -36 + row % 2 * .55; x < 0; x += 1.1) if (inside(x, y) && edge(x, y) > 1.7) pts.push([x, y, ...near(x, y)])
  const flat = Delaunator.from(pts.map(p => [p[0], p[1]])).triangles, tris = []
  for (let i = 0; i < flat.length; i += 3) {
    const t = [flat[i], flat[i + 1], flat[i + 2]], [a, b, c] = t.map(k => pts[k]), area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(area) > 1e-6 && inside((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) tris.push(area > 0 ? t : [t[0], t[2], t[1]])
  }
  const pos = [], nor = [], uv = [], joints = [], weights = [], index = [], back = [], [hx, hy] = HINGE[kind], [dx, dy] = SPAN[kind]
  // a gentle dome with a hint of waviness
  const dome = (x, y) => { const r = Math.hypot(x - hx, y - hy); return 1.5 * Math.sin(clamp(r / 40) * Math.PI) - r * r * .0012 + .3 * smooth(6, 30, r) * Math.sin(Math.atan2(y - hy, x - hx) * 6) + (kind === 'fore' ? .75 : -.45) }
  const add = ([x, y, d, gx, gy], side) => {
    const along = (x - hx) * dx + (y - hy) * dy, u = 1 - Math.min(d / ROUND, 1), q = Math.sqrt(1 - u * u), cx = (dome(x + .1, y) - dome(x - .1, y)) / .2, cy = (dome(x, y + .1) - dome(x, y - .1)) / .2
    const n = V(-side * cx * q * ROUND - gx * THICK * u, -side * cy * q * ROUND - gy * THICK * u, side * q * ROUND).normalize()
    pos.push(m * x, y, DEPTH + dome(x, y) + side * THICK * q); nor.push(m * n.x, n.y, n.z); uv.push(((x * UNIT + 744 - cut.box[0]) * cut.scale) / W, ((505 - y * UNIT - cut.box[1]) * cut.scale) / H)
    const tip = smooth(13, 44, along), mid = smooth(1, 26, along) - tip
    joints.push(0, 1, 2, 0); weights.push(1 - tip - mid, mid, tip, 0)
    return pos.length / 3 - 1
  }
  pts.forEach(p => add(p, 1)); pts.forEach((p, i) => { back[i] = i < rim.length ? i : add(p, -1) })
  for (const [a, b, c] of tris) { index.push(...(mirror ? [a, c, b] : [a, b, c])); const [d, e, f] = [back[a], back[b], back[c]]; index.push(...(mirror ? [d, e, f] : [d, f, e])) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index)
  g.userData = { joints, weights }
  return g
}

// ---------- glTF ----------
const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('ToU butterfly')
doc.getRoot().getAsset().generator = 'tou-butterfly'
doc.getRoot().getAsset().copyright = 'Wing shape from specimen RMNH.INS.1104006, Naturalis Biodiversity Center (CC0)'
const accessor = (array, type) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer), texture = name => doc.createTexture(name).setImage(file(name + '.png')).setMimeType('image/png')
const sheenExt = doc.createExtension(KHRMaterialsSheen)
const material = (name, hex, rough) => doc.createMaterial(name).setBaseColorFactor([...linear(hex), 1]).setRoughnessFactor(rough).setMetallicFactor(0)
const velvet = (hex, rough) => sheenExt.createSheen().setSheenColorFactor(linear(hex)).setSheenRoughnessFactor(rough)
const color = texture('color'), matte = k => doc.createExtension(KHRMaterialsSpecular).createSpecular().setSpecularFactor(k) // less grey reflection on dark parts
const M = {
  // the glow keeps the shaded side colourful
  // toned down so the lit wings come out as the brand's #4013b1
  wing: material('wing', '#c4c4c4', .62).setBaseColorTexture(color).setEmissiveTexture(color).setEmissiveFactor([.07, .07, .07]).setExtension('KHR_materials_specular', matte(.3)),
  body: material('body', '#ffffff', .55).setExtension('KHR_materials_sheen', velvet('#bca4f9', .5)),
  lid: material('lid', '#b79cfb', .6), dark: material('dark', '#220b5b', .5), antenna: material('antenna', '#5a2bd6', .5),
  eye: material('eye', '#ffffff', .7).setExtension('KHR_materials_specular', matte(.1)), glint: material('glint', '#ffffff', .4).setEmissiveFactor([1, 1, 1]),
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

/** Colours a shape from bottom to top. */
function shade(geo, bottom, top, from, to) {
  const p = geo.attributes.position, a = linear(bottom), b = linear(top)
  geo.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => { const k = smooth(from, to, p.getY(i)); return a.map((v, j) => mix(v, b[j], k)) }).flat(), 3))
  return geo
}

// body: one smooth drop shape; its lower half follows the tail bone
N.chest = node('chest', core); N.tail = node('tail', core, [0, -1, -.2])
const profile = new T.SplineCurve([[-11.2, 0], [-10.9, .8], [-8.6, 1.9], [-5, 3.1], [-1, 3.95], [2.4, 4], [5, 2.8], [6, 0]].map(([y, r]) => new T.Vector2(r, y)))
const drop = shade(new T.LatheGeometry(profile.getPoints(80).map(p => p.setX(Math.max(p.x, 0))), 40), '#2f0e81', '#6f3eea', -10, 3), down = Array.from({ length: drop.attributes.position.count }, (_, i) => 1 - smooth(-7, 1, drop.attributes.position.getY(i)))
drop.userData = { joints: down.flatMap(() => [0, 1, 0, 0]), weights: down.flatMap(k => [1 - k, k, 0, 0]) }
const spine = doc.createSkin('body').setSkeleton(core).setInverseBindMatrices(accessor(new Float32Array([...new T.Matrix4().toArray(), ...new T.Matrix4().makeTranslation(0, 1, .2).toArray()]), 'MAT4')).addJoint(N.chest).addJoint(N.tail)
mesh('body', drop, M.body, root).setSkin(spine)

// head
N.head = node('head', core, [0, 8.2, 1.2])
N.head.setScale([1.8, 1.8, 1.8]) // a big head keeps the face readable at small sizes
const skull = [3.75, 3.35, 3.3], EYE = 1.42, eyes = [-1, 1].map(m => V(m * 1.62, -.5, 2.02))
mesh('skull', shade(new T.SphereGeometry(1, 64, 48).scale(...skull), '#dccffc', '#b79cfb', -2.2, 3.2), M.body, N.head)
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
  mesh('lash' + side, new T.TorusGeometry(EYE * 1.04, .08, 10, 40, 2.5).rotateZ((Math.PI - 2.5) / 2).rotateX(Math.PI / 2), M.dark, N['lid' + side])
  // closed eye: the eyeball sinks into the head and a curved line appears
  const arc = Array.from({ length: 21 }, (_, i) => { const q = (i / 10 - 1) * 1.15, x = 1.05 * Math.sin(q), y = .42 - .8 * Math.cos(q), X = (at[0] + x) / skull[0], Y = at[1] / skull[1]; return V(x, y, skull[2] * Math.sqrt(1 - X * X - Y * Y) - at[2] + .05) })
  N['arc' + side] = mesh('arc' + side, new T.TubeGeometry(new T.CatmullRomCurve3(arc), 32, .15, 10), M.dark, N.head, at)
  // antennae: slim, with a round ball at the end
  const a = N['ant' + side] = node('ant' + side, N.head, [m * .95, 2.85, .3]), path = new T.CatmullRomCurve3([[0, -.9, -.2], [m * .45, 2, .3], [m * 1.4, 4.3, .4], [m * 2.9, 6.3, .1]].map(q => V(...q))), tube = new T.TubeGeometry(path, 90, 1, 8), tp = tube.attributes.position
  for (let i = 0; i <= 90; i++) { const f = i / 90, c = path.getPointAt(f), w = mix(.17, .13, f); for (let j = 0; j <= 8; j++) { const q = i * 9 + j; tp.setXYZ(q, c.x + (tp.getX(q) - c.x) * w, c.y + (tp.getY(q) - c.y) * w, c.z + (tp.getZ(q) - c.z) * w) } }
  mesh('antenna' + side, tube, M.antenna, a); mesh('club' + side, new T.SphereGeometry(.46, 28, 20), M.antenna, a, path.getPointAt(1).toArray())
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
    out.push([N['eye' + side], 'rotation', quat(p.lookY, p.lookX, 0)], [N['lid' + side], 'rotation', quat(-p.lid, 0, -m * p.brow, 'ZXY')], [N['socket' + side], 'scale', [mix(1, .5, p.shut), mix(1, .05, p.shut), mix(1, .3, p.shut)]], [N['arc' + side], 'scale', [1, 1 - 2 * p.joy, 1].map(v => v * mix(.01, 1, smooth(.5, 1, p.shut)))], [N['ant' + side], 'rotation', quat((m < 0 ? p.antL : p.antR) * .5, 0, -m * (m < 0 ? p.antL : p.antR))])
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
await new NodeIO().registerExtensions([KHRMaterialsSheen, KHRMaterialsSpecular, KHRMeshQuantization]).write('dist/butterfly.glb', doc)
console.log('butterfly.glb', (fs.statSync('dist/butterfly.glb').size / 1024).toFixed(0), 'KB')
