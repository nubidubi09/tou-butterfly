# ToU butterfly

A 3D mascot for Tomorrow University: clean cartoon wings in ToU purple (#4013b1), a smooth little body and eyes that blink.
Open `index.html` to try it.

## Put it on a webpage

Copy `dist/tou-butterfly.js` to the site, then:

```html
<script src="tou-butterfly.js"></script>
<tou-butterfly style="width: 400px"></tou-butterfly>
```

```js
document.querySelector('tou-butterfly').play('celebrate')
```

- Play once: `spin`, `celebrate`, `flyIn`, `flyOut`
- Keep going: `idle`, `flap`, `sad`, `sleep`
- It fires a `ready` event once it has loaded; call `play` after that.
- It follows the cursor, reacts to a click, stops when off screen, and stands still for people who turned animations off.

`dist/butterfly.glb` is the same model with all animations for Blender, Unity, Spline and so on.

## Change it

`npm install`, then `npm run build` and `npm test`.

- `src/motion.mjs`: how it moves, with the real butterfly behaviour behind each animation
- `src/model.mjs`: body, eyes, colours and skeleton
- `src/wings.py`: draws the wings (only needed to change their shape, colours, dots or veins)

## Sources

- Wing shape: smoothed from Morpho specimen RMNH.INS.1104006, Naturalis Biodiversity Center, public domain (CC0)
- Movement: [Dudley 1990](https://cob.silverchair.com/jeb/article-pdf/150/1/37/2640156/jexbio_150_1_37.pdf) (beat depth and rate), [Lund University 2021](https://www.lunduniversity.lu.se/article/butterfly-wing-clap-explains-mystery-flight) (wing clap), [Le Roy et al. 2021](https://www.biorxiv.org/content/10.1101/2021.03.22.436469.full.pdf) (Morpho flap and glide), [AMNH](https://www.amnh.org/exhibitions/butterflies/butterfly-faq) (resting posture)

This is not the official logo, and the wing outline comes from a real butterfly, not the logo.

The earlier realistic version with photo wings and fur is in git: `git show 3a55be0`.
