# The Rise of Gurt

A top-down action RPG for desktop and mobile browsers, written in plain JavaScript with [Phaser 3.60](https://phaser.io/) and Matter physics. No framework, bundler or build step.

**[Play it live](https://the-rise-of-gurt.vercel.app)**

![A sword swing hitting a skeleton](docs/screenshots/combat.png)

## Tech stack

| Part | Used here |
| --- | --- |
| Engine | Phaser 3.60 (WebGL, falling back to Canvas), loaded from the jsDelivr CDN |
| Physics | Matter.js, through Phaser, with gravity off |
| Code | Native ES modules, no transpiling |
| Map | [Tiled](https://www.mapeditor.org/), exported as JSON: 400 × 400 tiles of 32 px, 11 layers |
| Local server | Python standard library (`serve.py`) |
| Hosting | Vercel, as static files |

## Architecture

The game is split into five Phaser scenes: `PRELOAD → MAINMENU → MAIN`, with `PAUSE` drawn over a frozen `MAIN` and `DEATH` over the spot where the player fell.

`MainScene` owns the world and the update loop. Each feature is a class that `MainScene` creates:

```
code/
├── main.js                  Game config, scene registration
├── lib/phaser.js            Exposes the CDN global as an ES module
└── scenes/
    ├── preload_scenes.js    Asset and font loading
    ├── mainmenu_scenes.js   Main menu
    ├── main_scenes.js       World, input, enemy AI, update loop
    ├── pause.js             Pause scene
    ├── death.js             Death screen
    ├── flowfield.js         FlowField: enemy pathfinding
    ├── combat.js            PlayerCombat: sword combo, hits, knockback
    ├── bow.js               PlayerBow: drawing, aiming, arrows
    ├── graves.js            Graves: rising skeletons, the player's gravestone
    ├── motion.js            PlayerMotion: smooth movement, leaning, step timing
    ├── player-rig.js        Draws the player from posed parts
    ├── sprint.js            Dust and motion trail
    ├── bars.js              PlayerBars: health and stamina
    ├── shop.js              ShopMenu: both shops
    ├── panel.js             Shared menu panel
    └── scene-keys.js        Scene names
```

Most gameplay values (damage, timings, prices, ranges) are constants at the top of the file that uses them.

## How it works

### Pathfinding

Enemies share one flow field instead of each running its own search. A breadth-first search spreads out from the player's tile and stores the distance to every reachable tile within 40 tiles. Each enemy then steps to the neighbouring tile with the lowest distance.

The field is rebuilt only when the player enters a new tile, so the cost of the search doesn't depend on the number of enemies. It uses preallocated typed arrays and clears only the cells it touched last time.

### Collision

The map has 3,327 blocked tiles. At load, neighbouring blocks are merged into long rectangles, first along rows and then down columns. That leaves about 690 static Matter bodies.

Arrows don't use physics bodies. They move in steps of at most 6 px and check a separate 16 px grid, so fast shots can't pass through walls. Water is left out of that grid, so arrows can fly over rivers.

### Combat

- **Combo:** three swings, each with its own wind-up, swing and recovery times. Pressing attack during a swing queues the next one.
- **Hit detection:** an enemy is hit when the blade's current angle reaches it, not all at once when the swing starts.
- **Impact:** hits briefly freeze the swing and the enemy, then add camera shake, sparks and knockback. The third swing is the heaviest.
- **Bow:** draw time sets damage, speed and range. Aim assist picks the best target within 60° of where the player faces (wider up close), if no wall is in the way. It marks that enemy, keeps to it while the bow is drawn, and aims ahead of it if it is walking.

### Generated art

The sword, slash trails, bow, arrows, gravestone and HUD icons are drawn pixel by pixel into canvas textures at runtime, so they add no image downloads. The player is redrawn every frame from posed parts: the head comes from the sprite sheet, while the legs, arms and lean follow his step and speed. That lets walking, running, turning and stopping blend into each other.

### Performance

- Empty map cells are loaded as `null`, which avoids creating about 1.6 million tile objects.
- Enemies stay underground until the player is within 190 px. More than 600 px away they are buried again, and their AI, animation and movement stop.
- Sprite depth is set only when it changes, because every change makes Phaser sort the scene again.
- The health and stamina bars redraw only when a visible pixel would change.

### Pausing

Phaser's game clock keeps running while a scene is paused. On resume, the game shifts its stored timestamps (stamina delay, combo window, knockback, enemy timers) by the length of the pause. The game also pauses itself when the tab is hidden.

### Mobile

On touch devices the game adds an on-screen joystick and action buttons. They feed the same input state as the keyboard, so the gameplay code is shared. The 1024 × 576 canvas scales to fit any screen.

## Run it locally

You need Python 3 and an internet connection for the Phaser CDN.

```
git clone https://github.com/Krishaay/THE-RISE-OF-GURT-WEB-BASED-GAME.git
cd THE-RISE-OF-GURT-WEB-BASED-GAME
python serve.py
```

The game opens at `http://localhost:8100`. On Windows, `start-game.bat` does the same.

- `python serve.py phone` also serves the game to phones on the same Wi-Fi and prints the address to open.
- The server turns off browser caching, so a refresh always loads your latest code.
- Opening `index.html` as a file won't work, because browsers block ES modules on `file://`.

To edit the map, open `assets/map/map.tmj` in Tiled. Collision comes from the `collisions` layer.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys | Drag on the left side |
| Sprint | Shift | ⚡ |
| Attack | Space | ⚔ |
| Bow | Hold F, then let go | Hold 🏹, then let go |
| Drink a potion | Q | 🧪 |
| Talk to a shopkeeper | E | 💬 |
| Pause | Esc or P | Pause button |

## Credits

The map uses tilesets by Hyptosis and Ivan Voirol, among others. The title font is [Cinzel](https://fonts.google.com/specimen/Cinzel), under the [SIL Open Font License](assets/fonts/Cinzel-LICENSE.txt).
