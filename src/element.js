// <tou-butterfly></tou-butterfly>: the whole mascot in one tag. element.play('spin') runs an animation.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { CLIPS } from './motion.mjs'
import glb from '../dist/butterfly.glb'

const still = matchMedia('(prefers-reduced-motion: reduce)')

class TouButterfly extends HTMLElement {
  mood = 'idle'
  look = new T.Vector2()
  aim = new T.Vector2()

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:block;aspect-ratio:1;cursor:pointer;-webkit-tap-highlight-color:transparent}canvas{display:block;width:100%;height:100%}</style><slot></slot>'
  }

  async connectedCallback() {
    if (this.renderer) return this.watch()
    if (!this.hasAttribute('role')) { this.setAttribute('role', 'img'); this.setAttribute('aria-label', 'Purple butterfly') }
    let renderer
    try { renderer = this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true }) } catch { return } // no WebGL: whatever is inside the tag stays visible
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.toneMapping = T.NeutralToneMapping // keeps brand colours true
    this.scene = new T.Scene()
    const pmrem = new T.PMREMGenerator(renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture
    this.scene.environmentIntensity = .55
    pmrem.dispose()
    const key = new T.DirectionalLight('#ffffff', 1.6), rim = new T.DirectionalLight('#bca4f9', 3)
    key.position.set(-2, 3, 5); rim.position.set(3, 2, -4)
    this.scene.add(key, rim, new T.HemisphereLight('#ffffff', '#916cef', .9)) // violet bounce light keeps shadows from going grey
    this.camera = new T.PerspectiveCamera(28, 1, .1, 50)
    this.camera.position.z = 6.2

    const { scene: model, animations } = await new GLTFLoader().parseAsync(glb.slice().buffer, '')
    model.traverse(o => { o.frustumCulled = false }) // the wings bend outside their resting bounds
    this.stage = new T.Group().add(model)
    this.scene.add(this.stage)
    this.parts = ['head', 'eyeL', 'eyeR'].map(n => model.getObjectByName(n))
    this.mixer = new T.AnimationMixer(model)
    this.actions = Object.fromEntries(animations.map(clip => {
      const action = this.mixer.clipAction(clip)
      if (!CLIPS[clip.name][2]) { action.setLoop(T.LoopOnce); action.clampWhenFinished = true }
      return [clip.name, action]
    }))
    this.mixer.addEventListener('finished', ({ action }) => { if (action === this.current && action !== this.actions.flyOut) this.play(this.mood) })
    this.addEventListener('click', () => this.play(this.current === this.actions.flyOut ? 'flyIn' : Math.random() < .5 ? 'spin' : 'celebrate'))
    this.shadowRoot.querySelector('slot').replaceWith(renderer.domElement)
    this.play(still.matches ? 'idle' : 'flyIn')
    this.watch()
    this.dispatchEvent(new Event('ready'))
  }

  /** idle, flap, sad and sleep keep going; spin, celebrate, flyIn and flyOut play once. */
  play(name) {
    const next = this.actions?.[name]
    if (!next) throw new Error(`Unknown or not loaded yet: "${name}". Use one of ${Object.keys(CLIPS).join(', ')} after the "ready" event.`)
    if (CLIPS[name][2]) this.mood = name
    else if (name !== 'flyOut') this.mood = 'idle'
    if (next === this.current && CLIPS[name][2]) return
    const from = this.current
    next.reset().play()
    if (from && from !== next) name === 'flyIn' || still.matches ? from.stop() : next.crossFadeFrom(from, .3)
    this.current = next
    if (still.matches) { next.time = CLIPS[name][2] ? 0 : next.getClip().duration; this.draw(0) }
  }

  watch() {
    this.size = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = this
      if (!w || !h) return
      this.renderer.setSize(w, h, false)
      this.camera.aspect = w / h
      this.camera.fov = w < h ? 2 * Math.atan(Math.tan(14 * Math.PI / 180) * h / w) * 180 / Math.PI : 28 // always fits the narrow side
      this.camera.updateProjectionMatrix()
      this.draw(0)
    })
    this.size.observe(this)
    this.seen = new IntersectionObserver(([e]) => { this.clock = 0; this.renderer.setAnimationLoop(e.isIntersecting && !still.matches ? t => { this.draw(Math.min((t - (this.clock || t)) / 1000, .1)); this.clock = t } : null) })
    this.seen.observe(this)
    this.onMove = e => { const r = this.getBoundingClientRect(), f = v => Math.max(-1, Math.min(1, v)); this.aim.set(f((e.clientX - r.left - r.width / 2) / r.width), f((e.clientY - r.top - r.height / 2) / r.height)) }
    this.onLeave = () => this.aim.set(0, 0)
    addEventListener('pointermove', this.onMove)
    document.documentElement.addEventListener('pointerleave', this.onLeave)
  }

  disconnectedCallback() {
    this.size?.disconnect(); this.seen?.disconnect(); this.renderer?.setAnimationLoop(null)
    removeEventListener('pointermove', this.onMove)
    document.documentElement.removeEventListener('pointerleave', this.onLeave)
  }

  draw(dt) {
    this.mixer.update(dt)
    const awake = this.current === this.actions.sleep ? 0 : 1
    this.look.lerp({ x: this.aim.x * awake, y: this.aim.y * awake }, 1 - Math.exp(-dt * 7))
    const { x, y } = this.look, [head, ...eyes] = this.parts
    // on top of the animation, which sets these again on the next frame
    this.stage.rotation.set(y * .16, x * .28, 0)
    const base = [head, ...eyes].map(o => o.quaternion.clone())
    head.rotateY(x * .12); head.rotateX(y * .12)
    for (const eye of eyes) { eye.rotateY(x * .4); eye.rotateX(y * .35) }
    this.renderer.render(this.scene, this.camera)
    ;[head, ...eyes].forEach((o, i) => o.quaternion.copy(base[i]))
  }
}
customElements.define('tou-butterfly', TouButterfly)
