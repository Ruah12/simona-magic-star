(function () {
  'use strict';

  var worlds = [
    {
      key: 'burrows', label: 'Норки', title: 'Хомячьи норки', icon: '🐹', unit: 'Норка',
      instruction: 'Открой следующую норку правильным ответом.',
      success: 'Норка открылась!',
      checkpoints: [[14, 65], [39, 65], [63, 65], [87, 65]],
      start: [9, 84]
    },
    {
      key: 'doors', label: 'Дом собак', title: 'Дом с тайными дверями', icon: '🐶', unit: 'Дверь',
      instruction: 'Реши пример посложнее, чтобы открыть дверь.',
      success: 'Дверь открылась!',
      checkpoints: [[19, 68], [35, 68], [50, 68], [65, 68], [81, 68]],
      start: [8, 85]
    },
    {
      key: 'roofs', label: 'Крыши', title: 'Кошачьи крыши', icon: '🐱', unit: 'Крыша',
      instruction: 'Выбери ответ, чтобы перепрыгнуть на крышу.',
      success: 'Прыжок удался!',
      checkpoints: [[14, 36], [39, 33], [65, 43], [91, 31]],
      start: [7, 88]
    },
    {
      key: 'meadow', label: 'Полянка', title: 'Ёжики на полянке', icon: '🦔', unit: 'Находка',
      instruction: 'Решай примеры, чтобы собирать цветы и бабочек.',
      success: 'Находка в корзинке!',
      checkpoints: [[19, 72], [39, 69], [61, 75], [81, 69]],
      start: [8, 88]
    },
    {
      key: 'ice', label: 'Мир льда', title: 'Ледяная долина', icon: '❄', unit: 'Луч звезды',
      instruction: 'Реши пример, чтобы зажечь луч волшебной звезды.',
      success: 'Звезда стала ярче!',
      checkpoints: [[18, 76], [34, 76], [50, 76], [67, 76], [84, 76]],
      start: [9, 89]
    }
  ];
  var pets = [
    { name: 'Хомяк', key: 'hamster' },
    { name: 'Собака', key: 'dog' },
    { name: 'Кошка', key: 'cat' },
    { name: 'Ёжик', key: 'hedgehog' }
  ];
  var capes = ['purple', 'mint', 'rose'];
  var progressKey = 'simona-star-v1';
  var save = { level: 0, count: 0, phase: 'quiz', star: false, pet: -1, outfit: 0 };

  function readProgress() {
    try {
      var stored = JSON.parse(localStorage.getItem(progressKey));
      if (!stored || !Number.isInteger(stored.level) || !worlds[stored.level]) return;
      var steps = worlds[stored.level].checkpoints.length;
      var count = stored.count;
      save.level = stored.level;
      save.count = Number.isInteger(count) && count >= 0 && count <= steps ? count : 0;
      save.star = stored.star === true;
      if (Number.isInteger(stored.pet) && pets[stored.pet] && save.star) save.pet = stored.pet;
      if (Number.isInteger(stored.outfit) && capes[stored.outfit]) save.outfit = stored.outfit;
      if (save.count === steps) {
        save.phase = save.level === worlds.length - 1 ? 'finish' : 'portal';
        if (save.phase === 'finish') save.star = true;
      }
    } catch (error) {}
  }

  function persist() {
    try {
      localStorage.setItem(progressKey, JSON.stringify(save));
    } catch (error) {}
  }

  function el(id) { return document.getElementById(id); }
  function random(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }

  readProgress();
  var selectedPet = save.pet >= 0 ? save.pet : 0;
  var question;
  var sceneLevel = -1;
  var mapItems = [];
  var markers = [];
  var segments = [];
  var petButtons = [];
  var answers = el('answers').querySelectorAll('button');
  var settingDialog = el('settings');
  var settingsOpen = el('settingsOpen');
  var settingsClose = el('settingsClose');
  var musicOn = el('musicOn');
  var effectsOn = el('effectsOn');
  var track = el('track');
  var audio = window.gameAudio;

  function newQuestion() {
    var min = save.level === 1 ? 6 : 1;
    var a, b;
    do {
      a = random(min, 10);
      b = random(min, 10);
    } while (question && (
      (a === question.a && b === question.b) || (a === question.b && b === question.a)
    ));

    var correct = a * b;
    var values = [correct];
    var nearby = [a * (b - 1), a * (b + 1), (a - 1) * b, (a + 1) * b];
    while (values.length < 4) {
      var option = nearby.length ? nearby.splice(random(0, nearby.length - 1), 1)[0] : random(1, 100);
      if (option > 0 && option <= 100 && values.indexOf(option) === -1) values.push(option);
    }
    for (var i = values.length - 1; i > 0; i--) {
      var swap = random(0, i);
      var temp = values[i];
      values[i] = values[swap];
      values[swap] = temp;
    }
    question = { a: a, b: b, correct: correct, values: values };
  }

  function feedback(message, tone) {
    var status = el('feedback');
    status.textContent = message;
    status.className = 'feedback' + (tone ? ' ' + tone : '');
  }

  function moveHero(animate) {
    var hero = el('hero');
    var world = worlds[save.level];
    var current = save.count ? world.checkpoints[save.count - 1] : world.start;
    var onRoof = world.key === 'roofs' && save.count > 0;
    hero.classList.toggle('moving', animate);
    hero.classList.remove('jumping');
    if (animate && onRoof) {
      // Restart the jump even when the next answer follows immediately.
      void hero.offsetWidth;
      hero.classList.add('jumping');
    }
    hero.style.left = current[0] + '%';
    hero.style.top = (save.count ? current[1] + (onRoof ? 4 : 15) : current[1]) + '%';
  }

  function previewCharacter() {
    el('heroArt').setAttribute('src', 'assets/characters/hero-' + capes[save.outfit] + '.png');
    el('heroStar').hidden = !save.star;
    el('starBadge').hidden = !save.star;

    var petIndex = save.phase === 'finish' ? selectedPet : save.pet;
    var petArt = el('petArt');
    var companion = el('companion');
    petArt.hidden = petIndex < 0;
    companion.hidden = petIndex < 0;
    if (petIndex >= 0) {
      petArt.setAttribute('data-pet', pets[petIndex].key);
      petArt.setAttribute('src', 'assets/characters/' + pets[petIndex].key + '.png');
      companion.textContent = worlds[petIndex].icon + ' ' + pets[petIndex].name + ' рядом';
    }
    petButtons.forEach(function (button, index) {
      button.setAttribute('aria-pressed', String(index === selectedPet));
    });
  }

  function buildMap() {
    worlds.forEach(function (world) {
      var item = document.createElement('li');
      var icon = document.createElement('span');
      icon.className = 'map-icon';
      icon.setAttribute('aria-hidden', 'true');
      item.appendChild(icon);
      item.appendChild(document.createTextNode(world.label));
      el('map').appendChild(item);
      mapItems.push(item);
    });
  }

  function renderWorld() {
    if (sceneLevel === save.level) return;
    sceneLevel = save.level;
    var world = worlds[save.level];
    el('scenery').setAttribute('src', 'assets/worlds/' + world.key + '.jpg');
    el('sceneOrder').textContent = 'Мир ' + (save.level + 1) + ' из ' + worlds.length;
    el('sceneTitle').textContent = world.title;
    el('instruction').textContent = world.instruction;
    el('magicStar').hidden = world.key !== 'ice';

    mapItems.forEach(function (item, i) {
      item.firstChild.textContent = i < save.level ? '✓' : worlds[i].icon;
      item.classList.toggle('passed', i < save.level);
      if (i === save.level) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });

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
    var progress = save.count;
    markers.forEach(function (marker, index) {
      marker.classList.toggle('visited', index < progress);
      marker.classList.toggle('current', index === progress);
      if (index < progress) marker.textContent = '✓';
      else if (world.key === 'meadow') marker.textContent = index % 2 === 0 ? '✿' : '🦋';
      else marker.textContent = index + 1;
      segments[index].classList.toggle('lit', index < progress);
    });
    el('sceneProgress').setAttribute('aria-label', 'Пройдено ' + progress + ' из ' + markers.length);
    el('portal').hidden = save.phase !== 'portal';

    if (world.key === 'ice') {
      var star = el('magicStar');
      var rays = star.querySelectorAll('i');
      star.classList.toggle('charged', save.phase === 'finish');
      Array.prototype.forEach.call(rays, function (ray, index) {
        ray.classList.toggle('lit', index < progress);
      });
    }
    moveHero(animate);
  }

  function renderChallenge() {
    var world = worlds[save.level];
    var quiz = save.phase === 'quiz';
    var finished = save.phase === 'finish';
    el('quiz').hidden = !quiz;
    el('result').hidden = quiz;
    el('wardrobe').hidden = !finished;
    if (quiz) {
      el('mission').textContent = world.unit + ' ' + (save.count + 1) + ' из ' + world.checkpoints.length;
      el('question').textContent = question.a + ' × ' + question.b + ' = ?';
      Array.prototype.forEach.call(answers, function (button, index) {
        button.lastElementChild.textContent = question.values[index];
      });
      el('hintButton').hidden = save.pet < 0;
      el('hintButton').setAttribute('aria-expanded', 'false');
      el('hint').hidden = true;
    } else if (finished) {
      el('mission').textContent = 'Все пять миров пройдены';
      el('resultTitle').textContent = 'Звезда зажглась!';
      el('resultCopy').textContent = 'Выбери питомца и плащ. В следующем путешествии питомец будет давать подсказки.';
      el('continueButton').textContent = 'Начать снова ✦';
    } else {
      el('mission').textContent = 'Мир пройден';
      el('resultTitle').textContent = 'Портал открыт!';
      el('resultCopy').textContent = 'Следующий мир — «' + worlds[save.level + 1].title + '».';
      el('continueButton').textContent = 'Войти в портал →';
    }
  }

  function render(animate) {
    renderWorld();
    renderProgress(animate);
    renderChallenge();
    previewCharacter();
  }

  function answer(index) {
    if (save.phase !== 'quiz' || !settingDialog.hidden) return;
    audio.unlock();
    var correct = question.values[index] === question.correct;
    var world = worlds[save.level];
    var cue = 'retry';
    if (correct) {
      save.count++;
      if (save.count === world.checkpoints.length) {
        if (save.level === worlds.length - 1) {
          save.phase = 'finish';
          save.star = true;
          cue = 'finish';
        } else {
          save.phase = 'portal';
          cue = 'portal';
        }
        feedback('');
      } else {
        cue = 'correct';
        feedback(world.success, 'good');
      }
    } else {
      save.count = 0;
      feedback('Ответ был ' + question.correct + '. Начни этот мир с нового примера.', 'retry');
    }
    audio.playCue(cue);
    if (save.phase === 'quiz') newQuestion();

    persist();
    render(correct);
    if (save.phase !== 'quiz') el('resultTitle').focus();
  }

  function advance() {
    audio.unlock();
    audio.playCue('travel');
    if (save.phase === 'portal') {
      save.level++;
    } else {
      save.pet = selectedPet;
      save.level = 0;
    }
    save.phase = 'quiz';
    save.count = 0;
    newQuestion();
    feedback('');
    persist();
    render(false);
    el('question').focus();
  }

  function buildWardrobe() {
    var cape = el('cape');
    cape.value = save.outfit;
    cape.addEventListener('change', function () {
      save.outfit = Number(cape.value);
      previewCharacter();
      persist();
    });

    pets.forEach(function (pet, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'pet-choice';
      var icon = document.createElement('span');
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = worlds[index].icon;
      button.appendChild(icon);
      button.appendChild(document.createTextNode(pet.name));
      button.addEventListener('click', function () {
        selectedPet = index;
        previewCharacter();
      });
      el('petChoices').appendChild(button);
      petButtons.push(button);
    });
  }

  function toggleHint() {
    var hint = el('hint');
    if (hint.hidden) {
      var parts = [];
      for (var i = 0; i < question.b; i++) parts.push(question.a);
      hint.textContent = pets[save.pet].name + ' предлагает сложить ' + parts.join(' + ') + '.';
    }
    hint.hidden = !hint.hidden;
    el('hintButton').setAttribute('aria-expanded', String(!hint.hidden));
  }

  function openAudioSettings() {
    musicOn.checked = audio.preferences.music;
    effectsOn.checked = audio.preferences.effects;
    track.value = audio.preferences.track;
    settingDialog.hidden = false;
    settingsClose.focus();
    el('page').setAttribute('aria-hidden', 'true');
  }

  function closeAudioSettings() {
    settingDialog.hidden = true;
    el('page').removeAttribute('aria-hidden');
    settingsOpen.focus();
  }

  function updateAudioSettings() {
    audio.setPreferences({ music: musicOn.checked, effects: effectsOn.checked, track: track.value });
  }

  settingsOpen.addEventListener('click', openAudioSettings);
  settingsClose.addEventListener('click', closeAudioSettings);
  settingDialog.addEventListener('click', function (event) {
    if (event.target === settingDialog) closeAudioSettings();
  });
  [musicOn, effectsOn, track].forEach(function (input) {
    input.addEventListener('change', updateAudioSettings);
  });

  Array.prototype.forEach.call(answers, function (button, index) {
    button.addEventListener('click', function () { answer(index); });
  });
  el('hintButton').addEventListener('click', toggleHint);
  el('continueButton').addEventListener('click', advance);

  document.addEventListener('keydown', function (event) {
    if (!settingDialog.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAudioSettings();
      }
      if (event.key === 'Tab') {
        if (event.shiftKey && document.activeElement === settingsClose) {
          event.preventDefault();
          effectsOn.focus();
        } else if (!event.shiftKey && document.activeElement === effectsOn) {
          event.preventDefault();
          settingsClose.focus();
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
  render(false);
})();
