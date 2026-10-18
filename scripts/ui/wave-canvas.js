/* ══════════════════════════════════════════════════════════
   wave-canvas.js — A3M Print
   Interactive brush/wave drawing effect between hero & store
   توضع هذا الملف في: scripts/ui/wave-canvas.js
   وتضيف في index.html قبل </body>:
     <script src="./scripts/ui/wave-canvas.js"></script>
══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var hero     = document.getElementById('heroSection');
    var products = document.getElementById('products');
    if (!hero || !products) return;

    /* ── Container ── */
    var zone = document.createElement('div');
    zone.id = 'a3m-wave-zone';
    zone.setAttribute('aria-hidden', 'true');
    products.parentNode.insertBefore(zone, products);

    /* ── Canvas ── */
    var canvas = document.createElement('canvas');
    zone.appendChild(canvas);
    var ctx = canvas.getContext('2d');

    /* ── State ── */
    var W = 0, H = 0;
    var mouse  = { x: 0, y: 0, px: 0, py: 0, inside: false };
    var trails = [];          // brush stroke segments
    var sparks = [];          // glowing sparks
    var inkBlobs = [];        // floating ink blobs (idle)
    var frameCount = 0;

    /* ── Brand palette ── */
    var BLUE_SHADES  = ['#1d4ed8','#2563eb','#3b82f6','#60a5fa','#93c5fd'];
    var GOLD_SHADES  = ['#92400e','#b45309','#c9a84c','#d4a853','#f0c060'];
    var ACCENT_OTHER = ['#7c3aed','#a78bfa','#06b6d4','#0ea5e9'];
    var ALL_COLORS   = BLUE_SHADES.concat(GOLD_SHADES).concat(ACCENT_OTHER);

    /* ── Resize ── */
    function resize() {
      W = canvas.width  = zone.offsetWidth;
      H = canvas.height = zone.offsetHeight;
      // pre-fill with theme background so no flash
      ctx.clearRect(0, 0, W, H);
    }

    /* ── Spawn brush trail segment ── */
    function spawnTrail(x, y, px, py) {
      var dx  = x - px;
      var dy  = y - py;
      var spd = Math.sqrt(dx * dx + dy * dy);
      if (spd < 1) return;

      var count = Math.min(Math.floor(spd / 4) + 3, 12);
      var isGold = Math.random() < 0.35;
      var palette = isGold ? GOLD_SHADES : BLUE_SHADES;

      for (var i = 0; i < count; i++) {
        var t = i / count;
        trails.push({
          x:     px + dx * t + (Math.random() - 0.5) * spd * 0.18,
          y:     py + dy * t + (Math.random() - 0.5) * spd * 0.18,
          vx:    (Math.random() - 0.5) * 0.4,
          vy:    (Math.random() - 0.5) * 0.3 - 0.15,
          r:     2.5 + Math.random() * (spd * 0.08 + 4),
          color: palette[Math.floor(Math.random() * palette.length)],
          life:  1,
          decay: 0.018 + Math.random() * 0.022,
          blur:  spd * 0.4 + 4,
          wave:  Math.random() * Math.PI * 2,
          wAmp:  (Math.random() - 0.5) * 1.2,
          wSpd:  0.04 + Math.random() * 0.06,
        });
      }

      /* speed sparks */
      if (spd > 12) {
        for (var j = 0; j < 4; j++) {
          var a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2.2;
          var sv = (spd * 0.06 + 1) * (0.5 + Math.random());
          sparks.push({
            x: x, y: y,
            vx: Math.cos(a) * sv,
            vy: Math.sin(a) * sv - 1,
            r:  1 + Math.random() * 3,
            color: ALL_COLORS[Math.floor(Math.random() * ALL_COLORS.length)],
            life: 1,
            decay: 0.03 + Math.random() * 0.04,
          });
        }
      }
    }

    /* ── Idle ink blobs ── */
    function spawnIdle() {
      if (mouse.inside) return;
      if (Math.random() > 0.04) return;
      var x = Math.random() * W;
      var y = H * 0.2 + Math.random() * H * 0.6;
      var col = ALL_COLORS[Math.floor(Math.random() * ALL_COLORS.length)];
      inkBlobs.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -0.2 - Math.random() * 0.5,
        r:  1.5 + Math.random() * 5,
        color: col,
        life: 0.5 + Math.random() * 0.4,
        decay: 0.004 + Math.random() * 0.005,
        pulse: Math.random() * Math.PI * 2,
        pulseSpd: 0.03 + Math.random() * 0.04,
      });
    }

    /* ── Draw loop ── */
    function draw() {
      frameCount++;
      /* gentle fade so old trails melt away */
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, 0, W, H);

      /* — Idle blobs — */
      spawnIdle();
      for (var i = inkBlobs.length - 1; i >= 0; i--) {
        var b = inkBlobs[i];
        b.pulse += b.pulseSpd;
        b.x += b.vx + Math.sin(b.pulse * 1.3) * 0.4;
        b.y += b.vy;
        b.life -= b.decay;
        if (b.life <= 0) { inkBlobs.splice(i, 1); continue; }
        var ba = b.life * 0.6;
        ctx.save();
        ctx.globalAlpha = ba;
        ctx.shadowColor = b.color;
        ctx.shadowBlur  = 18;
        ctx.fillStyle   = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * (0.8 + Math.sin(b.pulse) * 0.2), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      /* — Brush trail — */
      for (var j = trails.length - 1; j >= 0; j--) {
        var tr = trails[j];
        tr.wave += tr.wSpd;
        tr.x += tr.vx + Math.sin(tr.wave) * tr.wAmp;
        tr.y += tr.vy;
        tr.vx *= 0.97;
        tr.vy *= 0.97;
        tr.life -= tr.decay;
        if (tr.life <= 0) { trails.splice(j, 1); continue; }
        var a = tr.life * tr.life;
        ctx.save();
        ctx.globalAlpha  = a * 0.85;
        ctx.shadowColor  = tr.color;
        ctx.shadowBlur   = tr.blur * tr.life;
        ctx.fillStyle    = tr.color;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r * tr.life, 0, Math.PI * 2);
        ctx.fill();
        /* inner bright core */
        ctx.globalAlpha = a * 0.4;
        ctx.fillStyle   = '#fff';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r * tr.life * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      /* — Sparks — */
      for (var k = sparks.length - 1; k >= 0; k--) {
        var sp = sparks[k];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.04;  /* gravity */
        sp.life -= sp.decay;
        if (sp.life <= 0) { sparks.splice(k, 1); continue; }
        ctx.save();
        ctx.globalAlpha = sp.life;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur  = 8;
        ctx.fillStyle   = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      requestAnimationFrame(draw);
    }

    /* ── Events ── */
    zone.addEventListener('mouseenter', function (e) {
      mouse.inside = true;
      var rect = zone.getBoundingClientRect();
      mouse.x = mouse.px = e.clientX - rect.left;
      mouse.y = mouse.py = e.clientY - rect.top;
    });

    zone.addEventListener('mouseleave', function () {
      mouse.inside = false;
    });

    zone.addEventListener('mousemove', function (e) {
      var rect = zone.getBoundingClientRect();
      mouse.px = mouse.x;
      mouse.py = mouse.y;
      mouse.x  = e.clientX - rect.left;
      mouse.y  = e.clientY - rect.top;
      spawnTrail(mouse.x, mouse.y, mouse.px, mouse.py);
    });

    /* touch support */
    zone.addEventListener('touchmove', function (e) {
      e.preventDefault();
      var rect  = zone.getBoundingClientRect();
      var touch = e.touches[0];
      mouse.px = mouse.x;
      mouse.py = mouse.y;
      mouse.x  = touch.clientX - rect.left;
      mouse.y  = touch.clientY - rect.top;
      mouse.inside = true;
      spawnTrail(mouse.x, mouse.y, mouse.px, mouse.py);
    }, { passive: false });

    zone.addEventListener('touchend', function () {
      mouse.inside = false;
    });

    window.addEventListener('resize', resize, { passive: true });
    resize();
    draw();
  });
})();
