// Every animation is a function of time that returns a pose. Angles in radians; lengths in model units (a wing pair is about 54 tall).
//
// What real butterflies do, and where it is used here:
// - Beats are deep (about 100 degrees), start with the wings clapping together behind the back, and the soft wings cup and trail: beat()
// - The body bobs up on each downstroke and pitches with the wings while the abdomen swings the other way: beat()
// - Morphos flap in bursts and glide in between with the wings in a shallow V, on a weaving path: flap(), flyIn()
// - At rest they slowly open and close the wings and feel around with the antennae: idle()
// - They shiver to warm up before take-off: flyOut(). They sleep with the wings shut over the back: sleep()
// Real cruising is about 11 beats a second, which is only a flicker on a screen, so this one beats about 5 times.
const { sin, cos, PI, max, min, exp } = Math, TAU = PI * 2
const ease = (a, b, t) => { const k = max(0, min(1, (t - a) / (b - a))); return k * k * k * (k * (k * 6 - 15) + 10) }
const bump = (a, b, c, d, t) => ease(a, b, t) * (1 - ease(c, d, t))
const blink = (t, at) => bump(at, at + .09, at + .11, at + .26, t)
const mix = (a, b, k) => a + (b - a) * k

// fold: 0 flat, 1.5 shut behind the back. hind: the same for the hindwings. bend: tips trailing. sweep: forewings lowered over the hindwings.
// lid: height of the upper lid edge (1.5 is tucked away, .4 is half shut). brow: lids tilted, sad when positive. shut: 1 is closed. joy: closed eyes curve up like a smile.
const REST = { x: 0, y: 0, z: 0, s: 1, pitch: 0, roll: -.2, spin: 0, fold: .3, hind: .34, bend: .04, sweep: 0, nod: 0, turn: 0, tip: 0, lid: 1.5, brow: 0, shut: 0, joy: 0, lookX: 0, lookY: 0, antL: 0, antR: 0, tail: 0 }
const pose = p => ({ ...REST, ...p })

/** One moment of beating flight: phase 0 is the clap behind the back, then down, then up again. power 0..1 fades it into a glide. */
function beat(phase, power, glide = .22) {
  const p = phase - .22 * sin(phase), at = q => mix(glide, .56 + .88 * cos(q), power) // the downstroke is a little quicker
  return { fold: at(p), hind: at(p - .4) + .05, bend: mix(.05, .25 * sin(p), power), y: -1.5 * sin(p) * power, pitch: .1 * cos(p + .5) * power, tail: -.22 * cos(p) * power, antL: .06 * sin(p) * power, antR: .06 * sin(p) * power }
}
const probe = t => ({ antL: .13 * sin(TAU * t / 2) + .07 * sin(TAU * t * 3 / 8), antR: .13 * sin(TAU * t / 2 + 2.6) + .07 * sin(TAU * t * 3 / 8 + 1) }) // fits the 8 s idle loop
const add = (a, b) => { const o = { ...a }; for (const k in b) o[k] = (o[k] ?? 0) + b[k]; return o }

function idle(t) {
  const flutter = bump(5.1, 5.4, 5.9, 6.4, t), b = beat(TAU * (t - 5.1) * 5, flutter), open = .34 - .3 * cos(TAU * t / 4)
  const look = bump(1.1, 1.4, 2.6, 2.9, t) - bump(3.4, 3.7, 4.7, 5, t)
  return pose(add({
    fold: mix(open, b.fold, flutter), hind: mix(open * .9 + .05, b.hind, flutter), bend: mix(.05 + .06 * sin(TAU * t / 4), b.bend, flutter),
    y: b.y + 1.1 * sin(TAU * t / 4) + 2.2 * flutter, pitch: b.pitch + .03 * sin(TAU * t / 4), tail: b.tail + .05 * sin(TAU * t / 4 + 1),
    roll: -.2 + .04 * sin(TAU * t / 8), spin: .1 * sin(TAU * t / 8), turn: .2 * look, tip: .1 * look, lookX: .35 * look,
    shut: blink(t, 1.05) + blink(t, 3.35) + blink(t, 6.7) + blink(t, 7),
  }, probe(t)))
}

function flap(t) {
  const power = 1 - bump(1.2, 1.4, 1.75, 2, t), b = beat(TAU * t * 5, power)
  return pose({ ...b, y: b.y + 2.5 * sin(TAU * t / 2 - .6), x: 2.6 * sin(TAU * t / 2), roll: -.2 - .1 * cos(TAU * t / 2), spin: .3 * sin(TAU * t / 2 + .7), pitch: b.pitch + .1 })
}

function spin(t) {
  const up = bump(.2, .7, 1.1, 1.75, t), power = bump(.15, .35, .5, .8, t) + bump(1.15, 1.35, 1.5, 1.9, t), b = beat(TAU * (t - .15) * 5, min(1, power), .3)
  const ring = t > 1.45 ? exp(-(t - 1.45) * 5) * sin((t - 1.45) * 11) * ease(2.2, 1.9, t) : 0
  return pose({
    ...b, fold: b.fold + .25 * up * (1 - power), hind: b.hind + .25 * up * (1 - power), y: b.y + 5 * up - 2 * bump(0, .15, .18, .4, t),
    spin: -.4 * bump(0, .25, .25, .5, t) + 2 * TAU * ease(.2, 1.5, t) + .25 * ring, roll: -.2 + .2 * up, joy: 1, shut: bump(.25, .4, 1.7, 1.9, t), antL: -.25 * up, antR: -.25 * up, tail: b.tail + .15 * up,
  })
}

function celebrate(t) {
  const on = bump(.1, .3, 2, 2.6, t), air = bump(.3, .7, 1.7, 2.3, t), b = beat(TAU * (t - .1) * 5, on, .3)
  return pose({
    ...b, y: b.y - 3 * bump(0, .2, .2, .45, t) + 5 * air, x: 4 * sin(TAU * (t - .3) / 1) * air * bump(.3, .5, 1.6, 2, t), spin: TAU * ease(.8, 1.5, t),
    roll: -.2 + on * (.2 - .22 * sin(TAU * (t - .3) / 1)), nod: -.12 * air, joy: 1, shut: bump(.2, .35, 2.1, 2.3, t), antL: .2 * on * sin(TAU * t * 2.5), antR: -.2 * on * sin(TAU * t * 2.5),
  })
}

function flyIn(t) {
  const far = 1 - ease(0, 2.3, t), power = (1 - ease(2.2, 2.9, t)) * (1 - .9 * bump(.95, 1.1, 1.35, 1.5, t)), b = beat(TAU * t * 5, power, .3), flare = bump(1.7, 2.1, 2.2, 2.8, t)
  return pose({
    ...b, x: -30 * far + 9 * sin(PI * 2.4 * far) * far, y: b.y - 13 * far + 9 * sin(PI * 3 * far) * far + 1.2 * flare, z: -95 * far, s: max(.001, ease(0, .6, t)),
    spin: 1 * far - .5 * sin(PI * 2 * far) * far, roll: -.2 - .55 * sin(PI * 2.4 * far) * far, pitch: b.pitch + .35 * far - .22 * flare, joy: 1, shut: bump(2.2, 2.35, 2.75, 2.9, t), tail: b.tail + .2 * flare,
  })
}

function flyOut(t) {
  const shiver = bump(0, .25, .55, .7, t), k = ease(.75, 2.6, t), power = ease(.6, .8, t), b = beat(TAU * (t - .7) * 5, power, .3)
  return pose({
    ...b, fold: b.fold + shiver * (.9 + .09 * sin(TAU * t * 14)), hind: b.hind + shiver * (.88 + .09 * sin(TAU * t * 14 - .5)), x: 30 * k * k + 7 * sin(PI * 2 * k) * k, y: b.y - 2.5 * bump(.3, .65, .7, .95, t) + 24 * k, z: -110 * k,
    s: max(.001, 1 - ease(2.05, 2.6, t)), spin: .9 * ease(.7, 1.5, t), roll: -.2 - .3 * sin(PI * 2 * k), pitch: b.pitch + .15 * k,
  })
}

const sad = t => pose({
  fold: .62 + .05 * sin(TAU * t / 5), hind: .74 + .05 * sin(TAU * t / 5 - .5), bend: .16, sweep: .3, y: -3 + .5 * sin(TAU * t / 5), roll: -.06, nod: .3, tip: .1, turn: -.1, lookY: .3, lookX: -.1,
  lid: .42, shut: blink(t, 3), brow: .42, antL: .55 + .03 * sin(TAU * t / 5), antR: .6, tail: .12,
})

// seen from the side, as they roost, so the closed wings show
const sleep = t => pose({
  fold: 1.44 + .035 * sin(TAU * t / 5), hind: 1.46 + .03 * sin(TAU * t / 5 - .4), bend: -.02, sweep: .34, spin: -1.02, y: -1 + .6 * sin(TAU * t / 5), roll: -.1, pitch: .06, nod: .2 + .04 * sin(TAU * t / 5), tip: .06,
  shut: 1, antL: .3 + .03 * sin(TAU * t / 5), antR: .36, tail: .08 + .03 * sin(TAU * t / 5),
})

/** name: [pose function, seconds, loops, frames per second] */
export const CLIPS = { idle: [idle, 8, true, 40], flap: [flap, 2, true, 60], spin: [spin, 2.2, false, 60], celebrate: [celebrate, 2.6, false, 60], flyIn: [flyIn, 3.1, false, 60], flyOut: [flyOut, 2.6, false, 60], sad: [sad, 5, true, 20], sleep: [sleep, 5, true, 20] }
