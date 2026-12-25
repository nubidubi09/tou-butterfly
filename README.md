<p align="center"><img src="preview.webp" width="420" alt="Purple cartoon butterfly flapping its wings, then jumping and twirling with a happy face"></p>

# ToU butterfly

A 3D butterfly mascot in Tomorrow University purple. It flies, spins, celebrates, gets sad, falls asleep and looks at your cursor.
One script and one tag put it on any webpage.

**Try it:** download this repo and open `index.html`.

## Put it on your page

```html
<script src="https://cdn.jsdelivr.net/gh/nubidubi09/tou-butterfly@main/dist/tou-butterfly.js"></script>
<tou-butterfly style="width: 400px"></tou-butterfly>
```

For a real site, copy `dist/tou-butterfly.js` (2.2 MB) to your own server instead.

## Make it do things

```js
const butterfly = document.querySelector('tou-butterfly')
butterfly.addEventListener('ready', () => butterfly.play('celebrate'))
```

| Animation | What it does | |
| --- | --- | --- |
| `idle` | slowly opens and closes its wings, looks around, blinks | keeps going |
| `flap` | flies: a burst of wing beats, then a short glide | keeps going |
| `sad` | drooping wings and antennae | keeps going |
| `sleep` | wings closed over its back, eyes shut | keeps going |
| `spin` | two quick twirls | once |
| `celebrate` | a happy jump with a turn | once |
| `flyIn` | arrives on a weaving path and lands (also plays on load) | once |
| `flyOut` | shivers to warm up, then takes off | once |

It also reacts to a click, stops drawing when it's off screen, and stands still for people who turned animations off.

## Use it in other 3D tools

`dist/butterfly.glb` is the model with its skeleton and all eight animations, for Blender, Unity, three.js and so on.

## How it moves

The movement follows how real butterflies fly and rest:

- The wings clap together behind the back and trail softly ([Lund University](https://www.lunduniversity.lu.se/article/butterfly-wing-clap-explains-mystery-flight)).
- It flaps in bursts and glides in between, like Morpho butterflies ([Le Roy et al. 2021](https://www.biorxiv.org/content/10.1101/2021.03.22.436469.full.pdf)).
- Real ones beat their wings about 11 times a second ([Dudley 1990](https://cob.silverchair.com/jeb/article-pdf/150/1/37/2640156/jexbio_150_1_37.pdf)). On a screen that only flickers, so this one does about 5.
- It rests with its wings closed ([AMNH](https://www.amnh.org/exhibitions/butterflies/butterfly-faq)).

## Change it

```bash
npm install
npm run build
npm test
```

- `src/motion.mjs`: the animations
- `src/model.mjs`: body, eyes, colours and skeleton
- `src/element.js`: the `<tou-butterfly>` tag, lights and camera
- `src/wings.py`: draws the wings; only needed to change their shape, colours or dots

## Credits

The wing shape is smoothed from a real Morpho, specimen RMNH.INS.1104006 at the Naturalis Biodiversity Center (public domain, CC0).
Built by [nubidubi09](https://github.com/nubidubi09) with Claude. Rendered with [three.js](https://threejs.org).

This is a personal project, not an official Tomorrow University logo or mascot.

## License

[MIT](LICENSE): use it, change it, share it, just keep the copyright notice. It covers this project only, not Tomorrow University's name or logo.
