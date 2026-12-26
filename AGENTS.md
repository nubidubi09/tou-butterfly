# ToU butterfly: handoff

A 3D butterfly mascot in Tomorrow University purple, made for webpages, a bit like Duolingo's owl. `README.md` explains how to use it; this file is for whoever works on it next. It gets published with the repo, so keep private things out.

## State (26 Dec 2026)

- Done and public: https://github.com/nubidubi09/tou-butterfly (MIT). Tests pass.
- Current look: minimal cartoon. Smooth short body, big lavender head, plain dark oval eyes with one small shine, matte wings with a dark border, one row of dots and a few thin veins.
- Eight animations: `idle`, `flap`, `sad`, `sleep` keep going; `spin`, `celebrate`, `flyIn`, `flyOut` play once. It also follows the cursor and reacts to a click.
- Nothing is half finished.

## What Ben decided

- Look: wings from a real butterfly, simplified. Eyes only, no mouth. Minimal and cartoony, but high quality.
- Use: any webpage, as one script and one tag.
- Movement: based on how real butterflies fly and rest. The research behind each animation is at the top of `src/motion.mjs`, the sources are in `README.md`.
- License: MIT.

Tried and rejected, don't bring back:

- Wings in the exact logo shape on a body of simple shapes, with white goggle eyes and a striped tail: "a child made it", creepy.
- Fur: "looks a bit weird". The realistic look itself went down well; it is the first commit of this folder.
- Big sparkly eyes with a purple glow and lashes: too cute all the time.

## Files

- `src/motion.mjs`: every animation as a function from time to a pose. Start here to change movement or add an animation (add it to `CLIPS`; the demo buttons in `index.html` and the table in `README.md` are by hand).
- `src/model.mjs`: builds `dist/butterfly.glb`. Body (`profile`), head (`N.head`), eyes (`EYE`, `OVAL`, `eyes`), colours (`M`), bones, animations.
- `src/element.js`: the `<tou-butterfly>` tag: lights, camera, cursor, click, playing animations.
- `src/wings.py`: draws `src/wings/color.png` and `outline.json`. Needed only to change the wings' shape, colours, dots or veins.
- `dist/`: built files, committed on purpose, because the README's link loads `dist/tou-butterfly.js` straight from GitHub.

## Work on it

```bash
npm install
npm run build
npm test
python3 -m http.server 8931 --bind 127.0.0.1
```

Then open http://127.0.0.1:8931. Opening `index.html` directly works too.

`npm test` checks the model and that animations don't jump, not how it looks. After a visual change, look at it: all eight animations, up close, small, and on the dark background. To freeze one moment, in the browser console:

```js
const b = document.querySelector('tou-butterfly')
b.renderer.setAnimationLoop(null); b.mixer.stopAllAction()
const a = b.actions.sad; a.reset().play(); a.setEffectiveWeight(1); b.current = a; a.time = 1; b.draw(0)
```

To redraw the wings, download the [museum photo](https://medialib.naturalis.nl/file/id/RMNH.INS.1104006_Morpho/format/master) (not in the repo), then `python3 src/wings.py photo.jpg` and build. Needs numpy, scipy and Pillow.

`preview.webp` in the README is a recording, so it does not update by itself. After changing the look, record it again: 126 frames of 480 px at 25 per second, transparent, idle then celebrate.

## Good to know

- The brand purple is #4013b1, rgb(64, 19, 177). Lights brighten the wings, so their material is toned down (`#c4c4c4`) until they show the right purple on screen (last measured 66, 3, 184). Measure again after touching the lights or the wing material.
- Keep the wings fully matte. Any shine shows the studio light as blocky patches in the middle of a flap.
- Closed eyes are not eyelids: the eyeball sinks into the head and a curved line appears (`shut`, and `joy` flips the curve). Eyelids are only used for the sad look.
- The wings fold away from the viewer, so the face always stays visible.

## Publish

This folder lives inside a bigger private repo. Never push that repo to the public one. Publish only this folder, from the private repo's root, after Ben's OK:

```bash
git subtree split -P tou-butterfly -b tou-butterfly-public
git push https://github.com/nubidubi09/tou-butterfly.git tou-butterfly-public:main
git branch -D tou-butterfly-public
```

The jsDelivr link can take up to a day to show a new version.

## Open

- Not tested on a real phone or in Safari.
- On very dark pages the dark wing border almost disappears; a lighter edge would fix it.
- `dist/tou-butterfly.js` is 2.2 MB, about 70% of it the model packed as text. Could be smaller for slow phones.
- Tomorrow University hasn't approved it as an official mascot. The README says it isn't one.
