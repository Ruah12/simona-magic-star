(function () {
  'use strict';

  var rules = window.gameRules;
  var colors = ['#ff8699', '#75e2ff', '#ffdd77', '#82f0af', '#c9a4ff', '#ffab70', '#f4a5e6'];
  function el(id) { return document.getElementById(id); }

  window.createDotsGame = function (options) {
    var board = el('dotsBoard');
    var t = options.text;
    var state, pairs, size, pointer;
    var active = -1;
    var cells = [];

    function start(saved) {
      state = rules.dotsState(saved);
      pairs = rules.boards[state.round - 1];
      size = state.round + 3;
      active = -1;
      pointer = null;
      board.textContent = '';
      board.style.setProperty('--size', size);
      cells = [];
      for (var index = 0; index < size * size; index++) {
        var cell = document.createElement('button');
        cell.type = 'button';
        cell.dataset.cell = index;
        cell.appendChild(document.createElement('span'));
        board.appendChild(cell);
        cells.push(cell);
      }
      render();
      return state;
    }

    function endpoint(index) {
      return pairs.findIndex(function (pair) { return pair.includes(index); });
    }

    function render() {
      var finished = rules.solved(state);
      var filled = 0;
      var joined = 0;
      cells.forEach(function (cell, index) {
        var color = endpoint(index);
        cell.className = color < 0 ? '' : 'endpoint';
        cell.firstChild.textContent = color < 0 ? '' : color + 1;
        cell.style.setProperty('--dot', colors[color] || 'transparent');
        cell.setAttribute('aria-label', (Math.floor(index / size) + 1) + ', ' + (index % size + 1) +
          (color < 0 ? '' : ' · ' + t('dotNumber', { number: color + 1 })));
      });
      state.paths.forEach(function (path, color) {
        if (rules.joined(state, color)) joined++;
        filled += path.length;
        path.forEach(function (index, step) {
          var cell = cells[index];
          cell.style.setProperty('--dot', colors[color]);
          cell.classList.add('routed');
          if (active === color && step === path.length - 1) cell.classList.add('drawing');
          [path[step - 1], path[step + 1]].forEach(function (other) {
            if (other === index + 1) cell.classList.add('right');
            if (other === index + size) cell.classList.add('down');
          });
        });
      });
      el('dotsRound').textContent = t('sandRound', { step: state.round, total: rules.boards.length }) + ' · ' + size + ' × ' + size;
      el('dotsCount').textContent = joined + ' / ' + pairs.length + '  •  ' + Math.floor(100 * filled / cells.length) + '%';
      el('dotsMessage').textContent = finished ? t(state.round === rules.boards.length ? 'dotsWon' : 'dotsDone') :
        t(joined === pairs.length ? 'dotsFill' : 'dotsGuide');
      el('dotsNext').hidden = !finished;
      el('dotsNext').textContent = t(state.round === rules.boards.length ? 'dotsAgain' : 'dotsNext');
      board.classList.toggle('solved', finished);
    }

    function trace(index, starting) {
      if (index < 0 || index >= cells.length || rules.solved(state)) return;
      var color = endpoint(index);
      var path = state.paths[active];
      var owner = state.paths.findIndex(function (line) { return line.includes(index); });
      var adjacent = path && rules.adjacent(path[path.length - 1], index, size);
      if (adjacent && color === active && index !== path[0]) {
        path.push(index);
        active = -1;
      } else if (adjacent && color < 0 && owner < 0) {
        path.push(index);
      } else if (starting && color >= 0) {
        active = color;
        state.paths[color] = [index];
      } else if (owner >= 0 && (starting || (owner === active && adjacent))) {
        active = owner;
        path = state.paths[owner];
        path.length = path.indexOf(index) + 1;
      } else return;
      render();
      if (rules.solved(state)) options.onWin();
    }

    function commit() {
      pointer = null;
      options.onChange(state);
    }
    board.addEventListener('pointerdown', function (event) {
      var cell = event.target.closest('button');
      if (!cell || pointer != null || event.button !== 0) return;
      pointer = event.pointerId;
      board.setPointerCapture(pointer);
      trace(Number(cell.dataset.cell), true);
    });
    board.addEventListener('pointermove', function (event) {
      if (event.pointerId !== pointer || active < 0) return;
      var rect = board.getBoundingClientRect();
      var x = Math.floor((event.clientX - rect.left) * size / rect.width);
      var y = Math.floor((event.clientY - rect.top) * size / rect.height);
      if (x < 0 || x >= size || y < 0 || y >= size) return;
      var path = state.paths[active];
      var from = path[path.length - 1];
      var to = y * size + x;
      // A fast straight swipe may skip over intermediate cells.
      var distance = from % size === x ? size : Math.floor(from / size) === y ? 1 : 0;
      if (!distance || from === to) return;
      var step = from < to ? distance : -distance;
      for (var cell = from + step; active >= 0; cell += step) {
        trace(cell, false);
        if (cell === to || path[path.length - 1] !== cell) break;
      }
    });
    board.addEventListener('lostpointercapture', function (event) {
      if (event.pointerId === pointer) commit();
    });
    board.addEventListener('click', function (event) {
      var cell = event.target.closest('button');
      if (!cell || event.detail) return;
      trace(Number(cell.dataset.cell), true);
      commit();
    });
    board.addEventListener('keydown', function (event) {
      var step = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      var index = Number(event.target.dataset.cell);
      if (cells[index + step] && rules.adjacent(index, index + step, size)) cells[index + step].focus();
    });
    el('dotsReset').addEventListener('click', function () {
      start({ round: state.round });
      commit();
    });
    el('dotsNext').addEventListener('click', function () {
      if (!rules.solved(state)) return;
      start({ round: state.round % rules.boards.length + 1 });
      commit();
      cells[0].focus();
    });
    return { start: start, render: render };
  };
})();
