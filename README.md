# Wynox

A cozy block world for the browser by Puki Games. Mine, smelt, farm, fish and build in survival or creative mode, in an endless world with 12 biomes.

Written in plain JavaScript and WebGL 2, with no libraries or build step. Playable in English, Turkish and French (Settings → Language). Works with mouse and keyboard or on a touch screen.

## Run locally

Open `index.html`. To try the service worker as well, start a server in this folder: `npx serve`

## Publish on GitHub Pages

1. Upload the contents of this folder to a repository (`index.html` and `sw.js` must stay at the root).
2. Go to Settings → Pages, choose "Deploy from a branch", then `main` and `/ (root)`.

Bump `VERSION` in `sw.js` on every release. If you add a file, list it in `FILES` too.

Worlds are saved in the player's own browser. Each world's Options menu can download a backup file, or copy a link that opens the same seed for a friend. Saves store block ids, so add new blocks only at the end of the list in `js/blocks.js`.

## Files

| File | Contents |
| --- | --- |
| `js/i18n.js` | All game text |
| `js/assets.js` | Block textures and the Puki Games logo |
| `js/blocks.js` | Blocks, items, recipes, shapes |
| `js/world.js` | World generation, water, collisions |
| `js/textures.js` | Textures painted in code, item icons |
| `js/gl.js` | WebGL renderer and chunk meshes |
| `js/audio.js` | Sounds and music generated in code |
| `js/intro.js` | Pixel art studio intro |
| `js/entities.js` | Animals, boat and player skins, with their textures |
| `js/store.js` | Saved worlds, backup files and settings |
| `js/ui.js` | Menus, HUD, inventory |
| `js/game.js` | Game rules, controls, frame loop |
| `sw.js` | Offline play |
