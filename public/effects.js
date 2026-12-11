(function () {
  'use strict';

  var rainbow = ['#ff839f', '#ffbf78', '#fff188', '#9bf1be', '#87ddff', '#ccabff'];
  var sparkColors = ['#fff2c4', '#ffdb72', '#ffc0ed', '#c9b4ff', '#93ecff', '#aff6cc'];

  window.createCelebration = function (canvas) {
    var ctx = canvas.getContext('2d');
    var frame, width, height, scale, strength, duration, started, arches, particles, fireworks;
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function clear() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      canvas.hidden = true;
    }

    function star(x, y, size, angle, bright) {
      var points = bright ? 10 : 8;
      ctx.beginPath();
      for (var i = 0; i < points; i++) {
        var a = angle + i * 2 * Math.PI / points;
        var r = i % 2 === 0 ? size : size * .32;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawRainbow(arch, time) {
      var since = time - arch.delay;
      if (since <= 0) return;
      var sweep = Math.min(1, since / .45);
      var opacity = (.53 + .34 * strength) * Math.min(1, since / .18) * Math.min(1, (duration - time) / .48);
      var line = Math.max(1.3, scale * (.004 + .004 * strength));
      var x = width * arch.x;
      var y = height * arch.y;
      ctx.lineCap = 'round';
      for (var i = 0; i < rainbow.length; i++) {
        var shift = line * (i - 2.5);
        ctx.beginPath();
        ctx.ellipse(x, y, width * arch.rx - shift, height * arch.ry - shift, 0, Math.PI, Math.PI * (1 + sweep));
        ctx.globalAlpha = opacity;
        ctx.strokeStyle = rainbow[i];
        ctx.lineWidth = line + .3;
        ctx.stroke();
      }
    }

    function drawLaunch(firework, time) {
      var flight = (time - firework.start) / firework.flight;
      if (flight <= 0 || flight > 1) return;
      var ascend = 1 - Math.pow(1 - flight, 1.5);
      var y = firework.y + height * .41 * (1 - ascend);
      ctx.globalAlpha = .85;
      ctx.strokeStyle = firework.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(firework.x - 4, y + scale * .046);
      ctx.lineTo(firework.x, y);
      ctx.stroke();
      ctx.fillStyle = '#fff4d3';
      star(firework.x, y, scale * .015, flight, false);
    }

    function draw(time) {
      ctx.clearRect(0, 0, width, height);
      arches.forEach(function (arch) { drawRainbow(arch, time); });
      if (!reducedMotion.matches) fireworks.forEach(function (item) { drawLaunch(item, time); });
      particles.forEach(function (particle) {
        var age = time - particle.start;
        if (age < 0 || age >= particle.life) return;
        var remaining = 1 - age / particle.life;
        var x = particle.x + particle.vx * age;
        var y = particle.y + particle.vy * age + scale * .19 * age * age;
        ctx.globalAlpha = Math.min(1, remaining * 2.4);
        ctx.fillStyle = particle.color;
        star(x, y, particle.size * (.53 + remaining * .47), particle.angle + age, particle.pointed);
      });
      ctx.globalAlpha = 1;
    }

    function paint(now) {
      var passed = (now - started) / 1000;
      if (passed >= duration) {
        clear();
        return;
      }
      draw(passed);
      frame = window.requestAnimationFrame(paint);
    }

    function addSpark(x, y, angle, speed, start, color, large) {
      particles.push({
        x: x, y: y, angle: angle, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        life: .68 + Math.random() * .65, start: start, color: color,
        size: scale * (.005 + Math.random() * (large ? .018 : .008)), pointed: large
      });
    }

    function play(percentage) {
      clear();
      if (!percentage || !ctx) return;

      var scene = canvas.parentElement.getBoundingClientRect();
      width = scene.width;
      height = scene.height;
      if (width <= 0 || height <= 0) return;
      scale = Math.min(width, height);
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      canvas.hidden = false;

      strength = percentage / 100;
      duration = 1.65 + strength * .58;
      arches = [
        {x: .50, y: .76, rx: .37, ry: .48, delay: 0},
        {x: .50, y: .76, rx: .31, ry: .41, delay: .11},
        {x: .50, y: .76, rx: .44, ry: .55, delay: .21},
        {x: .50, y: .76, rx: .25, ry: .33, delay: .27}
      ].slice(0, 1 + Math.floor(percentage / 33));
      particles = [];
      fireworks = [];
      var sparkCount = 8 + Math.round(strength * 78);
      for (var i = 0; i < sparkCount; i++) {
        var angle = Math.PI + Math.random() * Math.PI;
        addSpark(
          width * (.5 + Math.cos(angle) * .31),
          height * (.73 + Math.sin(angle) * .36),
          angle, scale * (.045 + Math.random() * .25),
          Math.random() * .55, sparkColors[i % sparkColors.length], i % 4 === 0
        );
      }
      var sites = [[.30, .28], [.72, .32], [.51, .21], [.17, .41], [.84, .41]];
      sites.slice(0, 1 + Math.floor(percentage / 25)).forEach(function (site, index) {
        var launch = { x: width * site[0], y: height * site[1], start: .06 + index * .16, flight: .32, color: sparkColors[(index + 1) % sparkColors.length] };
        fireworks.push(launch);
        var count = 8 + Math.round(strength * 17);
        for (var j = 0; j < count; j++) {
          var direction = 2 * Math.PI * j / count;
          var speed = scale * (.11 + Math.random() * (.055 + strength * .22));
          addSpark(launch.x, launch.y, direction, speed, launch.start + launch.flight, launch.color, j % 5 === 0);
        }
      });

      if (reducedMotion.matches) {
        draw(.82);
        frame = window.requestAnimationFrame(function hold(time) {
          if (!started) started = time;
          if (time - started < 750) frame = window.requestAnimationFrame(hold);
          else clear();
        });
        started = 0;
      } else {
        started = performance.now();
        frame = window.requestAnimationFrame(paint);
      }
    }

    return { play: play, clear: clear };
  };
})();
