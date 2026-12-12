(function () {
  'use strict';

  var walkLength = 520;
  var jumpLength = 610;
  var chewFrames = [
    [0, 0], [240, 1], [490, 2], [610, 3], [720, 2], [835, 3],
    [990, 1], [1240, 2], [1360, 3], [1470, 2], [1590, 3], [1730, 0]
  ];
  var chewLength = 2070;

  function recolorCape(image, color) {
    if (color === 'purple') return image;
    var layer = document.createElement('canvas');
    layer.width = image.width;
    layer.height = image.height;
    var ctx = layer.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    var pixels = ctx.getImageData(0, 0, layer.width, layer.height);
    var data = pixels.data;
    var mint = color === 'mint';
    for (var i = 0; i < data.length; i += 4) {
      var red = data[i];
      var green = data[i + 1];
      var blue = data[i + 2];
      var chroma = blue - green;
      if (!data[i + 3] || chroma < 29 || red < green || red >= blue) continue;
      var violet = (red - green) / chroma;
      var mix = Math.min(1, (chroma - 29) / 27, (violet - .29) / .15, (.91 - violet) / .15);
      if (mix <= 0) continue;
      var light = blue + (255 - blue) * .1;
      var dull = light - chroma * .8;
      var newBlue = dull + (light - dull) * (mint ? .65 : .40);
      data[i] += ((mint ? dull : light) - red) * mix;
      data[i + 1] += ((mint ? light : dull) - green) * mix;
      data[i + 2] += (newBlue - blue) * mix;
    }
    ctx.putImageData(pixels, 0, 0);
    return layer;
  }

  function atlas(name, cape) {
    var result = { name: name, cape: cape, image: null, settled: false };
    var source = 'assets/characters/' + name;
    result.ready = new Promise(function (resolve) {
      var image = new Image();
      var fallback = false;
      image.onload = function () {
        try { result.image = cape ? recolorCape(image, cape) : image; }
        catch (error) { result.image = image; }
        result.settled = true;
        resolve();
      };
      image.onerror = function () {
        if (!fallback) {
          fallback = true;
          image.src = source + '.png';
        } else {
          result.settled = true;
          resolve();
        }
      };
      image.src = source + '.webp';
    });
    return result;
  }

  function draw(canvas, ctx, track, pose) {
    if (track.pose === pose) return;
    track.pose = pose;
    var width = canvas.width;
    var height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(track.image, (pose % 4) * width, Math.floor(pose / 4) * height, width, height, 0, 0, width, height);
  }

  window.createCharacterMotion = function (hero, dog, bowl, reduceMotion) {
    var heroCanvas = hero.querySelector('canvas');
    var dogCanvas = dog.querySelector('canvas');
    var bite = bowl.querySelector('.bowl-bite');
    var character = heroCanvas.parentElement;
    var heroContext = heroCanvas.getContext('2d');
    var dogContext = dogCanvas.getContext('2d');
    var heroAtlas, dogAtlas, motion, frame, waiting;
    var answerNumber = 0;

    function setLook(avatar, cape, look) {
      var heroName = 'simona-' + avatar + '-motion';
      var dogName = 'omka' + (look === 'plain' ? '' : '-' + look) + '-eating';
      if (!heroAtlas || heroAtlas.name !== heroName || heroAtlas.cape !== cape) heroAtlas = atlas(heroName, cape);
      if (!dogAtlas || dogAtlas.name !== dogName) dogAtlas = atlas(dogName);
    }

    function settleHero() {
      heroCanvas.hidden = true;
      character.style.removeProperty('transform');
      hero.style.removeProperty('--jump-lift');
    }

    function reset() {
      answerNumber++;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(waiting);
      motion = null;
      hero.removeAttribute('data-drawn-motion');
      dog.removeAttribute('data-drawn-motion');
      settleHero();
      dogCanvas.hidden = true;
      bite.classList.remove('taking-bite');
    }

    function animateHero(elapsed) {
      var jump = elapsed - motion.walk;
      if (jump >= jumpLength * 3) {
        settleHero();
        hero.setAttribute('data-drawn-motion', 'finished');
        motion.hero = null;
        return;
      }

      var pose;
      var lift = 0;
      if (jump < 0) {
        pose = Math.floor(elapsed / 65) % 4;
      } else {
        var phase = (jump % jumpLength) / jumpLength;
        var flight = Math.min(1, Math.max(0, (phase - .16) / .66));
        lift = 4 * flight * (1 - flight);
        pose = phase < .16 ? 4 : phase < .36 ? 5 : phase < .78 ? 6 : 7;
      }
      draw(heroCanvas, heroContext, motion.hero, pose);
      hero.style.setProperty('--jump-lift', lift.toFixed(3));
      character.style.transform = 'translateY(' + (-motion.height * lift).toFixed(2) + '%)';
    }

    function animateDog(elapsed) {
      if (elapsed >= chewLength) {
        dogCanvas.hidden = true;
        dog.setAttribute('data-drawn-motion', 'finished');
        motion.dog = null;
        return;
      }
      var frameIndex = motion.dog.frame;
      while (frameIndex + 1 < chewFrames.length && elapsed >= chewFrames[frameIndex + 1][0]) frameIndex++;
      motion.dog.frame = frameIndex;
      var pose = chewFrames[frameIndex][1];
      if (pose === 1 && motion.dog.pose !== pose) {
        bite.classList.remove('taking-bite');
        void bite.offsetWidth;
        bite.classList.add('taking-bite');
      }
      draw(dogCanvas, dogContext, motion.dog, pose);
    }

    function tick(now) {
      // Advance in visible frames, including when an older tablet skips a refresh.
      motion.elapsed += Math.max(0, Math.min(65, now - motion.lastFrame));
      motion.lastFrame = now;
      if (motion.hero) animateHero(motion.elapsed);
      if (motion.dog) animateDog(motion.elapsed);
      if (motion.hero || motion.dog) frame = window.requestAnimationFrame(tick);
    }

    function start(walk, height, heroImage, dogImage) {
      if (!heroImage) hero.removeAttribute('data-drawn-motion');
      if (!dogImage) dog.removeAttribute('data-drawn-motion');
      if (!heroImage && !dogImage) return;

      motion = {
        elapsed: 0, lastFrame: performance.now(), walk: walk ? walkLength : 0, height: height,
        hero: heroImage ? { image: heroImage } : null,
        dog: dogImage ? { image: dogImage, frame: 0 } : null
      };
      if (motion.hero) {
        hero.setAttribute('data-drawn-motion', 'playing');
        animateHero(0);
        heroCanvas.hidden = false;
      }
      if (motion.dog) {
        dog.setAttribute('data-drawn-motion', 'playing');
        animateDog(0);
        dogCanvas.hidden = false;
      }
      frame = window.requestAnimationFrame(tick);
    }

    function play(walk, height) {
      if (reduceMotion()) return;
      var girl = heroContext && heroAtlas;
      var puppy = dogContext && dogAtlas;
      if ((!girl || girl.settled) && (!puppy || puppy.settled)) {
        start(walk, height, girl && girl.image, puppy && puppy.image);
        return;
      }

      var current = answerNumber;
      var began = performance.now();
      var started = false;
      if (girl) hero.setAttribute('data-drawn-motion', 'loading');
      if (puppy) dog.setAttribute('data-drawn-motion', 'loading');
      function onReady() {
        if (started || answerNumber !== current || reduceMotion()) return;
        started = true;
        window.clearTimeout(waiting);
        start(walk && performance.now() - began < 150, height, girl && girl.image, puppy && puppy.image);
      }
      waiting = window.setTimeout(onReady, 1500);
      Promise.all([girl && girl.ready, puppy && puppy.ready]).then(onReady);
    }

    return { setLook: setLook, play: play, reset: reset };
  };
})();
