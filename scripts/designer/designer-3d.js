// ============================================================
// scripts/designer/designer-3d.js — معاينة 3D للكوب (A3M Designer V4)
// يتحمّل فقط لما الزبون يشغّل "منظر ثلاثي الأبعاد" (يحتاج three.js r128).
// الكوب مبني بالكود (Lathe + Tube) بأسطح ناعمة، والتصميم ملفوف عليه كـ texture.
// window.A3M3D = { mount, unmount, update, face, spin, theme }
// ============================================================
(function () {
  "use strict";
  if (!window.THREE) return;
  var THREE = window.THREE;

  var R = 41, H = 95;          // نصف القطر والارتفاع بالمليمتر (نفس المصمم)
  var renderer, scene, camera, group, body, band, handle, inner, shadow, tex, raf = 0, box = null, ro = null;
  var yaw = 0, pitch = 0.22, targetYaw = null, vYaw = 0, dist = 420, spinning = false, last = 0;

  function init() {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.setClearColor(0x000000, 0);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(26, 1, 1, 3000);

    // بيئة إضاءة ناعمة (استوديو) للانعكاسات على السيراميك
    var envScene = new THREE.Scene();
    var room = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), new THREE.MeshBasicMaterial({ color: 0x6b6f80, side: THREE.BackSide }));
    envScene.add(room);
    function softbox(w, h, x, y, z, ry, c) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c || 0xffffff, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
    }
    softbox(60, 30, -30, 30, 40, 0, 0xffffff);
    softbox(40, 60, 45, 10, 20, 0, 0xf2f2ff);
    softbox(80, 20, 0, 48, 0, 0, 0xffffff);
    softbox(30, 30, 0, -10, -48, 0, 0x9aa0c0);
    var pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(envScene, 0.04).texture;
    pm.dispose();

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8fa8, 0.35));
    var key = new THREE.DirectionalLight(0xffffff, 0.75); key.position.set(-120, 200, 220); scene.add(key);
    var rim = new THREE.DirectionalLight(0xdde3ff, 0.45); rim.position.set(200, 120, -160); scene.add(rim);

    group = new THREE.Group(); scene.add(group);

    // جسم الكوب: مقطع جانبي يدور حول المحور (حواف وقاع مدوّرة)
    var prof = [
      [0, 0], [30, 0], [36.5, 0.4], [39.6, 1.6], [40.8, 4], [41, 7], [41, 92.6], [41.1, 94], [40.6, 95], [39.6, 95.2],
      [38.7, 94.6], [38.4, 93], [38.4, 10], [37.6, 7.6], [34, 6.6], [0, 6.6]
    ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide, envMapIntensity: 0.8 });
    body = new THREE.Mesh(new THREE.LatheGeometry(prof, 128), bodyMat);
    group.add(body);

    // شريط الطباعة: أسطوانة فوق الجسم مباشرة تحمل التصميم (شفافة خارج التصميم)
    tex = new THREE.CanvasTexture(document.createElement("canvas"));
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    // التصميم: مادة أقل لمعة حتى تبان الألوان صحيحة (الانعكاس يجي من طبقة الجسم تحت)
    var bandMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.35, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    band = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, H, 160, 1, true, Math.PI, Math.PI * 2), bandMat);
    band.position.y = H / 2;
    group.add(band);

    // المقبض: أنبوب ناعم على شكل C بمقطع بيضاوي
    var curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(38, 80, 0), new THREE.Vector3(52, 81.5, 0), new THREE.Vector3(64, 74, 0), new THREE.Vector3(68.5, 56, 0),
      new THREE.Vector3(65, 36, 0), new THREE.Vector3(53, 24, 0), new THREE.Vector3(38, 22, 0)
    ], false, "catmullrom", 0.5);
    handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 5.4, 32, false), bodyMat);
    handle.scale.z = 0.78;
    group.add(handle);

    // ظل تحت الكوب
    var sc = document.createElement("canvas"); sc.width = sc.height = 256;
    var sx = sc.getContext("2d"), g = sx.createRadialGradient(128, 128, 10, 128, 128, 128);
    g.addColorStop(0, "rgba(10,12,30,.42)"); g.addColorStop(0.5, "rgba(10,12,30,.16)"); g.addColorStop(1, "rgba(10,12,30,0)");
    sx.fillStyle = g; sx.fillRect(0, 0, 256, 256);
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(190, 150), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(10, 0.05, 0);
    scene.add(shadow);

    // التحكم بالسحب
    var el = renderer.domElement, down = null;
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", function (e) { down = { x: e.clientX, y: e.clientY, yaw: yaw, pitch: pitch, t: performance.now() }; el.setPointerCapture(e.pointerId); targetYaw = null; vYaw = 0; });
    el.addEventListener("pointermove", function (e) {
      if (!down) return;
      var nyaw = down.yaw + (e.clientX - down.x) * 0.0105;
      vYaw = (nyaw - yaw) * 60; yaw = nyaw;
      pitch = Math.max(-0.35, Math.min(0.7, down.pitch + (e.clientY - down.y) * 0.006));
    });
    var up = function () { down = null; };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", function (e) { e.preventDefault(); dist = Math.max(190, Math.min(620, dist * Math.pow(1.0012, e.deltaY))); }, { passive: false });
  }

  function fit() {
    if (!box) return;
    var w = box.clientWidth || 1, h = box.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function loop(t) {
    raf = requestAnimationFrame(loop);
    var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
    if (targetYaw != null) {
      var d = targetYaw - yaw; yaw += d * Math.min(1, dt * 7);
      if (Math.abs(d) < 0.002) { yaw = targetYaw; targetYaw = null; }
    } else if (spinning) yaw += dt * 0.7;
    else if (Math.abs(vYaw) > 0.01) { yaw += vYaw * dt; vYaw *= Math.pow(0.04, dt); }
    group.rotation.y = -yaw;
    // الكاميرا تدور حول الكوب بزاوية الميل
    var ty = H * 0.48, aspectBoost = camera.aspect < 0.9 ? 1.35 / camera.aspect : 1;
    var dd = dist * aspectBoost;
    camera.position.set(0, ty + Math.sin(pitch) * dd, Math.cos(pitch) * dd);
    camera.lookAt(0, ty - 4, 0);
    group.position.x = -12; shadow.position.x = -2;
    renderer.render(scene, camera);
  }

  window.A3M3D = {
    mount: function (container) {
      if (!renderer) init();
      box = container;
      if (renderer.domElement.parentNode !== box) box.appendChild(renderer.domElement);
      fit();
      if (window.ResizeObserver) { if (ro) ro.disconnect(); ro = new ResizeObserver(fit); ro.observe(box); }
      if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
    },
    unmount: function () {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (ro) { ro.disconnect(); ro = null; }
      spinning = false;
    },
    update: function (canvas, color) {
      if (!renderer) return;
      tex.image = canvas; tex.needsUpdate = true;
      var c = new THREE.Color(color || "#ffffff");
      body.material.color.copy(c).convertSRGBToLinear();
    },
    face: function (id) {
      // نختار أقصر طريق للوجه المطلوب
      var want = id === "back" ? Math.PI : 0, cur = yaw;
      var k = Math.round((cur - want) / (Math.PI * 2));
      targetYaw = want + k * Math.PI * 2; vYaw = 0;
    },
    spin: function (on) { spinning = !!on; if (on) targetYaw = null; },
    theme: function () {},
    snapshot: function () { return renderer ? renderer.domElement.toDataURL("image/png") : null; }
  };
})();
