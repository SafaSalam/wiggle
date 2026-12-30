# Wiggle

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![HTML and CSS](https://img.shields.io/badge/HTML%20and%20CSS-E34F26?logo=html5&logoColor=white)

Pip is a radish with places to be. Gather the harvest, grow a garden on Pip's back, and slip out through the gate without being mown.

Each level is a time of day, from morning to a lantern-lit night. Every bite opens a flower on the fence and another on Pip.

| Pip in the garden | The start screen |
| --- | --- |
| ![Pip in the garden](docs/screenshots/garden.jpg) | ![The start screen](docs/screenshots/night.jpg) |

## Play

It is plain HTML, CSS and JavaScript with nothing to install or build. Serve the folder and open http://localhost:5173:

```bash
npm start
```

Steer with the arrow keys or WASD, or by swiping. Touch screens can turn on arrow buttons in the pause menu. Space, P or Esc pauses.

The garden fills the window: bigger windows get more squares, not bigger ones.

## Rules

| Thing | What it does |
| --- | --- |
| Crops | 1 point each |
| Golden berry | 3 points, disappears after 8 seconds |
| Lawnmower | Marks a row, then sweeps it. Trims tails; ends the run if it meets the head |
| Bees | A sting costs 2 segments |
| Hive | Bump it and it rolls away, with one more bee |
| Mole holes | In one, out the other |
| Gnome | Moves a square when you head away from it |
| Mud | Slows you for 2 seconds |
| Magnet, Ghost, Slow time, Snip | Power-ups |

When every bud on the fence is in bloom, the gate opens. Four levels make a day; the next day runs a little faster.

## Code

| Path | Holds |
| --- | --- |
| `src/levels.js` | Levels, laid out for any board size |
| `src/game.js` | All the rules, with no drawing |
| `src/snake.js` | The snake's body |
| `src/scenery.js` | Fits the garden to the window and paints its background |
| `src/render.js` | Everything that moves |
| `src/input.js`, `src/audio.js` | Controls and sounds |
| `src/main.js` | Screens, score and the game loop |
| `src/autopilot.js` | The computer player behind the start screen |
| `tools/bot.js` | Runs whole games for the tests |
| `tools/shots.mjs` | Plays in a real browser and saves pictures (needs Playwright) |

## Test

```bash
npm test
```

## License

[MIT](LICENSE)
