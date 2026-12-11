(function () {
  'use strict';

  var worlds = [
    { key: 'burrows', icon: '🐹', checkpoints: [[14, 65], [39, 65], [63, 65], [87, 65]], start: [11, 84] },
    { key: 'doors', icon: '🐶', checkpoints: [[19, 68], [35, 68], [50, 68], [65, 68], [81, 68]], start: [11, 85] },
    { key: 'roofs', icon: '🐱', checkpoints: [[14, 36], [39, 33], [65, 43], [91, 31]], start: [11, 88] },
    { key: 'meadow', icon: '🦔', checkpoints: [[19, 72], [39, 69], [61, 75], [81, 69]], start: [11, 88] },
    { key: 'ice', icon: '❄', checkpoints: [[18, 76], [34, 76], [50, 76], [67, 76], [84, 76]], start: [11, 89] },
    { key: 'observatory', icon: '✦', mode: 'factor', checkpoints: [[19, 69], [39, 69], [60, 69], [82, 69]], start: [11, 84] },
    { key: 'mirrors', icon: '🪞', mode: 'balance', checkpoints: [[18, 72], [38, 73], [61, 72], [82, 72]], start: [11, 86] }
  ];
  var firstBonus = 5;
  var pets = ['hamster', 'omka', 'cat', 'hedgehog'];
  var capes = ['purple', 'mint', 'rose'];
  var avatars = ['ballerina', 'gymnast', 'explorer'];
  var dogLooks = ['plain', 'stars', 'moon'];
  var progressKey = 'simona-star-v1';
  var settingsKey = 'simona-ui-v1';
  var save = {
    level: 0, count: 0, phase: 'quiz', star: false, pet: -1, outfit: 0,
    stats: { attempts: 0, correct: 0, journeys: 0, best: worlds.map(function () { return 0; }) }
  };
  var ui = { language: 'ru', theme: 'light', avatar: 'ballerina', dogLook: 'plain', intensity: 65 };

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

  function restore() {
    var savedSettings = read(settingsKey);
    if (savedSettings) {
      if (savedSettings.language === 'en') ui.language = 'en';
      if (savedSettings.theme === 'dark') ui.theme = 'dark';
      if (avatars.indexOf(savedSettings.avatar) >= 0) ui.avatar = savedSettings.avatar;
      if (dogLooks.indexOf(savedSettings.dogLook) >= 0) ui.dogLook = savedSettings.dogLook;
      ui.intensity = Math.min(100, count(savedSettings.intensity, ui.intensity));
    }

    var stored = read(progressKey);
    if (!stored || !Number.isInteger(stored.level) || !worlds[stored.level]) return;
    save.level = stored.level;
    save.count = Math.min(levelLength(save.level), count(stored.count, 0));
    save.star = stored.star === true || save.level >= firstBonus;
    if (save.count === levelLength(save.level)) {
      save.phase = completePhase(save.level);
      if (save.phase === 'finish') save.star = true;
    }
    if (Number.isInteger(stored.pet) && pets[stored.pet] && save.star) save.pet = stored.pet;
    if (Number.isInteger(stored.outfit) && capes[stored.outfit]) save.outfit = stored.outfit;

    var stats = stored.stats || {};
    save.stats.attempts = count(stats.attempts, 0);
    save.stats.correct = Math.min(save.stats.attempts, count(stats.correct, 0));
    save.stats.journeys = count(stats.journeys, save.star ? 1 : 0);
    worlds.forEach(function (world, index) {
      var previous = stats.best && count(stats.best[index], 0);
      var completed = index < save.level || (index < firstBonus && save.star);
      save.stats.best[index] = Math.min(levelLength(index), Math.max(previous || 0, completed ? levelLength(index) : 0, index === save.level ? save.count : 0));
    });
  }

  restore();
  var selectedPet = save.pet >= 0 ? save.pet : 0;
  var question, lastAnswer, activeDialog, dialogOpener;
  var sceneLevel = -1;
  var mapItems = [], markers = [], segments = [], petButtons = [];
  var answers = el('answers').querySelectorAll('button');
  var audio = window.gameAudio;
  var celebration = window.createCelebration(el('answerEffects'));
  var settings = el('settings');
  var progress = el('progress');
  var musicOn = el('musicOn');
  var effectsOn = el('effectsOn');
  var track = el('track');
  var motionStrength = el('visualIntensity');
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

  function newQuestion() {
    var mode = worlds[save.level].mode || 'product';
    var minimum = save.level === 1 ? 6 : 2;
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
        correct = mode === 'factor' ? second : first * second;
      }
      key = mode === 'product' ? [mode, Math.min(first, second), Math.max(first, second)].join('-') :
        [mode, first, second, otherFactor].join('-');
    } while (question && question.key === key);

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
    question = { mode: mode, key: key, a: first, b: second, c: otherFactor, product: product, correct: correct, values: values };
    el('hint').hidden = true;
  }

  function equation(solved) {
    var result = solved ? question.correct : '?';
    var pair = question.a + ' × ' + question.b;
    if (question.mode === 'factor') return question.a + ' × ' + result + ' = ' + question.product;
    if (question.mode === 'balance') return pair + ' = ' + question.c + ' × ' + result;
    return pair + ' = ' + result;
  }

  function setPosition(element, x, y, moving) {
    element.classList.toggle('moving', moving);
    element.style.left = x + '%';
    element.style.top = y + '%';
  }

  function moveCharacters(animate) {
    var hero = el('hero');
    var omka = el('omka');
    var world = worlds[save.level];
    var point = save.count ? world.checkpoints[save.count - 1] : world.start;
    var roof = world.key === 'roofs' && save.count > 0;
    var ground = save.count ? Math.min(92, point[1] + (roof ? 4 : 15)) : point[1];
    var dogX = Math.max(5.5, point[0] - 8.4);
    [hero, omka].forEach(function (sprite) {
      sprite.classList.remove('jumping', 'running');
      if (animate) void sprite.offsetWidth;
      sprite.classList.toggle('jumping', animate && roof);
    });
    omka.classList.toggle('running', animate);
    setPosition(hero, point[0], ground, animate);
    setPosition(omka, dogX, ground + 1, animate);
    setPosition(el('petArt'), Math.min(95.5, point[0] + 6), ground + 1, animate);
    setPosition(el('omkaReply'), Math.max(19, Math.min(81, dogX + 4)), Math.max(28, ground - 12), animate);
  }

  function setImage(img, src) {
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
  }
  function characterImage(avatar, cape) { return 'assets/characters/simona-' + avatar + '-' + cape + '.png'; }
  function omkaImage(look, pose) {
    return 'assets/characters/omka' + (look === 'plain' ? '' : '-' + look) + '-' + pose + '.png';
  }

  function previewCharacters() {
    setImage(el('heroArt'), characterImage(ui.avatar, capes[save.outfit]));
    setImage(el('omka').querySelector('.omka-stand'), omkaImage(ui.dogLook, 'standing'));
    setImage(el('omka').querySelector('.omka-run'), omkaImage(ui.dogLook, 'running'));
    setImage(el('omka').querySelector('.omka-sad'), omkaImage(ui.dogLook, 'sad'));
    el('heroStar').hidden = !save.star;
    el('starBadge').hidden = !save.star;

    var petIndex = atFinish() ? selectedPet : save.pet;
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
    worlds.forEach(function () {
      var item = document.createElement('li');
      var icon = document.createElement('span');
      icon.className = 'map-icon';
      icon.setAttribute('aria-hidden', 'true');
      item.appendChild(icon);
      item.appendChild(document.createElement('span'));
      el('map').appendChild(item);
      mapItems.push(item);
    });
  }

  function updateWorldText() {
    var current = worldText(save.level);
    var bonus = save.level >= firstBonus;
    el('map').classList.toggle('bonus-map', bonus);
    el('sceneOrder').textContent = copy(bonus ? 'bonusWorld' : 'mainWorld', {
      step: bonus ? save.level - firstBonus + 1 : save.level + 1,
      total: bonus ? worlds.length - firstBonus : firstBonus
    });
    el('sceneTitle').textContent = current[1];
    el('instruction').textContent = current[3];
    el('sceneProgress').setAttribute('aria-label', copy('worldProgress', { count: save.count, total: levelLength(save.level) }));
    mapItems.forEach(function (item, i) {
      item.hidden = (i >= firstBonus) !== bonus;
      item.lastChild.textContent = worldText(i)[0];
      item.firstChild.textContent = i < save.level ? '✓' : worlds[i].icon;
      item.classList.toggle('passed', i < save.level);
      if (i === save.level) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
  }

  function renderWorld() {
    if (sceneLevel === save.level) return;
    sceneLevel = save.level;
    var world = worlds[save.level];
    setImage(el('scenery'), 'assets/worlds/' + world.key + '.jpg');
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
    if (next) new Image().src = 'assets/worlds/' + next.key + '.jpg';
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

  function renderHint(show) {
    var hint = el('hint');
    if (show) {
      var name = copy(pets[save.pet]);
      if (question.mode === 'product') {
        var terms = [];
        for (var i = 0; i < question.b; i++) terms.push(question.a);
        hint.textContent = copy('hint', { pet: name, sum: terms.join(' + ') });
      } else {
        hint.textContent = copy(question.mode === 'factor' ? 'hintFactor' : 'hintBalance', {
          pet: name, factor: question.c || question.a, result: question.product
        });
      }
    }
    hint.hidden = !show;
    el('hintButton').setAttribute('aria-expanded', String(show));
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
      status.className = 'feedback ' + (lastAnswer.correct ? 'good' : 'retry');
      status.textContent = copy(lastAnswer.correct ? 'answerRight' : 'answerWrong', { equation: lastAnswer.equation });
    } else {
      el('omka').removeAttribute('data-mood');
      status.className = 'feedback';
      status.textContent = '';
    }
  }

  function renderChallenge() {
    var quiz = save.phase === 'quiz';
    var finished = atFinish();
    el('quiz').hidden = !quiz;
    el('result').hidden = quiz;
    el('wardrobe').hidden = !finished;
    el('bonusButton').hidden = !finished;
    if (quiz) {
      el('mission').textContent = copy('step', { unit: worldText(save.level)[2], step: save.count + 1, total: levelLength(save.level) });
      el('question').textContent = equation(false);
      el('question').classList.toggle('long-equation', question.mode === 'balance');
      each(answers, function (button, index) {
        button.lastElementChild.textContent = question.values[index];
      });
      el('hintButton').hidden = save.pet < 0;
      renderHint(save.pet >= 0 && !el('hint').hidden);
    } else if (finished) {
      var bonus = save.phase === 'bonus-finish';
      el('mission').textContent = copy(bonus ? 'bonusDone' : 'allWorlds');
      el('resultTitle').textContent = copy(bonus ? 'bonusTitle' : 'starLit');
      el('resultCopy').textContent = copy(bonus ? 'bonusCopy' : 'winCopy');
      el('continueButton').textContent = copy('restart');
    } else {
      el('mission').textContent = copy('worldDone');
      el('resultTitle').textContent = copy('portal');
      el('resultCopy').textContent = copy('nextWorld', { world: worldText(save.level + 1)[1] });
      el('continueButton').textContent = copy('enterPortal');
    }
    renderFeedback();
  }

  function render(animate) {
    renderWorld();
    renderProgress(animate);
    updateWorldText();
    renderChallenge();
    previewCharacters();
  }

  function answer(index) {
    if (save.phase !== 'quiz' || activeDialog) return;
    audio.unlock();
    var correct = question.values[index] === question.correct;
    lastAnswer = { correct: correct, equation: equation(true) };
    var cue = 'retry';
    save.stats.attempts++;
    if (correct) {
      save.count++;
      save.stats.correct++;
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
    write(progressKey, save);
    render(correct);
    celebration.play(correct ? ui.intensity : 0);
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
    write(progressKey, save);
    render(false);
    el('question').focus();
  }

  function buildWardrobe() {
    var cape = el('cape');
    cape.value = save.outfit;
    cape.addEventListener('change', function () {
      save.outfit = Number(cape.value);
      previewCharacters();
      write(progressKey, save);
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

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', ui.theme);
    el('themeColor').setAttribute('content', ui.theme === 'dark' ? '#181221' : '#faf5ec');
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
    updateWorldText();
    renderChallenge();
    previewCharacters();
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

  function showProgress() {
    var stats = save.stats;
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
      score.textContent = stats.best[index] + ' / ' + levelLength(index);
      item.appendChild(title);
      item.appendChild(score);
      list.appendChild(item);
    });
    openDialog(progress, el('progressOpen'));
  }

  audio.tracks.forEach(function (key) {
    var option = document.createElement('option');
    option.value = key;
    track.appendChild(option);
  });
  buildLooks(el('avatars'), 'avatar', avatars, function (look) { return characterImage(look, capes[0]); }, function (look) { return look; });
  buildLooks(el('dogLooks'), 'dogLook', dogLooks, function (look) { return omkaImage(look, 'standing'); }, function (look) {
    return { plain: 'dogPlain', stars: 'dogStars', moon: 'dogMoon' }[look];
  });

  el('language').value = ui.language;
  el('theme').value = ui.theme;
  el('language').addEventListener('change', function (event) {
    ui.language = event.target.value;
    write(settingsKey, ui);
    applyLanguage();
  });
  el('theme').addEventListener('change', function (event) {
    ui.theme = event.target.value;
    write(settingsKey, ui);
    applyTheme();
  });
  motionStrength.addEventListener('input', function () {
    ui.intensity = Number(motionStrength.value);
    showRange(motionStrength, 'intensityValue');
    write(settingsKey, ui);
  });

  el('settingsOpen').addEventListener('click', showSettings);
  el('progressOpen').addEventListener('click', showProgress);
  [el('settingsClose'), el('progressClose')].forEach(function (button) { button.addEventListener('click', closeDialog); });
  [settings, progress].forEach(function (dialog) {
    dialog.addEventListener('click', function (event) { if (event.target === dialog) closeDialog(); });
  });
  [musicOn, effectsOn, track].forEach(function (input) { input.addEventListener('change', updateAudioSettings); });
  [el('musicVolume'), el('effectsVolume')].forEach(function (input) { input.addEventListener('input', updateAudioSettings); });
  each(answers, function (button, index) {
    button.addEventListener('click', function () { answer(index); });
  });
  el('hintButton').addEventListener('click', function () { renderHint(el('hint').hidden); });
  el('continueButton').addEventListener('click', function () { advance(false); });
  el('bonusButton').addEventListener('click', function () { advance(true); });

  document.addEventListener('keydown', function (event) {
    if (activeDialog) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDialog();
      } else if (event.key === 'Tab') {
        var controls = activeDialog.querySelectorAll('button, select, input:not([type="radio"]), input[type="radio"]:checked');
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
    if (save.phase !== 'quiz' || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    var index = '1234'.indexOf(event.key);
    if (index >= 0 && event.key.length === 1) {
      event.preventDefault();
      answer(index);
    }
  });

  buildMap();
  buildWardrobe();
  newQuestion();
  applyTheme();
  applyLanguage();
  render(false);
})();
