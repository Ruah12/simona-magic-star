(function () {
  'use strict';

  var rainbow = ['#ff8ca6', '#ffc182', '#fff199', '#a3e9b0', '#8bd8fb', '#c0afff'];
  var sparkColors = ['#fff1bb', '#ffd579', '#ffc2dd', '#d7c0ff', '#9eeaff', '#c6ffd8'];
  var patterns = ['rainbow', 'stars', 'fireworks'];

  window.createCelebration = function (canvas) {
    var ctx = canvas.getContext('2d');
    var frame, width, height, scale, strength, kind;
    var started, lastDraw, nextWave, heroX, heroHead;
    var arches, sparks, launches;
    var remaining = [];
    var lastPattern;
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function clear() {
      window.cancelAnimationFrame(frame);
      kind = null;
      canvas.hidden = true;
    }

    function nextPattern() {
      if (!remaining.length) {
        remaining = patterns.slice();
        for (var i = remaining.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var pattern = remaining[i];
          remaining[i] = remaining[j];
          remaining[j] = pattern;
        }
        if (remaining[0] === lastPattern) remaining.push(remaining.shift());
      }
      lastPattern = remaining.shift();
      return lastPattern;
    }

    function star(x, y, size, angle, points) {
      ctx.beginPath();
      for (var i = 0; i < points * 2; i++) {
        var a = angle + i * Math.PI / points;
        var r = i % 2 ? size * .34 : size;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawRainbow(arch, time) {
      var age = time - arch.delay;
      if (age <= 0) return;
      var sweep = Math.min(1, age / .48);
      var opacity = (.64 + .28 * strength) * Math.min(1, age / .14);
      var line = Math.max(1.3, scale * (.004 + .004 * strength));
      ctx.lineCap = 'round';
      for (var i = 0; i < rainbow.length; i++) {
        var shift = line * (i - 2.5);
        ctx.beginPath();
        ctx.ellipse(width * .5, height * .52, width * arch.x - shift, height * arch.y - shift, 0, Math.PI, Math.PI * (1 + sweep));
        ctx.strokeStyle = rainbow[i];
        ctx.globalAlpha = opacity * .2;
        ctx.lineWidth = line * 2.5;
        ctx.stroke();
        ctx.globalAlpha = opacity;
        ctx.lineWidth = line + .35;
        ctx.stroke();
      }
    }

    function drawLaunch(launch, time) {
      var flight = (time - launch.start) / launch.flight;
      if (flight <= 0 || flight > 1) return;
      var y = launch.y + height * .29 * Math.pow(1 - flight, 1.5);
      ctx.globalAlpha = .9;
      ctx.strokeStyle = launch.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(launch.x, y + scale * .042);
      ctx.lineTo(launch.x, y);
      ctx.stroke();
      ctx.fillStyle = '#fff6d8';
      star(launch.x, y, scale * .015, flight, 4);
    }

    function drawSpark(spark, time) {
      var age = time - spark.start;
      if (age < 0 || age >= spark.life) return;
      var fade = 1 - age / spark.life;
      var x = spark.x + spark.vx * age;
      var y = spark.y + spark.vy * age + spark.gravity * age * age;
      if (spark.trail) {
        ctx.globalAlpha = .35 * fade;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = spark.color;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - spark.vx * .08, y - (spark.vy + 2 * spark.gravity * age) * .08);
        ctx.stroke();
      }
      ctx.globalAlpha = Math.min(1, fade * 2.1);
      ctx.fillStyle = spark.color;
      star(x, y, spark.size * (.57 + fade * .43), spark.angle + age, spark.points);
    }

    function draw(time) {
      ctx.clearRect(0, 0, width, height);
      arches.forEach(function (arch) { drawRainbow(arch, time); });
      launches.forEach(function (launch) { drawLaunch(launch, time); });
      sparks.forEach(function (spark) { drawSpark(spark, time); });
      ctx.globalAlpha = 1;
    }

    function paint(now) {
      var elapsed = (now - started) / 1000;
      if (kind === 'rainbow' && elapsed >= 2.2) {
        draw(2.2);
        return;
      }
      if (kind !== 'rainbow' && elapsed >= nextWave) {
        sparks = sparks.filter(function (spark) { return elapsed < spark.start + spark.life; });
        launches = launches.filter(function (launch) { return elapsed < launch.start + launch.flight; });
        wave(elapsed);
      }
      if (elapsed - lastDraw >= 1 / 30) {
        draw(elapsed);
        lastDraw = elapsed;
      }
      frame = window.requestAnimationFrame(paint);
    }

    function makeRainbow() {
      arches = [{x: .37, y: .38, delay: 0}, {x: .42, y: .42, delay: .14}, {x: .32, y: .34, delay: .24}]
        .slice(0, 1 + Math.floor(strength * 2));
      var count = 12 + Math.round(strength * 45);
      for (var i = 0; i < count; i++) {
        var angle = Math.PI * (1 + Math.random());
        sparks.push({
          x: width * (.5 + Math.cos(angle) * .37), y: height * (.52 + Math.sin(angle) * .38),
          vx: Math.cos(angle) * scale * .061, vy: Math.sin(angle) * scale * .12,
          gravity: scale * .06, start: .1 + (angle - Math.PI) * .15,
          life: .95 + Math.random() * .54, color: sparkColors[i % sparkColors.length],
          size: scale * (.006 + Math.random() * .009), angle: angle, points: 4
        });
      }
    }

    function makeStars(time) {
      var count = 10 + Math.round(strength * 40);
      for (var i = 0; i < count; i++) {
        sparks.push({
          x: width * (.07 + Math.random() * .86), y: height * (-.09 + .23 * Math.random()),
          vx: scale * (-.25 + Math.random() * .31), vy: scale * (.17 + Math.random() * .37),
          gravity: scale * .14, start: time + .04 + Math.random() * .76, life: 1 + Math.random() * .73,
          color: sparkColors[i % sparkColors.length], size: scale * (.009 + Math.random() * .019),
          angle: Math.random() * Math.PI, points: i % 3 ? 5 : 4, trail: true
        });
      }
    }

    function makeFireworks(time) {
      var center = Math.max(.17, Math.min(.81, heroX));
      var high = Math.max(.15, Math.min(.32, heroHead - .12));
      var sites = [[center, high], [center > .5 ? .28 : .72, .23], [.50, .27], [.18, .31], [.82, .42]];
      sites.slice(0, 1 + Math.floor(strength * 4)).forEach(function (site, index) {
        var x = width * site[0];
        var y = height * site[1];
        var color = sparkColors[(index + 1) % sparkColors.length];
        var start = time + .07 + index * .14;
        var flight = .29;
        launches.push({ x: x, y: y, start: start, flight: flight, color: color });
        var count = 10 + Math.round(strength * 18);
        for (var i = 0; i < count; i++) {
          var angle = 2 * Math.PI * i / count;
          var speed = scale * (.09 + Math.random() * (.14 + strength * .25));
          sparks.push({
            x: x, y: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            gravity: scale * .13, start: start + flight, life: .70 + Math.random() * .55,
            color: i % 5 ? color : '#fff8d5', size: scale * (.004 + Math.random() * .013),
            angle: angle, points: i % 5 ? 4 : 5, trail: true
          });
        }
      });
    }

    function wave(time) {
      if (kind === 'stars') {
        makeStars(time);
        nextWave = time + .82;
      } else {
        makeFireworks(time);
        nextWave = time + 1.25;
      }
    }

    function resize() {
      if (!kind) return;
      window.cancelAnimationFrame(frame);

      var scene = canvas.parentElement.getBoundingClientRect();
      width = scene.width;
      height = scene.height;
      if (!width || !height) {
        clear();
        return;
      }
      scale = Math.min(width, height);
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      canvas.hidden = false;

      arches = [];
      sparks = [];
      launches = [];
      if (kind === 'rainbow') makeRainbow();
      else wave(0);

      if (reducedMotion.matches) {
        draw(.93);
      } else {
        started = performance.now();
        lastDraw = -1;
        frame = window.requestAnimationFrame(paint);
      }
    }

    function play(percentage, x, head) {
      clear();
      if (!percentage || !ctx) return;
      strength = percentage / 100;
      kind = nextPattern();
      heroX = x;
      heroHead = head;
      resize();
    }

    return { play: play, clear: clear, resize: resize };
  };
})();
