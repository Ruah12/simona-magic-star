(async function () {
  'use strict';

  var worlds = [
    { key: 'burrows', icon: '🐹', checkpoints: [[14, 52], [38, 50], [63, 50], [87, 52]],
      path: [[12, 89], [22, 88], [38, 89], [55, 89], [72, 89]], omkaGround: 90 },
    { key: 'doors', icon: '🐶', checkpoints: [[19, 68], [35, 68], [50, 68], [65, 68], [81, 68]],
      path: [[11, 91], [21, 91], [34, 91], [47, 91], [60, 91], [73, 91]], omkaGround: 92 },
    { key: 'roofs', icon: '🐱', checkpoints: [[16, 45], [39, 49], [62, 38], [85, 50]],
      path: [[18, 94], [16, 51], [36, 62], [64, 52], [78, 62]], omkaGround: 94 },
    { key: 'meadow', icon: '🦔', checkpoints: [[19, 72], [39, 69], [61, 75], [81, 69]],
      path: [[12, 83], [24, 83], [40, 83], [56, 83], [72, 84]], omkaGround: 85 },
    { key: 'ice', icon: '❄', checkpoints: [[18, 76], [34, 76], [50, 76], [67, 76], [84, 76]],
      path: [[11, 90], [22, 89], [35, 89], [48, 89], [61, 89], [73, 89]], omkaGround: 91 },
    { key: 'observatory', icon: '✦', mode: 'factor', checkpoints: [[19, 69], [39, 69], [60, 69], [82, 69]],
      path: [[11, 93], [23, 91], [37, 91], [54, 91], [72, 91]], omkaGround: 91 },
    { key: 'mirrors', icon: '🪞', mode: 'balance', checkpoints: [[18, 72], [38, 73], [61, 72], [82, 72]],
      path: [[12, 74], [24, 73], [40, 73], [56, 73], [72, 73]], omkaGround: 74 }
  ];
  var firstBonus = 5;
  var bowlCapacity = 12;
  var pets = ['hamster', 'omka', 'cat', 'hedgehog'];
  var capes = ['purple', 'mint', 'rose'];
  var avatars = ['ballerina', 'gymnast', 'explorer'];
  var dogLooks = ['plain', 'stars', 'moon'];
  var rules = window.gameRules;
  var stages = worlds.concat([{ key: 'sand', icon: '⏳' }, { key: 'dots', icon: '●' }]);
  var stageLengths = rules.lengths.concat(rules.sandRounds, rules.boards.length);
  var totalTasks = stageLengths.reduce(function (total, length) { return total + length; }, 0);
  var progressStore = window.createGameProgress();
  var settingsKey = 'simona-ui-v1';
  var save = {
    level: 0, count: 0, phase: 'quiz', star: false, pet: -1, outfit: 0, mode: 'adventure', sand: null, bowlFood: 0,
    stats: { attempts: 0, correct: 0, journeys: 0, best: worlds.map(function () { return 0; }) }
  };
  var ui = { language: 'en', theme: 'dark', avatar: 'ballerina', dogLook: 'plain', intensity: 65, motion: 'system' };

  function el(id) { return document.getElementById(id); }
  function each(nodes, fn) { Array.prototype.forEach.call(nodes, fn); }
  function random(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (error) { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) {}
  }
  function count(value, fallback) { return Number.isSafeInteger(value) && value >= 0 ? value : fallback; }
  function copy(key, fields) {
    var phrase = window.gameText[ui.language][key];
    return fields ? phrase.replace(/\{(\w+)\}/g, function (token, name) { return fields[name]; }) : phrase;
  }
  function worldText(index) { return copy('worlds')[worlds[index].key]; }
  function levelLength(index) { return worlds[index].checkpoints.length; }
  function completePhase(index) {
    if (index === firstBonus - 1) return 'finish';
    if (index === worlds.length - 1) return 'bonus-finish';
    return 'portal';
  }
  function atFinish() { return save.phase === 'finish' || save.phase === 'bonus-finish'; }

  function restore(stored) {
    var savedSettings = read(settingsKey);
    if (savedSettings) {
      if (savedSettings.language === 'ru' || savedSettings.language === 'en') ui.language = savedSettings.language;
      if (savedSettings.theme === 'light' || savedSettings.theme === 'dark') ui.theme = savedSettings.theme;
      if (avatars.indexOf(savedSettings.avatar) >= 0) ui.avatar = savedSettings.avatar;
      if (dogLooks.indexOf(savedSettings.dogLook) >= 0) ui.dogLook = savedSettings.dogLook;
      ui.intensity = Math.min(100, count(savedSettings.intensity, ui.intensity));
      if (savedSettings.motion === 'full') ui.motion = 'full';
    }

    if (!stored || !Number.isInteger(stored.level) || !worlds[stored.level]) return;
    save.level = stored.level;
    save.count = Math.min(levelLength(save.level), count(stored.count, 0));
    save.bowlFood = Math.min(bowlCapacity, count(stored.bowlFood, 0));
    save.star = stored.star === true || save.level >= firstBonus;
    if (save.count === levelLength(save.level)) {
      save.phase = completePhase(save.level);
      if (save.phase === 'finish') save.star = true;
    }
    if (Number.isInteger(stored.pet) && pets[stored.pet] && save.star) save.pet = stored.pet;
    if (Number.isInteger(stored.outfit) && capes[stored.outfit]) save.outfit = stored.outfit;
    if (save.star) {
      save.sand = stored.sand || null;
      save.dots = stored.dots;
      if (stored.mode === 'sand' || stored.mode === 'dots') save.mode = stored.mode;
    }

    var stats = stored.stats || {};
    save.stats.sand = stats.sand;
    save.stats.dots = stats.dots;
    save.stats.attempts = count(stats.attempts, 0);
    save.stats.correct = Math.min(save.stats.attempts, count(stats.correct, 0));
    save.stats.journeys = count(stats.journeys, save.star ? 1 : 0);
    worlds.forEach(function (world, index) {
      var previous = stats.best && count(stats.best[index], 0);
      var completed = index < save.level || (index < firstBonus && save.star);
      save.stats.best[index] = Math.min(levelLength(index), Math.max(previous || 0, completed ? levelLength(index) : 0, index === save.level ? save.count : 0));
    });
  }

  var worldAspect = 1536 / 920;
  var panoramaAspect = 3;
  var lastView;
  // Start painting the opening scene while waiting for the player profile.
  setImage(el('scenery'), sceneryUrl('burrows', el('scene')));
  restore(await progressStore.load());
  rules.update(save);
  var launchUrl = new URL(window.location.href);
  if (launchUrl.searchParams.get('motion') === 'full') {
    ui.motion = 'full';
    write(settingsKey, ui);
    launchUrl.searchParams.delete('motion');
    try { history.replaceState(history.state, '', launchUrl.href); } catch (error) {}
  }
  var selectedPet = save.pet >= 0 ? save.pet : 0;
  var question, lastAnswer, activeDialog, dialogOpener;
  var sceneLevel = -1;
  var mapItems = [], markers = [], segments = [], petButtons = [];
  var answers = el('answers').querySelectorAll('button');
  var audio = window.gameAudio;
  var systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var celebration = window.createCelebration(el('answerEffects'), reduceMotion);
  var characterMotion = window.createCharacterMotion(el('hero'), el('omka'), el('foodBowl'), reduceMotion);
  var settings = el('settings');
  var progress = el('progress');
  var musicOn = el('musicOn');
  var effectsOn = el('effectsOn');
  var track = el('track');
  var motionStrength = el('visualIntensity');
  var motionMode = el('motionMode');
  var suggestions = window.setupSuggestions(copy, function () { return ui.language; });
  var balancePuzzles = [];
  for (var a = 2; a <= 9; a++) {
    for (var b = a; b <= 9; b++) {
      for (var c = a + 1; c <= 9; c++) {
        var other = a * b / c;
        if (c !== b && Number.isInteger(other) && other >= 2 && other <= 9) {
          balancePuzzles.push([a, b, c, other]);
        }
      }
    }
  }

  function createQuestion(multiplicationMode, minimum, previous) {
    var mode = save.stats.attempts % 2 === 0 ? multiplicationMode : 'division';
    var first, second, otherFactor, correct, key;
    do {
      if (mode === 'balance') {
        var puzzle = balancePuzzles[random(0, balancePuzzles.length - 1)];
        first = puzzle[0];
        second = puzzle[1];
        otherFactor = puzzle[2];
        correct = puzzle[3];
      } else {
        first = random(minimum, 9);
        second = random(minimum, 9);
        correct = mode === 'product' ? first * second : second;
      }
      key = mode === 'product' ? [mode, Math.min(first, second), Math.max(first, second)].join('-') :
        [mode, first, second, otherFactor].join('-');
    } while (previous && previous.key === key);

    var product = first * second;
    var values = [correct];
    var near = mode === 'product' ? [product - first, product + first, product - second, product + second] :
      [correct - 1, correct + 1, correct - 2, correct + 2];
    var low = mode === 'product' ? 4 : 2;
    var high = mode === 'product' ? 81 : 9;
    while (values.length < 4) {
      var n = near.length ? near.splice(random(0, near.length - 1), 1)[0] : random(low, high);
      if (n >= low && n <= high && values.indexOf(n) < 0) values.push(n);
    }
    for (var i = values.length - 1; i > 0; i--) {
      var swap = random(0, i);
      var old = values[i];
      values[i] = values[swap];
      values[swap] = old;
    }
    return { mode: mode, key: key, a: first, b: second, c: otherFactor, product: product, correct: correct, values: values };
  }

  function newQuestion() {
    question = createQuestion(worlds[save.level].mode || 'product', save.level === 1 ? 6 : 2, question);
  }

  function equation(problem, solved) {
    var result = solved ? problem.correct : '?';
    if (problem.mode === 'division') return problem.product + ' ÷ ' + problem.a + ' = ' + result;
    var pair = problem.a + ' × ' + problem.b;
    if (problem.mode === 'factor') return problem.a + ' × ' + result + ' = ' + problem.product;
    if (problem.mode === 'balance') return pair + ' = ' + problem.c + ' × ' + result;
    return pair + ' = ' + result;
  }

  function setPosition(element, x, y, moving) {
    element.classList.toggle('moving', moving);
    element.style.left = x + '%';
    element.style.top = y + '%';
  }

  function positionOmkaReply() {
    var reply = el('omkaReply');
    if (reply.hidden) return;
    var anchor = el('omka').parentElement;
    var width = reply.offsetWidth;
    var head = anchor.offsetLeft + anchor.offsetWidth * .30;
    var left = Math.max(0, Math.min(reply.parentElement.offsetWidth - width, head - width / 2));
    reply.style.left = left + 'px';
    reply.style.setProperty('--reply-tail', Math.max(12, Math.min(width - 12, head - left)) + 'px');
  }

  function sceneryUrl(key, scene) {
    var wide = scene.clientWidth > scene.clientHeight * worldAspect;
    return 'assets/worlds/' + key + (wide ? '-wide.webp' : '.jpg');
  }

  function sceneProjection(scene, key, point, targetX) {
    var width = scene.clientWidth;
    var height = scene.clientHeight;
    lastView = { scene: scene, width: width, height: height };
    // Both paintings share the original map in the centre, at full scene height.
    // Only the margins grow when the player widens the window.
    var scale = height * worldAspect / width;
    var src = sceneryUrl(key, scene);
    setImage(scene.querySelector('.scenery'), src);
    var extended = width > height * panoramaAspect;
    scene.classList.toggle('extended-scene', extended);
    if (extended) {
      scene.style.setProperty('--wings', 'url("' + src + '")');
      scene.style.setProperty('--wing-width', (width - height * panoramaAspect) / 2 + 'px');
    }

    var center = 50;
    if (scale > 1 && point) {
      var travel = 50 * (scale - 1);
      center = Math.max(50 - travel, Math.min(50 + travel, targetX - (point[0] - 50) * scale));
    }
    scene.style.setProperty('--camera-center', center + '%');
    return function (position) {
      return [center + (position[0] - 50) * scale, position[1]];
    };
  }

  function moveCharacters(animate) {
    var hero = el('hero');
    var omka = el('omka');
    var corner = el('omkaCorner');
    var bowl = el('foodBowl');
    var reply = el('omkaReply');
    var world = worlds[save.level];
    var inSand = save.mode === 'sand';
    var scene = el(inSand ? 'sandScene' : 'scene');
    var width = scene.clientWidth;
    if (!width || !scene.clientHeight) return;

    scene.classList.toggle('moving-view', animate);
    var point = inSand ? [13, 83] : world.path[save.count];
    var edge = (hero.offsetWidth / 2 + 8) / width * 100;
    var limit = Math.max(edge, corner.offsetLeft / width * 100 - edge - 3);
    var cameraX = Math.min(limit, 23 + 38 * save.count / levelLength(save.level));
    var checkpoint = world.checkpoints[save.count];
    if (!inSand && checkpoint) {
      // Leave room for the next stop without pushing Simona off the left edge.
      var distance = (checkpoint[0] - point[0]) * scene.clientHeight * worldAspect / width;
      cameraX = Math.max(edge, Math.min(cameraX, 95 - distance));
    }
    var project = inSand ? sceneProjection(scene, 'sand') :
      sceneProjection(scene, world.key, point, cameraX);
    var position = project(point);
    var x = Math.min(limit, Math.max(edge, inSand ? point[0] : position[0]));
    if (!inSand) markers.forEach(function (marker, index) {
      var projected = project(world.checkpoints[index]);
      marker.style.left = projected[0] + '%';
      marker.style.top = projected[1] + '%';
    });
    if (!inSand) el('portal').style.left = Math.min(91, project([91, 46])[0]) + '%';
    corner.style.top = (inSand ? 84 : world.omkaGround) + '%';
    positionOmkaReply();

    if (animate || !lastAnswer) {
      hero.removeAttribute('data-reaction');
      characterMotion.reset();
      hero.classList.remove('walking');
      omka.classList.remove('feeding', 'crying');
      bowl.classList.remove('losing');
      reply.classList.remove('revealing');
    }
    if (animate) {
      // Restart the reaction if the same answer type was just shown.
      void hero.offsetWidth;
      hero.setAttribute('data-reaction', lastAnswer.correct ? 'joy' : 'worry');
      hero.classList.toggle('walking', !inSand);
      var height = !inSand && world.key === 'roofs' ? 26 : 36;
      hero.style.setProperty('--hop-height', -height + '%');
      omka.classList.toggle('feeding', lastAnswer.correct);
      omka.classList.toggle('crying', !lastAnswer.correct);
      bowl.classList.toggle('losing', !lastAnswer.correct);
      reply.classList.add('revealing');
      if (lastAnswer.correct) characterMotion.play(!inSand, height);
    }
    setPosition(hero, x, position[1], animate);
    setPosition(el('petArt'), Math.max(4, x - edge - 1), position[1], animate);
  }

  function setImage(img, src) {
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
  }
  function characterImage(avatar, cape, pose) {
    return 'assets/characters/simona-' + avatar + '-' + cape + (pose ? '-' + pose : '') + '.png';
  }
  function omkaImage(look, pose) {
    return 'assets/characters/omka' + (look === 'plain' ? '' : '-' + look) + '-' + pose + '.png';
  }

  function previewCharacters() {
    var cape = capes[save.outfit];
    var omka = el('omka');
    characterMotion.setLook(ui.avatar, cape, ui.dogLook);
    setImage(el('heroArt'), characterImage(ui.avatar, cape));
    setImage(el('heroJoy'), characterImage(ui.avatar, cape, 'joy'));
    var worry = characterImage(ui.avatar, cape, 'worry');
    setImage(el('heroWorry'), worry);
    setImage(el('heroWorryHead'), worry);
    setImage(omka.querySelector('.omka-idle'), omkaImage(ui.dogLook, 'seated'));
    setImage(omka.querySelector('.omka-sad'), omkaImage(ui.dogLook, 'seated-sad'));
    el('heroStar').hidden = !save.star;

    var petIndex = atFinish() && save.mode !== 'sand' ? selectedPet : save.pet;
    var helper = petIndex >= 0 && pets[petIndex] !== 'omka' ? pets[petIndex] : '';
    var pet = el('petArt');
    pet.hidden = !helper;
    if (helper) {
      pet.setAttribute('data-pet', helper);
      setImage(pet, 'assets/characters/' + helper + '.png');
    }
    el('companion').textContent = '🐾 ' + (helper ? copy('withHelper', { pet: copy(helper) }) : copy('omkaHere'));
    petButtons.forEach(function (button, index) {
      button.setAttribute('aria-pressed', String(index === selectedPet));
    });
  }

  function buildMap() {
    stages.forEach(function (stage) {
      var item = document.createElement('li');
      var icon = document.createElement('span');
      item.dataset.stage = stage.key;
      icon.className = 'map-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = stage.icon;
      item.appendChild(icon);
      item.appendChild(document.createElement('span'));
      el('map').appendChild(item);
      mapItems.push(item);
    });
  }

  function updateJourney() {
    var completed = save.stats.best.concat(save.stats.sand, save.stats.dots);
    var done = completed.reduce(function (sum, value) { return sum + value; }, 0);
    var percent = Math.floor(100 * done / totalTasks);
    var active = save.mode === 'adventure' ? worlds[save.level].key : save.mode;
    el('starBadge').hidden = !save.star || save.mode !== 'adventure';
    var counter = el('journeyCount');
    var tally = done + ' / ' + totalTasks;
    if (counter.textContent !== tally) {
      counter.textContent = tally;
      el('journeyPercent').textContent = percent + '%';
      el('journeyFill').style.width = percent + '%';
    }
    mapItems.forEach(function (item, index) {
      var key = stages[index].key;
      var label = index < worlds.length ? worldText(index)[0] : copy(key + 'Label');
      var result = copy('worldProgress', { count: completed[index], total: stageLengths[index] });
      var bonus = index >= firstBonus && index < worlds.length;
      var order = copy(bonus ? 'bonusStage' : 'stage', { step: index + 1, total: stages.length });
      item.lastChild.textContent = label;
      item.title = order + ' · ' + label + ' · ' + result;
      item.setAttribute('aria-label', item.title);
      item.classList.toggle('passed', completed[index] === stageLengths[index]);
      if (key === active) {
        item.setAttribute('aria-current', 'step');
        el(save.mode === 'adventure' ? 'sceneOrder' : key + 'Order').textContent = order;
      } else item.removeAttribute('aria-current');
    });
  }

  function updateWorldText() {
    updateJourney();
    var current = worldText(save.level);
    el('sceneTitle').textContent = current[1];
    el('instruction').textContent = current[3];
    el('sceneProgress').setAttribute('aria-label', copy('worldProgress', { count: save.count, total: levelLength(save.level) }));
  }

  function renderWorld() {
    if (sceneLevel === save.level) return;
    sceneLevel = save.level;
    var world = worlds[save.level];
    el('scene').setAttribute('data-world', world.key);
    el('magicStar').hidden = world.key !== 'ice';
    el('trail').textContent = '';
    el('sceneProgress').textContent = '';
    markers = [];
    segments = [];
    world.checkpoints.forEach(function (point) {
      var marker = document.createElement('span');
      marker.className = 'marker';
      marker.style.left = point[0] + '%';
      marker.style.top = point[1] + '%';
      el('trail').appendChild(marker);
      markers.push(marker);
      var segment = document.createElement('span');
      segment.className = 'progress-step';
      segment.setAttribute('aria-hidden', 'true');
      el('sceneProgress').appendChild(segment);
      segments.push(segment);
    });
    var next = worlds[save.level + 1];
    if (next && save.mode === 'adventure') {
      new Image().src = sceneryUrl(save.level === firstBonus - 1 ? 'sand' : next.key, el('scene'));
    }
  }

  function renderProgress(animate) {
    var world = worlds[save.level];
    markers.forEach(function (marker, index) {
      marker.classList.toggle('visited', index < save.count);
      marker.classList.toggle('current', index === save.count);
      if (index < save.count) marker.textContent = '✓';
      else if (world.key === 'meadow') marker.textContent = index % 2 === 0 ? '✿' : '🦋';
      else marker.textContent = index + 1;
      segments[index].classList.toggle('lit', index < save.count);
    });
    el('portal').hidden = save.phase !== 'portal';
    if (world.key === 'ice') {
      var star = el('magicStar');
      star.classList.toggle('charged', save.phase === 'finish');
      each(star.querySelectorAll('i'), function (ray, index) {
        ray.classList.toggle('lit', index < save.count);
      });
    }
    moveCharacters(animate);
  }

  function renderHint() {
    var hint = el('hint');
    hint.hidden = !lastAnswer || lastAnswer.correct;
    if (hint.hidden) return;
    var previous = lastAnswer.problem;
    var name = copy(pets[save.pet] || 'omka');
    if (previous.mode === 'product') {
      var terms = [];
      for (var i = 0; i < previous.b; i++) terms.push(previous.a);
      hint.textContent = copy('hint', { pet: name, sum: terms.join(' + '), result: previous.correct });
    } else if (previous.mode === 'division') {
      hint.textContent = copy('hintDivision', {
        pet: name, divisor: previous.a, quotient: previous.correct, dividend: previous.product
      });
    } else {
      hint.textContent = copy(previous.mode === 'factor' ? 'hintFactor' : 'hintBalance', {
        pet: name, factor: previous.c || previous.a, result: previous.product, value: previous.correct
      });
    }
  }

  function renderFeedback() {
    var status = el('feedback');
    var reply = el('omkaReply');
    reply.hidden = !lastAnswer;
    if (lastAnswer) {
      var mood = lastAnswer.correct ? 'happy' : 'sad';
      el('omka').setAttribute('data-mood', mood);
      reply.setAttribute('data-mood', mood);
      reply.textContent = lastAnswer.equation;
      positionOmkaReply();
      status.textContent = copy(lastAnswer.correct ? 'answerRight' : 'answerWrong', { equation: lastAnswer.equation });
    } else {
      el('omka').removeAttribute('data-mood');
      status.textContent = '';
    }
    var treats = el('bowlTreats').children;
    each(treats, function (treat, index) { treat.hidden = index >= save.bowlFood; });
    el('foodBowl').setAttribute('aria-label', copy('bowlAmount', { count: save.bowlFood, total: bowlCapacity }));
  }

  function renderChallenge() {
    var quiz = save.phase === 'quiz';
    var finished = atFinish();
    el('quiz').hidden = !quiz;
    el('result').hidden = quiz;
    el('wardrobe').hidden = !finished;
    el('bonusButton').hidden = !finished;
    el('sandOpen').hidden = !finished;
    if (quiz) {
      el('mission').textContent = copy('step', { unit: worldText(save.level)[2], step: save.count + 1, total: levelLength(save.level) });
      el('question').textContent = equation(question, false);
      el('question').classList.toggle('long-equation', question.mode === 'balance');
      each(answers, function (button, index) {
        button.lastElementChild.textContent = question.values[index];
      });
    } else if (finished) {
      var bonus = save.phase === 'bonus-finish';
      el('resultTitle').textContent = copy(bonus ? 'bonusTitle' : 'starLit');
      el('resultCopy').textContent = copy(bonus ? 'bonusCopy' : 'winCopy');
      el('continueButton').textContent = copy('restart');
    } else {
      el('resultTitle').textContent = copy('portal');
      el('resultCopy').textContent = copy('nextWorld', { world: worldText(save.level + 1)[1] });
      el('continueButton').textContent = copy('enterPortal');
    }
    renderFeedback();
    renderHint();
  }

  function render(animate) {
    renderWorld();
    updateWorldText();
    renderChallenge();
    renderProgress(animate);
    previewCharacters();
  }

  function countAnswer(correct) {
    save.stats.attempts++;
    if (correct) save.stats.correct++;
    save.bowlFood = Math.max(0, Math.min(bowlCapacity, save.bowlFood + (correct ? 1 : -1)));
  }

  function playCelebration(correct) {
    var hero = el('hero');
    var head = parseFloat(hero.style.top) / 100 - hero.offsetHeight / hero.parentElement.clientHeight;
    celebration.play(correct ? ui.intensity : 0, parseFloat(hero.style.left) / 100, head);
  }

  function answer(index) {
    if (save.mode !== 'adventure' || save.phase !== 'quiz' || activeDialog) return;
    audio.unlock();
    var correct = question.values[index] === question.correct;
    lastAnswer = { correct: correct, equation: equation(question, true), problem: question };
    var cue = 'retry';
    countAnswer(correct);
    if (correct) {
      save.count++;
      save.stats.best[save.level] = Math.max(save.count, save.stats.best[save.level]);
      cue = 'correct';
      if (save.count === levelLength(save.level)) {
        save.phase = completePhase(save.level);
        cue = save.phase === 'portal' ? 'portal' : 'finish';
        if (save.phase === 'finish') {
          save.star = true;
          save.stats.journeys++;
        }
      }
    } else {
      save.count = 0;
    }
    audio.playCue(cue);
    if (save.phase === 'quiz') newQuestion();
    progressStore.write(save);
    render(true);
    playCelebration(correct);
    if (save.phase !== 'quiz') el('resultTitle').focus();
  }

  function advance(toBonus) {
    audio.unlock();
    audio.playCue('travel');
    celebration.clear();
    if (save.phase === 'portal') save.level++;
    else {
      save.pet = selectedPet;
      save.level = toBonus ? firstBonus : 0;
    }
    save.phase = 'quiz';
    save.count = 0;
    lastAnswer = null;
    newQuestion();
    progressStore.write(save);
    render(false);
    el('question').focus();
  }

  function buildWardrobe() {
    var cape = el('cape');
    cape.value = save.outfit;
    cape.addEventListener('change', function () {
      save.outfit = Number(cape.value);
      previewCharacters();
      progressStore.write(save);
    });
    pets.forEach(function (pet, index) {
      var button = document.createElement('button');
      var icon = document.createElement('span');
      var name = document.createElement('span');
      button.type = 'button';
      button.className = 'pet-choice';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = worlds[index].icon;
      name.setAttribute('data-text', pet);
      button.appendChild(icon);
      button.appendChild(name);
      button.addEventListener('click', function () {
        selectedPet = index;
        previewCharacters();
      });
      el('petChoices').appendChild(button);
      petButtons.push(button);
    });
  }

  function buildLooks(container, name, looks, getImage, getLabelKey) {
    looks.forEach(function (look) {
      var label = document.createElement('label');
      var input = document.createElement('input');
      var portrait = document.createElement('span');
      var img = document.createElement('img');
      var caption = document.createElement('span');
      label.className = 'avatar-choice';
      input.type = 'radio';
      input.name = name;
      input.value = look;
      input.checked = ui[name] === look;
      portrait.className = 'avatar-portrait';
      img.alt = '';
      img.loading = 'lazy';
      img.src = getImage(look);
      caption.setAttribute('data-text', getLabelKey(look));
      portrait.appendChild(img);
      portrait.appendChild(caption);
      label.appendChild(input);
      label.appendChild(portrait);
      container.appendChild(label);
      input.addEventListener('change', function () {
        if (!input.checked) return;
        ui[name] = look;
        write(settingsKey, ui);
        previewCharacters();
      });
    });
  }

  function renderHeader() {
    var dark = ui.theme === 'dark';
    var playing = audio.musicPlaying();
    var language = el('languageSwitch');
    var theme = el('themeSwitch');
    var music = el('musicSwitch');
    el('languageCode').textContent = ui.language.toUpperCase();
    language.setAttribute('aria-label', copy('toggleLanguage'));
    language.title = copy('toggleLanguage');
    el('themeIcon').textContent = dark ? '☾' : '☀';
    el('themeLabel').textContent = copy(ui.theme);
    theme.setAttribute('aria-pressed', String(dark));
    theme.setAttribute('aria-label', copy(dark ? 'useLight' : 'useDark'));
    theme.title = copy(dark ? 'useLight' : 'useDark');
    music.setAttribute('aria-pressed', String(playing));
    music.setAttribute('aria-label', copy(playing ? 'pauseMusic' : 'playMusic'));
    music.title = copy(playing ? 'pauseMusic' : 'playMusic');
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', ui.theme);
    el('themeColor').setAttribute('content', ui.theme === 'dark' ? '#182525' : '#f9f3de');
    renderHeader();
  }

  function reduceMotion() { return ui.motion === 'system' && systemMotion.matches; }

  function applyMotion() {
    var reduce = reduceMotion();
    document.documentElement.setAttribute('data-motion', reduce ? 'reduced' : 'full');
    if (reduce) characterMotion.reset();
    celebration.resize();
  }

  function applyLanguage() {
    document.documentElement.lang = ui.language;
    document.title = copy('title');
    el('description').setAttribute('content', copy('intro'));
    each(document.querySelectorAll('[data-text]'), function (node) {
      node.textContent = copy(node.getAttribute('data-text'));
    });
    each(document.querySelectorAll('[data-aria]'), function (node) {
      node.setAttribute('aria-label', copy(node.getAttribute('data-aria')));
    });
    each(track.options, function (option) {
      option.textContent = copy('tracks')[option.value];
    });
    suggestions.render();
    renderHeader();
    updateWorldText();
    renderChallenge();
    previewCharacters();
    el('playerName').textContent = progressStore.profile() || copy('profiles');
    if (save.mode === 'sand') sandGame.render();
    if (save.mode === 'dots' && !el('dotsGame').hidden) dotsGame.render();
  }

  function showRange(slider, outputId) {
    var value = slider.value + '%';
    slider.style.setProperty('--level', value);
    slider.setAttribute('aria-valuetext', value);
    el(outputId).textContent = value;
  }

  function openDialog(dialog, trigger) {
    celebration.clear();
    activeDialog = dialog;
    dialogOpener = trigger;
    dialog.hidden = false;
    dialog.querySelector('.settings-card').scrollTop = 0;
    dialog.querySelector('button').focus();
    el('page').setAttribute('aria-hidden', 'true');
  }

  function closeDialog() {
    if (activeDialog === el('profiles') && el('profileCreate').disabled) return;
    if (activeDialog === settings) suggestions.close();
    activeDialog.hidden = true;
    activeDialog = null;
    el('page').removeAttribute('aria-hidden');
    dialogOpener.focus();
  }

  function showSettings() {
    var preferences = audio.preferences;
    musicOn.checked = preferences.music;
    effectsOn.checked = preferences.effects;
    track.value = preferences.track;
    el('musicVolume').value = preferences.musicVolume;
    el('effectsVolume').value = preferences.effectsVolume;
    motionStrength.value = ui.intensity;
    motionMode.value = ui.motion;
    showRange(el('musicVolume'), 'musicValue');
    showRange(el('effectsVolume'), 'effectsValue');
    showRange(motionStrength, 'intensityValue');
    openDialog(settings, el('settingsOpen'));
  }

  function updateAudioSettings() {
    showRange(el('musicVolume'), 'musicValue');
    showRange(el('effectsVolume'), 'effectsValue');
    audio.setPreferences({
      music: musicOn.checked, effects: effectsOn.checked, track: track.value,
      musicVolume: Number(el('musicVolume').value), effectsVolume: Number(el('effectsVolume').value)
    });
  }

  function showProfiles() {
    var name = progressStore.profile();
    el('profileCurrent').textContent = name ? copy('profileCurrent', { name: name }) : copy('profileGuest');
    el('profileClaim').hidden = !progressStore.hasGuest();
    el('profileName').value = '';
    el('profileStatus').textContent = '';
    var choices = el('profileChoices');
    choices.textContent = '';
    progressStore.profiles().forEach(function (hero) {
      if (name === hero) return;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'toolbar-button';
      button.textContent = hero;
      button.addEventListener('click', function () { changeProfile('select', hero); });
      choices.appendChild(button);
    });
    openDialog(el('profiles'), el('profileOpen'));
  }

  async function changeProfile(action, name) {
    if (el('profileCreate').disabled) return;
    var buttons = el('profiles').querySelectorAll('button, input');
    each(buttons, function (button) { button.disabled = true; });
    el('profileStatus').textContent = copy('profileWait');
    var error = await progressStore.change(action, name);
    if (error) {
      each(buttons, function (button) { button.disabled = false; });
      el('profileStatus').textContent = copy(error);
      el('profileName').focus();
    }
  }

  function showProgress() {
    var stats = save.stats;
    el('scorePlayer').textContent = progressStore.profile() || copy('guest');
    el('pointsTotal').textContent = stats.points;
    el('attemptTotal').textContent = stats.attempts;
    el('correctTotal').textContent = stats.correct;
    el('journeyTotal').textContent = stats.journeys;
    var list = el('worldBest');
    list.textContent = '';
    worlds.slice(0, save.star ? worlds.length : firstBonus).forEach(function (world, index) {
      var item = document.createElement('li');
      var title = document.createElement('span');
      var score = document.createElement('strong');
      title.textContent = world.icon + ' ' + worldText(index)[1];
      score.textContent = stats.best[index] + ' / ' + levelLength(index) +
        (stats.best[index] === levelLength(index) ? '  ·  +' + rules.award('world', index) : '');
      item.appendChild(title);
      item.appendChild(score);
      list.appendChild(item);
    });
    var puzzles = el('puzzleBest');
    puzzles.textContent = '';
    function listRounds(mode, total) {
      for (var i = 0; i < total; i++) {
        var row = document.createElement('li');
        var points = document.createElement('strong');
        points.textContent = i < stats[mode] ? '✓  +' + rules.award(mode, i) : '—';
        row.textContent = copy(mode + 'Title') + '  ·  ' + (i + 1);
        row.appendChild(points);
        puzzles.appendChild(row);
      }
    }
    if (save.star) listRounds('sand', rules.sandRounds);
    if (stats.sand === rules.sandRounds) listRounds('dots', rules.boards.length);
    openDialog(progress, el('progressOpen'));
  }

  function showMode() {
    var sorting = save.mode === 'sand';
    el('adventure').hidden = save.mode !== 'adventure';
    el('dotsGame').hidden = save.mode !== 'dots';
    el('sandGame').hidden = !sorting;
    var scene = el(sorting ? 'sandScene' : 'scene');
    ['hero', 'omkaCorner', 'petArt', 'answerEffects'].forEach(function (id) {
      var element = el(id);
      if (element.parentElement !== scene) scene.appendChild(element);
    });
  }

  function savePuzzle(mode, state) {
    save[mode] = state;
    progressStore.write(save);
    el('dotsOpen').hidden = save.stats.sand !== rules.sandRounds;
    updateJourney();
  }

  var sandGame = window.createSandGame({
    text: copy,
    question: function (previous) { return createQuestion('product', 2, previous); },
    equation: equation,
    canPlay: function () { return save.mode === 'sand' && !activeDialog; },
    onPour: function () { audio.unlock(); },
    onAnswer: function (state, correct, problem, done) {
      audio.unlock();
      audio.playCue(correct ? (done ? 'finish' : 'correct') : 'retry');
      countAnswer(correct);
      savePuzzle('sand', state);
      lastAnswer = { correct: correct, equation: equation(problem, true), problem: problem };
      moveCharacters(true);
      renderFeedback();
      playCelebration(correct);
    },
    onChange: function (state) {
      savePuzzle('sand', state);
      lastAnswer = null;
      celebration.clear();
      moveCharacters(false);
      renderFeedback();
    }
  });

  var dotsGame = window.createDotsGame({
    text: copy,
    onWin: function () { audio.unlock(); audio.playCue('finish'); },
    onChange: function (state) { savePuzzle('dots', state); }
  });

  function enterDots() {
    if (save.stats.sand !== rules.sandRounds) return;
    celebration.clear();
    save.mode = 'dots';
    showMode();
    savePuzzle('dots', dotsGame.start(save.dots));
    sceneProjection(el('dotsScene'), 'observatory');
  }

  function enterSand() {
    if (!save.star) return;
    celebration.clear();
    save.mode = 'sand';
    lastAnswer = null;
    showMode();
    savePuzzle('sand', sandGame.start(save.sand));
    previewCharacters();
    moveCharacters(false);
    renderFeedback();
  }

  function leaveSand() {
    celebration.clear();
    save.mode = 'adventure';
    lastAnswer = null;
    if (save.phase === 'quiz') newQuestion();
    showMode();
    progressStore.write(save);
    render(false);
    el(save.phase === 'quiz' ? 'question' : 'resultTitle').focus();
  }

  audio.tracks.forEach(function (key) {
    var option = document.createElement('option');
    option.value = key;
    track.appendChild(option);
  });
  buildLooks(el('avatars'), 'avatar', avatars, function (look) { return characterImage(look, capes[0]); }, function (look) { return look; });
  buildLooks(el('dogLooks'), 'dogLook', dogLooks, function (look) { return omkaImage(look, 'seated'); }, function (look) {
    return { plain: 'dogPlain', stars: 'dogStars', moon: 'dogMoon' }[look];
  });

  el('languageSwitch').addEventListener('click', function () {
    ui.language = ui.language === 'en' ? 'ru' : 'en';
    write(settingsKey, ui);
    applyLanguage();
  });
  el('themeSwitch').addEventListener('click', function () {
    ui.theme = ui.theme === 'dark' ? 'light' : 'dark';
    write(settingsKey, ui);
    applyTheme();
  });
  el('musicSwitch').addEventListener('click', function () {
    audio.toggleMusic();
    renderHeader();
  });
  audio.onMusicChange(renderHeader);
  motionStrength.addEventListener('input', function () {
    ui.intensity = Number(motionStrength.value);
    showRange(motionStrength, 'intensityValue');
    write(settingsKey, ui);
  });
  motionMode.addEventListener('change', function () {
    ui.motion = motionMode.value;
    write(settingsKey, ui);
    applyMotion();
  });
  if (systemMotion.addEventListener) systemMotion.addEventListener('change', applyMotion);
  else systemMotion.addListener(applyMotion);

  el('settingsOpen').addEventListener('click', showSettings);
  el('progressOpen').addEventListener('click', showProgress);
  el('profileOpen').addEventListener('click', showProfiles);
  el('profileForm').addEventListener('submit', function (event) {
    event.preventDefault();
    changeProfile('select', el('profileName').value);
  });
  el('profileCreate').addEventListener('click', function () { changeProfile('create', el('profileName').value); });
  el('profileClaim').addEventListener('click', function () { changeProfile('claim', el('profileName').value); });
  [el('settingsClose'), el('progressClose'), el('profileClose')].forEach(function (button) { button.addEventListener('click', closeDialog); });
  [settings, progress, el('profiles')].forEach(function (dialog) {
    dialog.addEventListener('click', function (event) { if (event.target === dialog) closeDialog(); });
  });
  [musicOn, effectsOn, track].forEach(function (input) { input.addEventListener('change', updateAudioSettings); });
  [el('musicVolume'), el('effectsVolume')].forEach(function (input) { input.addEventListener('input', updateAudioSettings); });
  each(answers, function (button, index) {
    button.addEventListener('click', function () { answer(index); });
  });
  el('continueButton').addEventListener('click', function () { advance(false); });
  el('bonusButton').addEventListener('click', function () { advance(true); });
  el('sandOpen').addEventListener('click', enterSand);
  el('starBadge').addEventListener('click', enterSand);
  el('dotsOpen').addEventListener('click', enterDots);
  el('dotsExit').addEventListener('click', enterSand);
  el('sandExit').addEventListener('click', leaveSand);
  function resizeScene() {
    var scene = el(save.mode === 'dots' ? 'dotsScene' : save.mode === 'sand' ? 'sandScene' : 'scene');
    if (!scene.clientWidth || !scene.clientHeight) return;
    if (lastView && lastView.scene === scene && lastView.width === scene.clientWidth && lastView.height === scene.clientHeight) return;
    if (save.mode === 'dots') sceneProjection(scene, 'observatory');
    else moveCharacters(false);
    celebration.resize();
  }
  if (window.ResizeObserver) {
    var sceneObserver = new ResizeObserver(resizeScene);
    ['scene', 'sandScene', 'dotsScene'].forEach(function (id) { sceneObserver.observe(el(id)); });
  } else {
    window.addEventListener('resize', resizeScene);
  }

  document.addEventListener('click', function (event) {
    if (event.target instanceof Element && event.target.closest('button')) celebration.clear();
  }, true);

  document.addEventListener('keydown', function (event) {
    if (activeDialog) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDialog();
      } else if (event.key === 'Tab') {
        var controls = Array.prototype.filter.call(activeDialog.querySelectorAll('button, select, textarea, summary, input:not([type="radio"]), input[type="radio"]:checked'), function (node) {
          return !node.disabled && node.getClientRects().length > 0;
        });
        var first = controls[0];
        var last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    var index = '1234'.indexOf(event.key);
    if (index >= 0 && event.key.length === 1) {
      event.preventDefault();
      if (save.mode === 'sand') sandGame.answer(index);
      else answer(index);
    }
  });

  buildMap();
  buildWardrobe();
  for (var portion = 0; portion < bowlCapacity; portion++) {
    el('bowlTreats').appendChild(document.createElement('i'));
  }
  newQuestion();
  applyMotion();
  applyTheme();
  applyLanguage();
  render(false);
  if (save.mode === 'sand') enterSand();
  if (save.mode === 'dots') enterDots();
})();
