# Skier Tricks

A 3D skiing trick game built with three.js. Carve down three mountain runs in third person, launch off kickers and land backflips, 360s and grabs, with changing weather and real recorded sound.

**Play:** enable GitHub Pages (Settings → Pages → Deploy from branch → `main` / root), then open `https://<your-user>.github.io/skier-tricks/`. On a phone, use *Add to Home Screen* to install it with its own icon; it then runs full-screen and works offline.

## The runs
| Run | Grade | Conditions |
|---|---|---|
| Sunrise Meadows | Blue | Wide groomed piste at dawn; clouds roll in and it starts snowing near the bottom |
| Blizzard Gully | Red | Narrow twisting gully in a storm with gusting wind and fog |
| Aurora Couloir | Black | Steep, fast and floodlit at night; flurries later in the run |

Weather can also be fixed from the menu: Clear, Snowing or Blizzard.

## Controls
**Touch**
- Drag left / right — carve
- Hold — tuck (faster) and charge a jump; release to pop (bigger at a kicker lip)
- In the air: double-tap = backflip · swipe ◀ ▶ = 360 spin · swipe ▲ / ▼ = back / front flip · hold still or two fingers = grab
- Finish every rotation before you land, or you wipe out

**Keyboard**
- ← → carve · Space hold/release = charge/pop
- In the air: ↑ / ↓ flips · ← / → spins · Shift (or G) grab · P pause

## Scoring
Spins, flips, grabs and big air score points; chaining tricks within a few seconds builds a combo multiplier (up to x8). Collect the gold star rings above the kickers. Medals per run for bronze, silver and gold scores; best scores are saved on the device.

## Running locally
Any static web server works (ES modules need http, not `file://`):
```
python3 -m http.server 8000
```
then open http://localhost:8000.

## Project layout
```
index.html            menus, HUD, styles
js/main.js            game loop, physics, controls, tricks, camera, effects
js/world.js           terrain, piste, kickers, forests, mountains, sky, weather
js/character.js       rigged skier, procedural ski clothing and equipment, posing
js/audio.js           Web Audio mixer for the recorded sounds
models/               rigged characters (glTF binaries packed as JS modules)
sounds/               recorded sound effects (see CREDITS.md)
vendor/three/         three.js (no build step)
icons/                app icons, manifest images
manifest.webmanifest  install-to-home-screen metadata
sw.js                 offline cache
```
