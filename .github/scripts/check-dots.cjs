const assert = require('node:assert/strict');
const solutions = require('./dots-solutions.json');
require('../../public/rules.js');
const rules = globalThis.gameRules;

const board = Array.from({ length: 12 }, (_, i) => i < 10 ? Array(4).fill(i) : []);
const save = {
  level: 4, count: 5, star: true, sand: { round: 8, board },
  stats: { attempts: 22, correct: 22, journeys: 1, best: [], points: 999999 }
};
rules.update(save);
assert.equal(save.stats.points, 1180);
assert.equal(solutions.length, rules.boards.length);
let total = save.stats.points;
solutions.forEach((paths, index) => {
  const round = index + 1;
  const state = rules.dotsState({ round, paths });
  assert.deepEqual(state.paths, paths);
  assert.ok(rules.solved(state));
  assert.ok(!rules.solved(rules.dotsState({ round, paths: paths.slice(1) })));
  state.paths[0].splice(1, 1);
  assert.ok(!rules.solved(rules.dotsState(state)));
  save.dots = { round, paths };
  total += 100 + index * 25;
  rules.update(save);
  assert.equal(save.stats.points, total);
  save.dots = { round };
  rules.update(save);
  assert.equal(save.stats.points, total, 'Reset should preserve earned points');
  save.dots = { round, paths };
  rules.update(save);
  assert.equal(save.stats.points, total, 'Repeating a round cannot earn extra points');
});
assert.equal(total, 1930);
save.stats.best[5] = save.stats.best[6] = 4;
assert.equal(rules.update(save).stats.points, 2230);
console.log('Verified five full-board solutions, invalid paths and first-clear scoring.');
