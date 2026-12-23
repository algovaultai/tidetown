# Tidetown: a calm sakura island builder for the browser

Tidetown is a free, open source 3D village builder that runs in any web browser. Name your island, lay stone paths, build houses, tea houses and temples, plant cherry trees, farm rice and dig stone, and reshape the land while water flows downhill. Live through spring blossom, green summer, red autumn and snowy winter, with rain, snow and starry nights. No download, no sign up needed.

Built by [Sreeraj KS](https://algovault.co) at AlgoVault, made with three.js and AI.

![Homes from around the world](docs/screenshot-homes.jpg)
![City services](docs/screenshot-city.jpg)
![Drag to size a building](docs/screenshot-drag.png)
![Spring day](docs/screenshot-day.jpg)
![Lantern-lit night](docs/screenshot-night.jpg)
![Autumn](docs/screenshot-autumn.jpg)
![Winter snow](docs/screenshot-winter.jpg)
![Terraforming with flowing water](docs/screenshot-terraform.jpg)

## What you can do

- **Drag to size any home:** one tile makes a cottage, more makes a house, villa, mansion or grand estate
- **Seven regional styles:** Japanese, American, European, Mediterranean, Indian (Kerala), Nordic and Modern, each with its own walls, roofs, porches and gardens
- **Penthouse towers, offices and shopping streets:** pick the plot by dragging and the floors with a slider
- **City services:** schools, police, fire stations, hospitals and post offices that reach homes along the roads
- **Working logistics:** post vans bring mail, depot vans restock shops, trains run between joined stations, planes land at the airport
- **Five islands:** Sakura Isle, Lantern Atoll, Frost Peaks, Bamboo Reach and Ember Cove each have their own land, plants, weather, light and music (`src/themes.js`). The other four stand in the sea around yours, and bridges join them when unlocked. Preview on localhost with `?unlock=pass`
- **Ten town levels:** earn experience, open new buildings and collect rewards. Well served homes earn up to three stars

- **Build a village:** houses, ryokan inns, tea houses, markets and wooden docks, joined by stone paths you drag out in one line
- **Grow nature:** sakura trees that grow in and bloom, zen gardens, koi ponds, torii gates and a temple made by a shape grammar
- **Farm and mine:** vegetable fields and rice paddies grow in stages and are harvested for food; mines on hillsides dig stone
- **Shape the land:** raise, lower, level and smooth brushes; place springs and watch water run downhill, pool in hollows and flood in from the sea
- **Harmony:** homes near trees, gardens, ponds and temples are calmer, so more people move in. New buildings open as the village grows
- **Seasons and weather:** spring, summer, autumn and winter change trees, grass and petals; rain wets every surface, snow settles on roofs
- **Day and night:** lanterns light the paths with real warm light, stars and a moon come out, shooting stars now and then
- **Villagers:** twenty people with portraits and matching 3D bodies. Tap one to talk, or walk with them (`src/folk.js`)
- **Living wildlife:** birds, sea animals, forest and grassland animals, pets and farm animals, each with its own habitat, daily rhythm and calls. Tap one to discover it (`src/creatures.js`, `src/animals.js`)
- **Moods:** happy, neutral and angry villagers, depending on harmony, services, food and what stands next to their home (`src/moods.js`)
- **A building library:** 56 designs for homes, health, learning, safety, business, leisure, power, industry, farms and places of worship (`src/library.js`)
- **Music written as it plays:** calm generative music with a different key, tempo and instrument for every island (`src/audio.js`)
- **What's new:** every update is announced once on the title screen (`src/news.js`)
- **Settings:** mouse layout, invert zoom, edge scrolling, camera speed, graphics quality, tilt-shift, film grain, season, weather and sound
- **Cloud saves (optional):** sign in with an email link to keep your island online

## Graphics

Procedural PBR textures with normal and roughness maps (wet puddles on stone), space colonization trees with instanced blossoms, subsurface scattering on petals, leaves and paper lanterns, Fresnel rim light, soft VSM shadows, ground-truth ambient occlusion, planar ocean reflections, refractive koi ponds with caustics, seabed caustics, height fog that glows toward the sun, god rays, emissive bloom, ACES filmic tone mapping and a cinematic pass with tilt-shift, grade, vignette and grain. Quality adjusts for phones.

## Controls

| Action | Mouse | Keyboard | Touch |
| --- | --- | --- | --- |
| Build | Left click (drag for paths, trees, docks, terraform) | | Tap or drag |
| Pan | Left drag in Look (Builder layout), middle drag | WASD or arrows | Two fingers |
| Turn | Right drag | Q and E | One finger in Look |
| Zoom | Scroll | R and F | Pinch |
| Turn a building | | T | Button in the options |
| Pause | | Space | |
| Brush size | | [ and ] | Slider |

## Run it locally

```bash
npm install
npm run dev
```

Build for production with `npm run build`. The output in `dist/` is a static site.

## Cloud saves

Cloud saves use [Supabase](https://supabase.com). Create a project, run `supabase/schema.sql` in its SQL editor, then put the project URL and anon key in `src/config.js`. In Authentication, set the site URL to where the game is hosted. Without a config, the game saves in the browser.

## Deploy

Push to `main` and the GitHub Actions workflow publishes the game to GitHub Pages.

## Roadmap

- Island Pass (optional, one-time purchase, settings in `src/pass.js`): towns on the four other islands, unlimited worlds, your own island shapes, two landmarks, photo mode. Checkout is not connected yet
- Festivals, trade boats and more crops

The core game stays free and open source.

## License

MIT. See [LICENSE](LICENSE).
- Lettering on the title screen: Libre Caslon Text, SIL Open Font License
