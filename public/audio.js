(function () {
  'use strict';

  var storageKey = 'simona-audio-v1';
  var tracks = ['music-box', 'forest', 'journey', 'aurora', 'moon-garden', 'fireflies', 'cloud-castle'];
  var defaultVolume = 65;
  var settings = { music: true, effects: true, track: 'fireflies', musicVolume: defaultVolume, effectsVolume: 72 };
  var music = new Audio();
  var context, musicBus, effectsBus, selectedTrack;
  var interacted = false;
  music.loop = true;
  music.preload = 'none';

  function restore() {
    try {
      var saved = JSON.parse(localStorage.getItem(storageKey));
      if (!saved) return;
      if (typeof saved.music === 'boolean') settings.music = saved.music;
      if (typeof saved.effects === 'boolean') settings.effects = saved.effects;
      if (tracks.indexOf(saved.track) >= 0) settings.track = saved.track;
      ['musicVolume', 'effectsVolume'].forEach(function (key) {
        if (Number.isFinite(saved[key]) && saved[key] >= 0 && saved[key] <= 100) settings[key] = saved[key];
      });
    } catch (error) {}
  }

  var cues = {
    correct: [[72, 0, .25, .062], [76, .068, .25, .062], [79, .135, .34, .059], [84, .215, .40, .036]],
    retry: [[57, 0, .26, .168], [53, .115, .32, .128], [65, .155, .24, .065]],
    portal: [[67, 0, .20, .07], [72, .085, .23, .07], [76, .17, .25, .075], [84, .26, .50, .07]],
    travel: [[76, 0, .18, .055], [81, .09, .26, .069], [84, .17, .38, .064]],
    finish: [[72, 0, .22, .08], [76, .095, .25, .07], [79, .19, .32, .075], [84, .30, .64, .077], [88, .43, .61, .056]]
  };

  function gain(node, value) {
    var now = context.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(value, now, .015);
  }

  function updateLevels() {
    var level = settings.music ? settings.musicVolume / 100 : 0;
    // The gain node gives iPad Safari independent volume control.
    if (musicBus) gain(musicBus, level);
    else music.volume = level;
    if (effectsBus) gain(effectsBus, settings.effects ? settings.effectsVolume / 100 : 0);
  }

  function setupAudio() {
    var AudioContext = window.AudioContext || window.webkitAudioContext;
    if (context || !AudioContext) return;
    try {
      context = new AudioContext();
      effectsBus = context.createGain();
      effectsBus.connect(context.destination);
      try {
        var source = context.createMediaElementSource(music);
        musicBus = context.createGain();
        source.connect(musicBus);
        musicBus.connect(context.destination);
        music.volume = 1;
      } catch (error) {}
      updateLevels();
    } catch (error) {}
  }

  function syncMusic() {
    if (!interacted || !settings.music || !settings.musicVolume || document.hidden) {
      music.pause();
      return;
    }
    if (selectedTrack !== settings.track) {
      selectedTrack = settings.track;
      music.src = 'assets/music/' + selectedTrack + '.mp3';
    }
    if (music.paused) {
      var playback = music.play();
      if (playback) playback.catch(function () {});
    }
  }

  function unlock() {
    interacted = true;
    if ((settings.music && settings.musicVolume) || (settings.effects && settings.effectsVolume)) {
      setupAudio();
      if (context && context.state !== 'running') context.resume().catch(function () {});
    }
    syncMusic();
  }

  function applyPreferences() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch (error) {}
    updateLevels();
    unlock();
  }

  function setPreferences(next) {
    Object.keys(settings).forEach(function (key) { settings[key] = next[key]; });
    applyPreferences();
  }

  function musicPlaying() {
    return settings.music && settings.musicVolume > 0 && !music.paused;
  }

  function toggleMusic() {
    settings.music = !musicPlaying();
    if (settings.music && settings.musicVolume === 0) settings.musicVolume = defaultVolume;
    applyPreferences();
  }

  function onMusicChange(listener) {
    ['play', 'playing', 'pause', 'error', 'emptied'].forEach(function (event) {
      music.addEventListener(event, listener);
    });
  }

  function playCue(name) {
    if (!settings.effects || !settings.effectsVolume || document.hidden) return;
    setupAudio();
    if (!effectsBus) return;

    function playNotes() {
      if (!settings.effects || !settings.effectsVolume || document.hidden) return;
      var now = context.currentTime + .01;
      cues[name].forEach(function (note) {
        var start = now + note[1];
        var duration = note[2];
        var level = context.createGain();
        var voice = context.createOscillator();
        var pitch = 440 * Math.pow(2, (note[0] - 69) / 12);
        voice.type = name === 'retry' && note[0] === 65 ? 'sine' : 'triangle';
        voice.frequency.setValueAtTime(pitch, start);
        if (name === 'retry') voice.frequency.exponentialRampToValueAtTime(pitch * .88, start + duration);
        level.gain.setValueAtTime(.001, start);
        level.gain.exponentialRampToValueAtTime(note[3], start + .016);
        level.gain.exponentialRampToValueAtTime(.001, start + duration);
        voice.connect(level);
        level.connect(effectsBus);
        voice.start(start);
        voice.stop(start + duration);
        voice.onended = function () {
          voice.disconnect();
          level.disconnect();
        };
      });
    }

    if (context.state === 'running') playNotes();
    else context.resume().then(playNotes).catch(function () {});
  }

  restore();
  updateLevels();
  document.addEventListener('visibilitychange', syncMusic);
  window.gameAudio = {
    preferences: settings,
    tracks: tracks,
    setPreferences: setPreferences,
    musicPlaying: musicPlaying,
    toggleMusic: toggleMusic,
    onMusicChange: onMusicChange,
    unlock: unlock,
    playCue: playCue
  };
})();
