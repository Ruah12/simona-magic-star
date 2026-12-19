(function () {
  'use strict';

  var capacity = 4;
  var rounds = window.gameRules.sandRounds;
  var palette = [
    ['#ee7581', '✿'], ['#f8d364', '☀'], ['#8dddaf', '◆'], ['#83acff', '●'],
    ['#ba9af9', '✦'], ['#efafd4', '♥'], ['#f5a265', '☾'], ['#6cdae0', '▲'],
    ['#fff1d8', '☁'], ['#accc66', '♣']
  ];

  function el(id) { return document.getElementById(id); }
  function top(flask) { return flask[flask.length - 1]; }
  function clone(board) { return board.map(function (flask) { return flask.slice(); }); }
  function sameRun(flask) {
    var color = top(flask);
    var run = 0;
    for (var i = flask.length - 1; i >= 0 && flask[i] === color; i--) run++;
    return run;
  }
  function sorted(flask) { return flask.length === capacity && sameRun(flask) === capacity; }
  function transfer(board, from, to, amount) {
    var source = board[from];
    var layers = source.splice(source.length - amount, amount);
    Array.prototype.push.apply(board[to], layers);
  }
  function movesFrom(board, from, to) {
    var source = board[from];
    var dest = board[to];
    if (!source.length || dest.length === capacity || (dest.length && top(source) !== top(dest))) return 0;
    return Math.min(sameRun(source), capacity - dest.length);
  }

  function createBoard(round) {
    var colors = round + 2;
    var board = [];
    for (var color = 0; color < colors; color++) board.push([color, color, color, color]);
    board.push([], []);
    var buffer = board.length - 2;
    var order = board.slice(0, colors).map(function (flask, index) { return index; });
    for (var position = order.length - 1; position > 0; position--) {
      var randomIndex = Math.floor(Math.random() * (position + 1));
      var old = order[position];
      order[position] = order[randomIndex];
      order[randomIndex] = old;
    }
    transfer(board, order[0], buffer, 1);
    for (var index = 1; index < colors; index++) transfer(board, order[index], order[index - 1], 1);
    transfer(board, buffer, order[colors - 1], 1);

    // A reverse move leaves its old flask empty or topped by the same color.
    // The new color sits over a different color, so pouring it back undoes exactly that move.
    var best = clone(board);
    var bestScore = colors;
    var visited = {};
    for (var step = 0; step < 10 + 7 * round; step++) {
      var choices = [];
      board.slice(0, -1).forEach(function (source, from) {
        if (!source.length) return;
        var run = sameRun(source);
        var available = run === source.length ? run : run - 1;
        board.slice(0, -1).forEach(function (dest, to) {
          if (from === to || top(source) === top(dest)) return;
          var limit = Math.min(available, capacity - dest.length);
          for (var amount = 1; amount <= limit; amount++) choices.push([from, to, amount]);
        });
      });
      var changed = false;
      while (choices.length) {
        var move = choices.splice(Math.floor(Math.random() * choices.length), 1)[0];
        var candidate = clone(board);
        transfer(candidate, move[0], move[1], move[2]);
        var key = JSON.stringify(candidate);
        if (visited[key]) continue;
        visited[key] = true;
        board = candidate;
        changed = true;
        break;
      }
      if (!changed) break;
      var score = board.reduce(function (total, flask) {
        for (var i = 1; i < flask.length; i++) if (flask[i] !== flask[i - 1]) total++;
        return total;
      }, 0);
      if (score >= bestScore) {
        best = clone(board);
        bestScore = score;
      }
    }
    return best;
  }

  function validBoard(board, colors) {
    if (!Array.isArray(board) || board.length !== colors + 2) return false;
    var counts = new Array(colors).fill(0);
    var valid = board.every(function (flask) {
      return Array.isArray(flask) && flask.length <= capacity && flask.every(function (layer) {
        if (!Number.isInteger(layer) || layer < 0 || layer >= colors) return false;
        counts[layer]++;
        return true;
      });
    });
    return valid && counts.every(function (number) { return number === capacity; });
  }

  function fresh(round) {
    var startingBoard = createBoard(round);
    return { round: round, startingBoard: startingBoard, board: clone(startingBoard) };
  }

  window.createSandGame = function (options) {
    var t = options.text;
    var flasks = el('flasks');
    var choices = el('sandAnswers');
    var next = el('sandNext');
    var stream = el('sandStream');
    var state, picked, pending, previous, response;
    var message = 'sandChoose';
    var responseFlasks = [];
    var answerButtons = [];

    for (var i = 0; i < 4; i++) {
      var answerButton = document.createElement('button');
      var shortcut = document.createElement('small');
      var label = document.createElement('span');
      answerButton.type = 'button';
      answerButton.className = 'answer';
      shortcut.textContent = i + 1;
      shortcut.setAttribute('aria-hidden', 'true');
      answerButton.appendChild(shortcut);
      answerButton.appendChild(label);
      choices.appendChild(answerButton);
      answerButtons.push(answerButton);
    }
    answerButtons.forEach(function (button, index) {
      button.addEventListener('click', function () { answer(index); });
    });

    function sortedColors() { return state.board.filter(sorted).length; }
    function complete() { return sortedColors() === state.round + 2; }

    function drawFlasks(board) {
      var focused = document.activeElement;
      var activeFlask = focused && flasks.contains(focused) ? focused.getAttribute('data-flask') : null;
      var colors = t('sandColors');
      flasks.textContent = '';
      board.forEach(function (flask, index) {
        var button = document.createElement('button');
        var glass = document.createElement('span');
        button.type = 'button';
        button.className = 'flask';
        button.setAttribute('data-flask', index);
        button.setAttribute('aria-pressed', String(index === picked));
        button.setAttribute('aria-label', flask.length ? t('sandFlask', {
          index: index + 1, colors: flask.map(function (layer) { return colors[layer]; }).join(', ')
        }) : t('sandEmpty', { index: index + 1 }));
        button.disabled = !!pending || complete();
        if (sorted(flask)) button.classList.add('sorted');
        if (pending && index === pending.from) button.classList.add('pouring');
        if (pending && index === pending.to) button.classList.add('receiving');
        if (responseFlasks.indexOf(index) >= 0) button.classList.add('returned');

        glass.className = 'glass';
        glass.setAttribute('aria-hidden', 'true');
        flask.forEach(function (layer) {
          var sand = document.createElement('span');
          sand.className = 'sand-layer';
          sand.textContent = palette[layer][1];
          sand.style.setProperty('--sand-color', palette[layer][0]);
          glass.appendChild(sand);
        });
        button.appendChild(glass);
        flasks.appendChild(button);
        button.addEventListener('click', function () { pick(index); });
      });
      if (activeFlask !== null && !pending && !complete()) flasks.children[Number(activeFlask)].focus();
    }

    function render() {
      if (!state) return;
      var done = complete();
      var problem = pending && pending.question;
      drawFlasks(pending ? pending.preview : state.board);
      el('sandRound').textContent = t('sandRound', { step: state.round, total: rounds });
      el('sandPercent').textContent = t('sandSortedPercent', { percent: Math.floor(100 * sortedColors() / (state.round + 2)) });
      el('sandMessage').textContent = done ? t(state.round === rounds ? 'sandFinished' : 'sandSorted') :
        t(message, response ? { equation: response } : null);
      el('sandQuestion').hidden = !problem;
      choices.hidden = !problem;
      if (problem) {
        el('sandQuestion').textContent = options.equation(problem, false);
        answerButtons.forEach(function (button, index) {
          button.lastElementChild.textContent = problem.values[index];
        });
      }
      next.hidden = !done;
      next.textContent = t(state.round === rounds ? 'sandAgain' : 'sandNext');
    }

    function pourStream(from, to, color) {
      var first = flasks.children[from].firstChild.getBoundingClientRect();
      var last = flasks.children[to].firstChild.getBoundingClientRect();
      var scene = stream.parentElement.getBoundingClientRect();
      var x = first.left + first.width / 2;
      var y = first.top + first.height * .18;
      var dx = last.left + last.width / 2 - x;
      var dy = last.top + last.height * .27 - y;
      stream.classList.remove('flowing');
      stream.style.left = (x - scene.left) + 'px';
      stream.style.top = (y - scene.top) + 'px';
      stream.style.width = Math.sqrt(dx * dx + dy * dy) + 'px';
      stream.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
      stream.style.setProperty('--sand-color', palette[color][0]);
      void stream.offsetWidth;
      stream.classList.add('flowing');
    }

    function pick(index) {
      if (pending || complete() || !options.canPlay()) return;
      responseFlasks = [];
      response = null;
      if (picked === null || picked === index) {
        picked = picked === index || !state.board[index].length ? null : index;
        message = picked === null ? 'sandChoose' : 'sandDestination';
        render();
        return;
      }
      var amount = movesFrom(state.board, picked, index);
      if (!amount) {
        message = 'sandBlocked';
        render();
        return;
      }
      var preview = clone(state.board);
      transfer(preview, picked, index, amount);
      var question = options.question(previous);
      previous = question;
      pending = { from: picked, to: index, color: top(state.board[picked]), preview: preview, question: question };
      message = 'sandQuestion';
      render();
      pourStream(pending.from, pending.to, pending.color);
      el('sandQuestion').focus();
      options.onPour();
    }

    function answer(index) {
      if (!pending || !options.canPlay()) return;
      var move = pending;
      var problem = move.question;
      var correct = problem.values[index] === problem.correct;
      response = options.equation(problem, true);
      if (correct) {
        state.board = move.preview;
        message = 'sandCorrect';
      } else {
        responseFlasks = [move.from, move.to];
        message = 'sandRetry';
      }
      pending = null;
      picked = null;
      render();
      if (!correct) pourStream(move.to, move.from, move.color);
      options.onAnswer(state, correct, problem, complete());
      if (complete()) next.focus();
      else flasks.children[move.from].focus();
    }

    function resetScene() {
      picked = null;
      pending = null;
      response = null;
      responseFlasks = [];
      message = 'sandChoose';
      stream.classList.remove('flowing');
      render();
    }

    function start(saved) {
      var validRound = saved && Number.isInteger(saved.round) && saved.round >= 1 && saved.round <= rounds;
      state = validRound && validBoard(saved.board, saved.round + 2) && validBoard(saved.startingBoard, saved.round + 2) ?
        saved : fresh(validRound ? saved.round : 1);
      resetScene();
      return state;
    }

    el('sandReset').addEventListener('click', function () {
      if (!state) return;
      state.board = clone(state.startingBoard);
      resetScene();
      options.onChange(state);
    });
    next.addEventListener('click', function () {
      if (!complete()) return;
      state = fresh(state.round === rounds ? 1 : state.round + 1);
      resetScene();
      options.onChange(state);
      flasks.firstChild.focus();
    });

    return { start: start, render: render, answer: answer };
  };
})();
