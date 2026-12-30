# Beach pistol

A stylized pistol lands on a sunset beach, floats apart, snaps back together on the beat of your
music, and dissolves into glowing sand. A seamless 18-beat loop in the browser, built with
Three.js. There is also a small desktop window for it.

<img src="public/still.jpg" width="640" alt="The assembled pistol over a sunset beach with green mountains">

The pistol is a fictional shape made of five display parts. It is not a model of a real one.

## Music

Paste a link to an audio file, or choose a file from your device. Files stay on your device.

- The link must start with `https://` and lead straight to the audio, such as an `.mp3`.
- YouTube and Spotify links do not work.
- Some sites do not let the page look at the sound. The song still plays; press **Tap tempo** in
  time with it and the scene follows your taps.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

## Desktop window

```
npm install
npm run build
pip install -r desktop/requirements.txt
python desktop/app.py
```

## Development

```
npm test                              # timing, tempo, links and player
npm run e2e                           # the real page, in installed Microsoft Edge
python -m unittest discover desktop
npm run paint                         # repaint public/panorama.webp after changing tools/paint-sky.ts
```

Add `?beat=8` to the address to hold the loop on one beat. Beats 0 to 18 are described in
`src/timeline.ts`.

## Credits

The idea of an object that lands, opens, dissolves into grains and re-forms in a seamless loop
comes from [ice-flower](https://github.com/koinoxlovesentropy/ice-flower) (MIT). The code here is
new. Fonts: Saira and Saira Stencil One, under the SIL Open Font License (`public/fonts`).
