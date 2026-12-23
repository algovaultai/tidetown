# Tidetown: a free 3D island city builder for the browser

Tidetown is an open source 3D city building game that runs in any web browser. You start with a small island in the ocean, lay roads, build homes, shops and offices, and watch your town grow while boats sail past and the sun sets over real reflective water. No download, no sign up.

Built by [Sreeraj KS](https://algovault.co) at AlgoVault, made with three.js and AI.

![Tidetown by day](docs/screenshot-day.jpg)
![Tidetown at night](docs/screenshot-night.jpg)
![Placing a building](docs/screenshot-build.jpg)

## Features

- Procedural islands: every new island has its own coastline, beaches and hill
- Realistic grass that sways in the wind, with lush and sun-dried patches
- Glowing hologram previews, soft outlines and a selection card when you pick a building
- Ocean water with live reflections, a real sky and a full day and night cycle
- Night lights: windows, street lamps and car headlights glow after sunset
- Roads that connect on their own, with traffic driving on them
- Homes, apartments, shops, offices, parks, trees and piers
- A simple economy: people move in, fill jobs and pay taxes every hour
- Game speed 1x, 3x and 8x
- Autosave in your browser
- Works on desktop and mobile

## Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Build | Pick a tool, click a tile | Pick a tool, tap a tile |
| Paint roads, trees, piers, remove | Click and drag | Tap and drag |
| Rotate | Right drag (or left drag in Look) | One finger in Look |
| Pan | Middle drag | Two fingers |
| Zoom | Scroll | Pinch |

## Run it locally

```bash
npm install
npm run dev
```

Build for production with `npm run build`. The output in `dist/` is a static site.

## Deploy

Push to `main` and the included GitHub Actions workflow publishes the game to GitHub Pages. In the repo settings, set Pages to "GitHub Actions".

## Roadmap

- More building types and landmarks
- Power, water and happiness systems
- Island Pass (optional, one-time purchase): extra islands, landmarks like the lighthouse and ferris wheel, more save slots and a photo mode

The core game stays free and open source.

## Tech

three.js (Water, Sky, bloom), Vite, plain JavaScript. No backend.

## License

MIT. See [LICENSE](LICENSE).
