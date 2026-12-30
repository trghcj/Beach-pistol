# Beach pistol: design spec

Status: draft for review, 2026-12-30.

## Goal

A public website, and a desktop app showing the same thing, where a stylized
army-style pistol assembles over a tropical beach in time with music the
visitor chooses. Anyone with the link can use it, with no account or install.

Success means:

- A visitor can open the link, add a song and see the snaps land on its beat.
- The loop has no visible seam.
- It works on current Chrome, Edge, Safari and Firefox, on desktop and phone.
- It targets 30 fps or better at 1080p on Intel Iris Xe at the medium setting.

## Scene

Modeled on the owner's reference photo. The photo itself is not used in the
site; the scene is built in 3D to match its composition and color.

- **Mountains:** green and steep on the left, bluer with distance, running
  down into the sea on the right.
- **Sky:** soft blue overhead, peach at the horizon, violet clouds lit orange
  from below. Low sun on the right.
- **Sea:** smooth, long-exposure look, with a gold sun streak.
- **Beach:** warm sand with footprints on the left; the shoreline runs
  diagonally to the lower right. A row of trees and a white canopy sit behind.
- **Pistol:** fictional, matte olive and gunmetal with worn edges. Five
  simplified display parts: slide, barrel, spring, frame, magazine. No brand
  markings and no working mechanism.
- **Framing:** fills the screen in landscape; recomposed for portrait phones.

The result should be close to the photo in mood, color and layout. It will not
be indistinguishable from a photograph.

## Loop: 18 beats

| Beats | Event |
|---|---|
| 0-1 | Lands muzzle first in the sand; sand sprays up |
| 1-3 | Comes apart, one move per beat: magazine, slide, then barrel and spring |
| 4 | Barrel snaps into the slide; a gold wave runs along the shore |
| 5 | Spring snaps in |
| 6 | Slide locks onto the frame; the sky and clouds brighten |
| 7 | Magazine moves halfway in |
| 8 | Magazine clicks in; the canopy lights up |
| 8-11 | Camera glides around the finished pistol |
| 11-16 | Dissolves into glowing sand, which swirls and rebuilds it |
| 16-18 | Hangs in the air, then drops into beat 0 |

Each snap throws sparks and jolts the camera. On every beat a gold light climbs
the mountains.

The pistol, camera and light are functions of loop position (0 to 18) only, so
their state at 18 equals their state at 0. The sea, mist and clouds run on their
own clock, so a fast song does not speed them up.

## Music

- **Sources:** a direct http(s) audio link, or a file from the device. A chosen
  file is played locally and is never uploaded.
- **Controls:** play/pause, volume, start point, tap tempo. The bar fades while
  the visitor watches and returns on movement, touch or keyboard focus.
- **Tempo:** detected in the browser when the audio data is readable. It is
  halved or doubled into 66-132 BPM to set the loop speed.
- **Clock:** the loop follows the audio's own playback time so they cannot
  drift. With no music it runs silently at 66 BPM.

| Problem | Behavior |
|---|---|
| Invalid or unreachable link | Clear message; animation continues |
| Site blocks reading audio data | Song still plays; visitor taps the tempo |
| Tempo cannot be found | Keep 66 BPM; offer tap tempo |
| `http` link on the `https` site | Explain that the link must be https |
| WebGL 2 unavailable | Show a still image and a message |

## Structure

Vite, TypeScript and Three.js, in `beach-pistol/`. `ice-flower/` is untouched.

| Unit | Responsibility |
|---|---|
| `timeline` | Loop position to animation values; pure functions |
| `tempo` | Audio samples to BPM; tap tempo |
| `player` | Loads, plays and seeks audio; reports time and errors |
| `scene/*` | Sky, mountains, sea, beach, pistol, sand grains |
| `ui` | Music bar, messages, quality setting |
| `desktop/app.py` | Opens the built site in a `pywebview` window |

Quality is low, medium or high: it sets resolution, grain count and reflection
detail. It is chosen automatically from measured frame rate and can be changed.
With reduced motion on, the site shows the assembled pistol until Play is used.

If code from ice-flower is adapted, its MIT copyright notice is included.

## Deployment

A static site on Vercel's free plan: public `*.vercel.app` address, no server,
no database, no accounts, no tracking. The first deployment needs the owner to
sign in to Vercel. The desktop app is run from source with Python.

## Testing

- Unit: beat events, seam (0 equals 18), tempo on generated click tracks, tap
  tempo, link validation, each error in the table.
- Browser: load, add a file, play, pause; screenshots at beats 0, 3, 8 and 13.
- Frame rate measured on the owner's Iris Xe machine.
- After deployment: open the public address signed out, on desktop and phone.

## Not in this version

MP4 export, YouTube or Spotify links, accounts, saved songs, a packaged
desktop installer.
