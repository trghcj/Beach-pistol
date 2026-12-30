# Beach Pistol Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public website, and a desktop window showing the same site, where a stylized pistol assembles over a sunset beach in time with the visitor's music.

**Architecture:** Pure functions turn a loop position (0-18 beats) into one `Frame` of animation values; the Three.js scene only draws a `Frame`. The audio element's playback time drives the loop position. The UI talks to the player and never to the scene.

**Tech Stack:** Vite 8, TypeScript 7, Three.js 0.188, Vitest 5, Playwright 1.66 (installed Edge), Python with pywebview, Vercel.

**Spec:** `docs/superpowers/specs/2026-12-30-beach-pistol-design.md`

## Global Constraints

- Node `>=22.12`; `three` is the only runtime npm dependency.
- WebGL 2. Target 30 fps or better at 1080p on Intel Iris Xe at medium quality.
- Loop is 18 beats. Default 66 BPM. Detected and tapped tempo is folded into 50-100 BPM.
- Every animated value depends on loop position only; position 18 equals position 0.
- The pistol is fictional: five display parts, no brand markings, no working mechanism.
- The reference photo is never added to the repo or the site.
- Chosen files stay on the device. No server, database, accounts or tracking.
- Current Chrome, Edge, Safari, Firefox; desktop and phone. Touch targets 44 px or larger; text contrast 4.5:1.
- Adapted ice-flower code carries its MIT copyright notice.
- Commits go to `main` locally; the owner runs `git push`.

## Review Focus

1. An endless radio stream or huge file: the song plays, and analysis gives up at 50 MB or 15 s and offers tap tempo. (Task 4)
2. A second song added while the first is still loading: the last one wins and the first never starts. (Task 4)
3. A song reaching its end: it restarts from the start point and the scene moves by half a beat at most. (Tasks 2, 4)
4. A start point past the end of a short song: it is clamped, not silent. (Task 4)
5. A file name containing HTML: it appears as plain text. (Task 5)

## Files

| File | Responsibility |
|---|---|
| `src/timeline.ts` | Loop position to `Frame` |
| `src/clock.ts` | Song time to loop position |
| `src/tempo.ts` | Samples to tempo; tap tempo |
| `src/link.ts` | Link validation |
| `src/player.ts` | Audio loading, playback, analysis |
| `src/ui.ts`, `src/style.css`, `index.html` | Music bar and messages |
| `src/quality.ts` | Quality levels and automatic choice |
| `src/scene/{index,sky,mountains,sea,beach,pistol,grains}.ts` | Drawing |
| `src/main.ts` | Wires everything together |
| `desktop/app.py` | pywebview window |
| `tests/`, `e2e/` | Vitest; Playwright |

---

### Task 1: Project and timeline

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`, `src/main.ts`, `src/timeline.ts`; Test `tests/timeline.test.ts`

**Interfaces - Produces:**

```ts
export const LOOP_BEATS = 18;
export type Vec3 = [number, number, number];
export type PartName = 'slide' | 'barrel' | 'spring' | 'frame' | 'magazine';
export interface Frame {
  pistol: { position: Vec3; rotation: Vec3 };  // rotation in radians
  parts: Record<PartName, Vec3>;               // offset from assembled place
  dissolve: number;  // 0 solid, 1 all sand
  splash: number;    // impact sand, 0-1
  wave: number;      // gold wave, 0 none, else 0-1 along the shore
  sky: number;       // 0 calm, 1 bright
  canopy: number;    // canopy light, 0-1
  camera: { azimuth: number; elevation: number; distance: number };
}
export function frameAt(beat: number): Frame;  // wraps any number into 0-18
```

- [ ] **Step 1:** `npm init`, then `npm i three` and `npm i -D vite vitest typescript @types/three @playwright/test`. Scripts: `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`), `e2e` (`playwright test`). Vite `base: './'`, so the desktop app can open the build. Ignore `node_modules`, `dist`, `.venv`, `.vercel`, `test-results`.
- [ ] **Step 2: Write the failing tests**

```ts
const dist = (v: Vec3) => Math.hypot(...v);
test('seam: just before 18 matches 0', () => {
  const a = flatten(frameAt(17.9999)), b = flatten(frameAt(0));
  a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(0.01));
});
test('nothing jumps anywhere in the loop', () => {
  for (let b = 0; b < 18; b += 0.01) {
    const p = flatten(frameAt(b)), q = flatten(frameAt(b + 0.01));
    p.forEach((v, i) => expect(Math.abs(q[i] - v)).toBeLessThan(0.15));
  }
});
test('parts are apart at 3 and snap home on their beats', () => {
  for (const p of ['slide', 'barrel', 'spring', 'magazine'] as const) expect(dist(frameAt(3).parts[p])).toBeGreaterThan(0.3);
  const f4 = frameAt(4).parts;            // barrel and spring now ride with the slide
  expect(f4.barrel).toEqual(f4.slide); expect(f4.spring).toEqual(f4.slide);
  expect(dist(frameAt(6).parts.slide)).toBeCloseTo(0, 5);
  expect(dist(frameAt(8).parts.magazine)).toBeCloseTo(0, 5);
});
test('beat events', () => {
  expect(frameAt(3.9).wave).toBe(0);   expect(frameAt(4.5).wave).toBeGreaterThan(0);
  expect(frameAt(5.9).sky).toBe(0);    expect(frameAt(7).sky).toBeGreaterThan(0.8);
  expect(frameAt(7.9).canopy).toBe(0); expect(frameAt(8.5).canopy).toBeGreaterThan(0.8);
  expect(frameAt(9).dissolve).toBe(0); expect(frameAt(13).dissolve).toBeGreaterThan(0.6);
  expect(frameAt(16).dissolve).toBeCloseTo(0, 5);
});
```

  `flatten` is a test helper that lists every number in a `Frame` in a fixed order.
- [ ] **Step 3:** `npm test`. Expected: FAIL, `frameAt` missing.
- [ ] **Step 4:** Implement `frameAt` with smoothstep keys. Camera azimuth uses only whole sine periods per loop.
- [ ] **Step 5:** `npm test` and `npm run build`. Expected: both pass.
- [ ] **Step 6:** Commit `feat: add project and loop timeline`.

### Task 2: Tempo and clock

**Files:** Create `src/tempo.ts`, `src/clock.ts`; Test `tests/tempo.test.ts`, `tests/clock.test.ts`

**Interfaces - Produces:**

```ts
export interface Tempo { bpm: number; offset: number }  // offset: seconds of one beat
export function foldBpm(bpm: number): number;           // into [50, 100)
export function detectTempo(samples: Float32Array, rate: number): Tempo | null;
export class TapTempo { tap(seconds: number): Tempo | null }
export function positionAt(songTime: number, tempo: Tempo): number;       // beats, not wrapped
export function realign(previous: number, next: number): number;          // whole beats to add
```

- [ ] **Step 1: Write the failing tests**

```ts
test.each([[120, 60], [66, 66], [48, 96], [100, 50], [174, 87]])('fold %i', (a, b) => expect(foldBpm(a)).toBe(b));
test.each([66, 90, 128])('finds a %i BPM click track', (bpm) => {
  const t = detectTempo(clicks({ bpm, offset: 0.25, seconds: 30, rate: 22050 }), 22050)!;
  expect(Math.abs(t.bpm - foldBpm(bpm))).toBeLessThan(0.5);
  const beat = 60 / bpm, err = (((t.offset - 0.25) % beat) + beat) % beat;
  expect(Math.min(err, beat - err)).toBeLessThan(0.04);
});
test('silence and steady noise have no tempo', () => {
  expect(detectTempo(new Float32Array(22050 * 20), 22050)).toBeNull();
  expect(detectTempo(noise(22050 * 20), 22050)).toBeNull();
});
test('tap tempo needs four taps and restarts after 2 s', () => {
  const t = new TapTempo();
  expect([0, 0.8, 1.6].map((s) => t.tap(s))).toEqual([null, null, null]);
  expect(t.tap(2.4)!.bpm).toBeCloseTo(75); expect(t.tap(9)).toBeNull();
});
test('clock', () => {
  expect(positionAt(2.25, { bpm: 60, offset: 0.25 })).toBeCloseTo(2);
  const add = realign(130.2, 0.1); expect(Number.isInteger(add)).toBe(true);
  expect(Math.abs(0.1 + add - 130.2)).toBeLessThanOrEqual(0.5);
});
```

- [ ] **Step 2:** `npm test`. Expected: FAIL, modules missing.
- [ ] **Step 3:** Implement. `detectTempo`: energy rises in about 10 ms hops, over at most the first 90 s; autocorrelate for 50-200 BPM; refine the peak by parabola; return null when the peak is under a fixed share of zero-lag energy; pick the offset whose beat comb collects the most rise. Tapped `offset` is the last tap's time.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: add tempo detection and loop clock`.

### Task 3: The scene

**Files:** Create `src/scene/*.ts`, `src/quality.ts`; Modify `src/main.ts`; Test `tests/quality.test.ts`, `e2e/scene.spec.ts`, `playwright.config.ts`

**Interfaces:**
- Consumes: `Frame`, `PartName`, `frameAt`.
- Produces:

```ts
export type Quality = 'low' | 'medium' | 'high';
export const SETTINGS: Record<Quality, { pixelRatio: number; grains: number; reflections: boolean }>;
export function nextQuality(now: Quality, averageFps: number): Quality;  // under 28 steps down; never up by itself
export function createScene(canvas: HTMLCanvasElement, quality: Quality): {
  draw(frame: Frame, seconds: number): void; resize(w: number, h: number): void;
  setQuality(q: Quality): void; dispose(): void };
```

  Settings: low 0.6 / 20000 / off; medium 1 / 80000 / on; high up to 2 / 250000 / on.
  Address `?beat=8` freezes the loop there, for screenshots and checks.

- [ ] **Step 1:** Write failing tests: `nextQuality('high', 20)` is `'medium'`, `('low', 10)` is `'low'`, `('medium', 60)` is `'medium'`. In Playwright (`channel: 'msedge'`, preview server), for beats 0, 3, 8, 13 at 1440x900 and 390x844: no console errors, canvas not one flat color, screenshot saved to `test-results/`.
- [ ] **Step 2:** `npm test; npm run e2e`. Expected: FAIL.
- [ ] **Step 3: Backdrop.** Sky dome shader (blue to peach, violet clouds lit from below, low sun right, `sky` brightens it); ridged-noise terrain, green and steep at left, bluer with distance, falling into the sea at right; smooth sea with gold sun streak; sand with footprints in a generated normal map; diagonal shoreline with soft foam and the gold `wave`; instanced trees; white canopy lit by `canopy`.
- [ ] **Step 4: Pistol.** Five extruded, beveled parts from the concept outlines, plus sights, grip texture and edge wear; olive and gunmetal physical materials lit from a sky environment map. `parts` moves them.
- [ ] **Step 5: Sand.** Points sampled on the part surfaces. `dissolve` moves them through a swirl and back; solid parts erode with the same per-point threshold. `splash` throws impact sand.
- [ ] **Step 6: Framing.** Landscape fills the screen; portrait moves the camera so the whole pistol, even floating apart, stays in view.
- [ ] **Step 7:** Run both suites (PASS), then open all eight screenshots and compare them with the concept and the owner's photo; fix what differs in color, layout or shape.
- [ ] **Step 8:** Measure real fps in a visible Edge window at 1920x1080, medium, on Iris Xe, over one full loop. Expected: 30 or better; otherwise reduce shader cost and measure again. Record the number in the commit message.
- [ ] **Step 9:** Commit `feat: add beach, pistol and sand scene`.

### Task 4: Player

**Files:** Create `src/link.ts`, `src/player.ts`; Test `tests/link.test.ts`, `tests/player.test.ts`

**Interfaces:**
- Consumes: `Tempo`, `detectTempo`, `realign`, `positionAt`.
- Produces:

```ts
export type LinkCheck = { ok: true; url: string; name: string } | { ok: false; reason: 'invalid' | 'insecure' };
export function checkLink(text: string): LinkCheck;
export type TempoState = 'none' | 'finding' | 'found' | 'blocked' | 'unclear' | 'tapped';
export interface PlayerState { name: string | null; playing: boolean; loadError: boolean; tempo: Tempo; tempoState: TempoState; start: number; volume: number; duration: number }
export class Player {
  constructor(audio: HTMLAudioElement, analyse: (source: string | File, signal: AbortSignal) => Promise<Tempo | null | 'blocked'>);
  readonly state: PlayerState; onChange: () => void;
  load(source: { url: string; name: string } | File): Promise<void>;
  toggle(): Promise<void>; setStart(s: number): void; setVolume(v: number): void; tap(): void;
  position(now: number): number;  // loop beats; silent clock at 66 BPM with no song
}
export function analyseAudio(source: string | File, signal: AbortSignal): Promise<Tempo | null | 'blocked'>;
```

- [ ] **Step 1:** Write failing link tests: `https://a.com/x/my%20song.mp3?k=1` is ok with name `my song.mp3`; `http://a.com/a.mp3` is `insecure`; `hello`, an empty string and `javascript:alert(1)` are `invalid`; an https link with no extension is ok, since the audio element decides.
- [ ] **Step 2:** Write failing player tests with a fake audio element: analysis `'blocked'` leaves the song playable with `tempoState` `'blocked'` and 66 BPM; `null` gives `'unclear'`; an audio `error` event sets `loadError` and the position keeps advancing; a second `load` during the first keeps only the second's name and tempo; `ended` seeks to `start`, plays again, and the position moves by at most 0.5; `setStart(500)` with duration 30 gives `start` 29; four `tap`s give `'tapped'`; loading a new file revokes the previous object URL.
- [ ] **Step 3:** Write failing `analyseAudio` tests with a fake `fetch`: a rejected fetch gives `'blocked'`; a stream that never ends is cancelled at 50 MB or 15 s and gives `'blocked'`.
- [ ] **Step 4:** `npm test`. Expected: FAIL.
- [ ] **Step 5:** Implement. The audio element has no `crossorigin`, so blocked sites still play. `position` interpolates between audio time updates with `now`.
- [ ] **Step 6:** `npm test`. Expected: PASS. Commit `feat: add music player`.

### Task 5: Music bar and fallbacks

**Files:** Create `src/ui.ts`, `src/style.css`, `public/still.jpg` (our own beat 8 screenshot); Modify `index.html`, `src/main.ts`; Test `e2e/music.spec.ts`, `e2e/fixtures/click-90.wav` (generated)

**Interfaces:** Consumes `Player`, `checkLink`, `Quality`. Produces `createUi(root: HTMLElement, player: Player, onQuality: (q: Quality | 'auto') => void): void`.

Exact messages:

| Case | Text |
|---|---|
| Help | Use a link straight to an audio file, or choose one from your device. |
| Invalid | That doesn't look like a link. Paste the full address, starting with https:// |
| Insecure | This site can only play https links. Try the same link with https:// or choose a file. |
| Load error | That link didn't play. It may not be an audio file, or the site may not allow it. |
| Blocked | Playing. This site doesn't let us find the beat, so tap along with Tap tempo. |
| Unclear | We couldn't find a steady beat. Tap along with Tap tempo. |
| No WebGL 2 | Your browser can't show the 3D scene. Try an up-to-date Chrome, Edge, Safari or Firefox. |

- [ ] **Step 1:** Write failing browser tests: choosing `click-90.wav` shows its name and 90 BPM, Play advances the audio and Pause stops it; `hello` and an `http` link show their exact messages while the loop keeps moving; a file named `<img src=x onerror=alert(1)>.wav`, supplied as an in-memory upload, appears as literal text; the bar fades after 4 s of playback and returns on mouse move and on Tab; every control has a label and is at least 44 px high at 390x844; with reduced motion the loop holds at beat 8 until Play; with WebGL 2 disabled the still image and message appear.
- [ ] **Step 2:** `npm run e2e`. Expected: FAIL.
- [ ] **Step 3:** Implement the concept layout: a bar on wide screens, a bottom panel on phones, the 18-beat strip, a quality menu (Auto, Low, Medium, High). Names are set with `textContent`; messages sit in an `aria-live` region. Fonts are bundled in `public/fonts` with their licenses, so no outside requests are made.
- [ ] **Step 4:** `npm test; npm run e2e`. Expected: PASS. Look at screenshots at 1440x900 and 390x844.
- [ ] **Step 5:** Commit `feat: add music controls and fallbacks`.

### Task 6: Desktop app and README

**Files:** Create `desktop/app.py`, `desktop/requirements.txt` (`pywebview>=6.2`); Modify `README.md`; Test `desktop/test_app.py`

**Interfaces:** Produces `site_path(root: Path) -> Path`, raising `SystemExit` with `Build the site first: npm install, then npm run build` when `dist/index.html` is missing.

- [ ] **Step 1:** Write failing `unittest` tests for both outcomes of `site_path`, using a temporary folder.
- [ ] **Step 2:** `python -m unittest discover desktop`. Expected: FAIL.
- [ ] **Step 3:** Implement; import `webview` inside `main()` so tests run without it. Window title `Beach pistol`, 1280x800.
- [ ] **Step 4:** Tests PASS. The owner runs `pip install -r desktop/requirements.txt`; then open the app, choose a file and play it.
- [ ] **Step 5:** README: what it is, how to run the site and app, what links work, tests, and credit to ice-flower with its MIT notice if code was adapted.
- [ ] **Step 6:** Commit `feat: add desktop app and readme`.

### Task 7: Deploy

- [ ] **Step 1:** Full check: `npm run build; npm test; npm run e2e; python -m unittest discover desktop`. Then run the browser tests in Firefox and WebKit too (`npx playwright install firefox webkit`). Expected: all pass.
- [ ] **Step 2:** Search the build for the reference photo, personal details and outside addresses. Expected: none.
- [ ] **Step 3:** The owner runs `vercel login`. Then `vercel deploy --prod` from this folder.
- [ ] **Step 4:** Open the public address in a fresh signed-out browser at desktop and phone sizes, choose a file and play it. If it asks for a login, the owner turns off Deployment Protection for the project.
- [ ] **Step 5:** Add the address to the README, commit, and the owner runs `git push`.
