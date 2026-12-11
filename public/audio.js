(function () {
  'use strict';

  var preferenceKey = 'simona-audio-v1';
  var tracks = ['forest', 'journey', 'aurora'];
  var preferences = { music: true, effects: true, track: 'forest' };
  try {
    var saved = JSON.parse(localStorage.getItem(preferenceKey));
    if (saved) {
      if (typeof saved.music === 'boolean') preferences.music = saved.music;
      if (typeof saved.effects === 'boolean') preferences.effects = saved.effects;
      if (tracks.indexOf(saved.track) >= 0) preferences.track = saved.track;
    }
  } catch (error) {
    // The game also runs in browsers that block local storage.
  }

  var music = new Audio();
  music.loop = true;
  music.preload = 'none';
  music.volume = .58;
  var chosenTrack = '';
  var interacted = false;
  var context;
  var effectsBus;

  var cues = {
    correct: [[72, 0, .17], [76, .075, .18], [79, .15, .30]],
    retry: [[65, 0, .20], [62, .14, .30]],
    portal: [[67, 0, .20], [72, .085, .23], [76, .17, .25], [84, .26, .50]],
    travel: [[76, 0, .18], [81, .09, .26], [84, .17, .38]],
    finish: [[72, 0, .22], [76, .095, .25], [79, .19, .32], [84, .30, .64], [88, .43, .61]]
  };

  function syncMusic() {
    if (!interacted || !preferences.music || document.hidden) {
      music.pause();
      return;
    }
    if (chosenTrack !== preferences.track) {
      chosenTrack = preferences.track;
      music.src = 'assets/music/' + chosenTrack + '.mp3';
    }
    if (music.paused) {
      // A later gesture can retry if the browser hasn't allowed playback yet.
      var playback = music.play();
      if (playback) playback.catch(function () {});
    }
  }

  function unlock() {
    interacted = true;
    syncMusic();
  }

  function setPreferences(next) {
    preferences.music = next.music;
    preferences.effects = next.effects;
    preferences.track = next.track;
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    } catch (error) {}
    if (effectsBus) effectsBus.gain.value = preferences.effects ? .70 : 0;
    unlock();
  }

  function playCue(name) {
    if (!preferences.effects || document.hidden) return;
    var AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    try {
      if (!context) {
        context = new AudioContext();
        effectsBus = context.createGain();
        effectsBus.gain.value = .70;
        effectsBus.connect(context.destination);
      }

      function playNotes() {
        if (!preferences.effects || document.hidden) return;
        var now = context.currentTime + .01;
        cues[name].forEach(function (note) {
          var start = now + note[1];
          var duration = note[2];
          var level = context.createGain();
          var oscillator = context.createOscillator();
          oscillator.type = name === 'retry' ? 'sine' : 'triangle';
          oscillator.frequency.value = 440 * Math.pow(2, (note[0] - 69) / 12);
          level.gain.setValueAtTime(.001, start);
          level.gain.exponentialRampToValueAtTime(.094, start + .016);
          level.gain.exponentialRampToValueAtTime(.001, start + duration);
          oscillator.connect(level);
          level.connect(effectsBus);
          oscillator.start(start);
          oscillator.stop(start + duration);
          oscillator.onended = function () {
            oscillator.disconnect();
            level.disconnect();
          };
        });
      }

      if (context.state === 'running') playNotes();
      else context.resume().then(playNotes).catch(function () {});
    } catch (error) {
      // Audio availability does not affect the state of a question.
    }
  }

  document.addEventListener('visibilitychange', syncMusic);
  window.gameAudio = {
    preferences: preferences,
    setPreferences: setPreferences,
    unlock: unlock,
    playCue: playCue
  };
})();
