// Shared by the browser and the Worker. Scores are derived from first clears.
(function () {
  'use strict';
  var lengths = [4, 5, 4, 4, 5, 4, 4];
  var sandRounds = 8;
  var boards = [
    [[0, 2], [3, 9], [5, 11]],
    [[0, 16], [15, 23], [24, 8], [13, 6]],
    [[23, 14], [15, 35], [34, 25], [26, 7], [6, 5]],
    [[30, 33], [32, 0], [7, 42], [43, 34], [27, 10], [3, 12]],
    [[35, 20], [19, 56], [48, 1], [2, 38], [39, 59], [58, 46], [45, 13]]
  ];

  function bounded(number, max) {
    return Number.isInteger(number) && number >= 0 && number <= max ? number : 0;
  }
  function adjacent(a, b, size) {
    return Math.abs(a % size - b % size) + Math.abs(Math.floor(a / size) - Math.floor(b / size)) === 1;
  }
  function dotsState(input) {
    var round = input && bounded(input.round, boards.length) || 1;
    var pairs = boards[round - 1];
    var size = round + 3;
    var occupied = [];
    var paths = pairs.map(function (pair, color) {
      var path = input && Array.isArray(input.paths) && input.paths[color];
      if (!Array.isArray(path) || !path.length || path.length > size * size || !pair.includes(path[0])) return [];
      var valid = path.every(function (cell, index) {
        if (!Number.isInteger(cell) || cell < 0 || cell >= size * size || occupied[cell] || path.indexOf(cell) !== index) return false;
        if (index && !adjacent(path[index - 1], cell, size)) return false;
        return !pairs.some(function (other) {
          return other.includes(cell) && (other !== pair || (index && index !== path.length - 1));
        });
      });
      if (!valid) return [];
      path.forEach(function (cell) { occupied[cell] = true; });
      return path.slice();
    });
    return { round: round, paths: paths };
  }
  function joined(state, color) {
    var path = state.paths[color];
    return path.length > 1 && boards[state.round - 1][color].includes(path[path.length - 1]);
  }
  function solved(state) {
    return state.paths.every(function (path, color) { return joined(state, color); }) &&
      state.paths.reduce(function (total, path) { return total + path.length; }, 0) === Math.pow(state.round + 3, 2);
  }
  function sandClears(sand) {
    var round = sand && bounded(sand.round, sandRounds);
    if (!round) return 0;
    var colors = [];
    var complete = Array.isArray(sand.board) && sand.board.length === round + 4 && sand.board.every(function (flask) {
      if (!Array.isArray(flask)) return false;
      if (!flask.length) return true;
      var color = flask[0];
      if (flask.length !== 4 || !Number.isInteger(color) || color < 0 || color >= round + 2 ||
          colors.includes(color) || !flask.every(function (layer) { return layer === color; })) return false;
      colors.push(color);
      return true;
    });
    return round - 1 + (complete && colors.length === round + 2 ? 1 : 0);
  }
  function award(mode, index) {
    if (mode === 'world') return index < 5 ? 100 : 150;
    return mode === 'sand' ? 50 + 10 * index : 100 + 25 * index;
  }
  function update(save, previous) {
    var stats = save.stats;
    var old = previous && previous.stats || {};
    save.star = save.star || !!(previous && previous.star);
    ['attempts', 'correct', 'journeys'].forEach(function (key) {
      stats[key] = Math.max(stats[key], old[key] || 0);
    });
    stats.best = lengths.map(function (max, index) {
      if (index < save.level || (save.star && index < 5)) return max;
      return Math.max(bounded(stats.best[index], max), bounded(old.best && old.best[index], max), index === save.level ? save.count : 0);
    });
    stats.sand = save.star ? Math.max(bounded(stats.sand, sandRounds), bounded(old.sand, sandRounds), sandClears(save.sand)) : 0;
    if (stats.sand === sandRounds) {
      save.dots = dotsState(save.dots);
      stats.dots = Math.max(bounded(stats.dots, boards.length), bounded(old.dots, boards.length),
        save.dots.round - 1 + (solved(save.dots) ? 1 : 0));
    } else {
      save.dots = null;
      stats.dots = 0;
      if (save.mode === 'dots') save.mode = 'adventure';
    }
    stats.points = lengths.reduce(function (total, max, index) {
      return total + (stats.best[index] === max ? award('world', index) : 0);
    }, 0);
    ['sand', 'dots'].forEach(function (mode) {
      for (var i = 0; i < stats[mode]; i++) stats.points += award(mode, i);
    });
    return save;
  }
  globalThis.gameRules = { boards: boards, lengths: lengths, sandRounds: sandRounds, adjacent: adjacent, joined: joined, solved: solved,
    dotsState: dotsState, award: award, update: update };
})();
