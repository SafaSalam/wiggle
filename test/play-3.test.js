import test from 'node:test';
import assert from 'node:assert/strict';
import { playGame } from '../tools/bot.js';

test('50 full games run without breaking a rule (part 3 of 4)', (t) => {
  const levels = Array.from({ length: 50 }, (_, i) => playGame(101 + i).level);
  t.diagnostic(`levels reached: best ${Math.max(...levels)}, average ${levels.reduce((a, b) => a + b) / 50}`);
  assert.ok(Math.max(...levels) >= 5);
});
