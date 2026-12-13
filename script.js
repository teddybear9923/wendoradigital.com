(function () {
  'use strict';

  var doc = document.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reduceMQ.matches;

  /* ---------- Page load ---------- */
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { doc.classList.add('is-loaded'); });
  });

  var yearEl = document.querySelector('.year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- Perlin noise (2D) ---------- */
  var perm = new Uint8Array(512);
  (function () {
    var p = new Uint8Array(256), i, j, t;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { j = (Math.random() * (i + 1)) | 0; t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();
  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function grad(h, x, y) {
    switch (h & 7) {
      case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
      case 4: return x; case 5: return -x; case 6: return y; default: return -y;
    }
  }
  function noise(x, y) {
    var X = Math.floor(x), Y = Math.floor(y);
    x -= X; y -= Y; X &= 255; Y &= 255;
    var u = fade(x), v = fade(y);
    var a = perm[X] + Y, b = perm[X + 1] + Y;
    var n00 = grad(perm[a], x, y), n10 = grad(perm[b], x - 1, y);
    var n01 = grad(perm[a + 1], x, y - 1), n11 = grad(perm[b + 1], x - 1, y - 1);
    var nx0 = n00 + u * (n10 - n00), nx1 = n01 + u * (n11 - n01);
    return nx0 + v * (nx1 - nx0); // ~[-1,1]
  }

  /* ---------- Hero flow field ---------- */
  var hero = document.querySelector('.hero');
  var canvas = document.querySelector('.hero__canvas');
  if (canvas && canvas.getContext) initFlow();

  function initFlow() {
    var ctx = canvas.getContext('2d', { alpha: false });
    var W = 0, H = 0, dpr = 1, particles = [], count = 0;
    var running = false, visible = true, rafId = 0, t = 0;
    var SCALE = 0.0021, SPEED = 1.35, RADIUS = 170;
    var mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, active: false };
    var TAU = Math.PI * 2;

    function spawn(p, anywhere) {
      p.x = Math.random() * W;
      p.y = Math.random() * H;
      p.px = p.x; p.py = p.y;
      p.life = anywhere ? Math.random() * 260 : 120 + Math.random() * 240;
      return p;
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      RADIUS = Math.max(110, Math.min(220, W * 0.14));
      count = Math.round(Math.min(1100, Math.max(260, (W * H) / 1500)));
      particles = [];
      for (var i = 0; i < count; i++) {
        var p = spawn({}, true);
        p.lime = Math.random() < 0.28;
        particles.push(p);
      }
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, W, H);
      if (reduced) drawStatic();
    }

    function step(p) {
      var n = noise(p.x * SCALE, p.y * SCALE + t) + 0.5 * noise(p.x * SCALE * 2.3 - t * 0.7, p.y * SCALE * 2.3);
      var a = n * TAU * 1.1;
      var vx = Math.cos(a) * SPEED, vy = Math.sin(a) * SPEED;

      if (mouse.active) {
        var dx = p.x - mouse.x, dy = p.y - mouse.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < RADIUS * RADIUS && d2 > 0.01) {
          var d = Math.sqrt(d2), f = 1 - d / RADIUS;
          f = f * f;
          var nx = dx / d, ny = dy / d;
          // push outward and swirl tangentially -> lines bend around the cursor
          vx += (nx * 3.2 - ny * 2.4) * f * SPEED;
          vy += (ny * 3.2 + nx * 2.4) * f * SPEED;
        }
      }
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy;
      p.life--;
      if (p.life <= 0 || p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) {
        spawn(p, false);
        return false;
      }
      return true;
    }

    function drawParticles(limeAlpha, whiteAlpha) {
      var i, p;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (i = 0; i < count; i++) {
        p = particles[i];
        if (!p.lime) continue;
        if (step(p)) { ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); }
      }
      ctx.strokeStyle = 'rgba(198,255,0,' + limeAlpha + ')';
      ctx.stroke();
      ctx.beginPath();
      for (i = 0; i < count; i++) {
        p = particles[i];
        if (p.lime) continue;
        if (step(p)) { ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); }
      }
      ctx.strokeStyle = 'rgba(255,255,255,' + whiteAlpha + ')';
      ctx.stroke();
    }

    function frame() {
      rafId = 0;
      if (!running) return;
      mouse.x += (mouse.tx - mouse.x) * 0.18;
      mouse.y += (mouse.ty - mouse.y) * 0.18;
      t += 0.0016;
      ctx.fillStyle = 'rgba(10,10,10,0.075)';
      ctx.fillRect(0, 0, W, H);
      drawParticles(0.75, 0.32);
      rafId = requestAnimationFrame(frame);
    }

    function drawStatic() {
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(0, 0, W, H);
      mouse.active = false;
      for (var s = 0; s < 150; s++) drawParticles(0.07, 0.035);
    }

    function start() {
      if (reduced || running || !visible || document.hidden) return;
      running = true;
      if (!rafId) rafId = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }

    // pointer / touch
    function setPointer(e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) { mouse.active = false; return; }
      if (!mouse.active) { mouse.x = x; mouse.y = y; }
      mouse.tx = x; mouse.ty = y; mouse.active = true;
    }
    window.addEventListener('pointermove', setPointer, { passive: true });
    window.addEventListener('pointerdown', setPointer, { passive: true });
    window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') mouse.active = false; }, { passive: true });
    window.addEventListener('pointercancel', function () { mouse.active = false; }, { passive: true });
    document.addEventListener('mouseleave', function () { mouse.active = false; });

    var rT;
    var lastW = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rT);
      rT = setTimeout(function () {
        // avoid reinit on mobile URL-bar height jitter
        var w = canvas.getBoundingClientRect().width;
        var h = canvas.getBoundingClientRect().height;
        if (Math.abs(w - lastW) < 2 && Math.abs(h - H) < 120) return;
        lastW = w;
        resize();
      }, 150);
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start(); else stop();
      }, { threshold: 0 }).observe(hero);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    var onMQ = function (e) {
      reduced = e.matches;
      if (reduced) { stop(); drawStatic(); } else start();
    };
    if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', onMQ);
    else if (reduceMQ.addListener) reduceMQ.addListener(onMQ);

    resize();
    lastW = W;
    start();
  }

  /* ---------- Custom cursor ---------- */
  var cursor = document.querySelector('.cursor');
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (cursor && fine) {
    doc.classList.add('has-cursor');
    var cx = -100, cy = -100, tx = -100, ty = -100, cRaf = 0;
    var loop = function () {
      cx += (tx - cx) * (reduced ? 1 : 0.2);
      cy += (ty - cy) * (reduced ? 1 : 0.2);
      cursor.style.transform = 'translate3d(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px,0)';
      if (Math.abs(tx - cx) > 0.1 || Math.abs(ty - cy) > 0.1) cRaf = requestAnimationFrame(loop);
      else cRaf = 0;
    };
    window.addEventListener('mousemove', function (e) {
      tx = e.clientX; ty = e.clientY;
      if (cx < -50) { cx = tx; cy = ty; }
      cursor.classList.add('is-on');
      var el = e.target;
      var interactive = el.closest && el.closest('a, button, .service');
      cursor.classList.toggle('is-hover', !!interactive);
      cursor.classList.toggle('is-inv', !!(el.closest && el.closest('.contact, .marquee, .service, .btn--lime')));
      if (!cRaf) cRaf = requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener('mouseleave', function () { cursor.classList.remove('is-on'); });
    window.addEventListener('mousedown', function () { cursor.classList.add('is-down'); });
    window.addEventListener('mouseup', function () { cursor.classList.remove('is-down'); });
  }

  /* ---------- Scroll reveals ---------- */
  var targets = document.querySelectorAll('.bignum, .reveal, .contact');
  if (reduced || !('IntersectionObserver' in window)) {
    for (var i = 0; i < targets.length; i++) targets[i].classList.add('in');
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
    for (var k = 0; k < targets.length; k++) io.observe(targets[k]);
  }
})();
