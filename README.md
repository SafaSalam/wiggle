# Wiggle

A snake game set in a cottage garden. Steer Pip to eat, grow and get out through the garden gate, without being mown.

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
| Apple | 1 point |
| Strawberry | 3 points, disappears after 8 seconds |
| Lawnmower | Marks a row, then sweeps it. Trims tails; ends the run if it meets the head |
| Bees | A sting costs 2 segments |
| Hive | Bump it and it rolls away, with one more bee |
| Mole holes | In one, out the other |
| Gnome | Moves a square when you head away from it |
| Mud | Slows you for 2 seconds |
| Magnet, Ghost, Slow time, Snip | Power-ups |

Eat enough and the gate opens. There are four layouts, which then repeat a little faster.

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
