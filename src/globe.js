/* Evanssion hero globe — animated threat-defense globe.
   Expects Three.js r128 loaded globally (window.THREE) and a container #hero-globe.
   Respects prefers-reduced-motion: renders a single static frame. */
(function () {
  'use strict';

  var COLORS = {
    bg: 0x0A0B0E,
    accent: 0xFF8A4C,
    fg2: 0xA6A8AF,
    globeOcean: 0x14161B,
    shield: 0xFF8A4C
  };

  /* ---------- World map texture (stippled continents) ---------- */
  function createWorldMapTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#14161B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    var continents = [
      [[-168,65],[-130,70],[-95,72],[-80,70],[-60,58],[-52,47],[-70,42],[-80,25],[-97,26],[-105,20],[-115,30],[-125,40],[-130,55],[-168,65]],
      [[-80,10],[-60,10],[-50,0],[-35,-5],[-38,-22],[-48,-25],[-58,-35],[-65,-45],[-72,-52],[-75,-45],[-70,-30],[-80,-5],[-80,10]],
      [[-10,36],[0,44],[10,45],[20,40],[28,41],[30,45],[40,48],[30,60],[20,70],[5,62],[-5,58],[-10,36]],
      [[-17,15],[0,35],[10,37],[32,31],[35,15],[43,12],[51,12],[42,-2],[40,-15],[35,-25],[25,-34],[18,-35],[12,-18],[8,4],[-17,15]],
      [[30,45],[60,45],[90,50],[120,50],[145,45],[160,60],[180,65],[170,70],[140,75],[100,78],[70,75],[50,70],[40,60],[30,45]],
      [[68,24],[72,20],[77,8],[80,13],[88,22],[92,22],[88,26],[78,30],[68,24]],
      [[95,20],[105,10],[115,5],[120,-5],[130,-8],[140,-5],[145,5],[135,15],[120,20],[105,22],[95,20]],
      [[113,-22],[120,-18],[130,-12],[142,-11],[153,-25],[150,-38],[140,-38],[125,-33],[115,-35],[113,-22]],
      [[-45,60],[-20,70],[-18,82],[-40,84],[-58,80],[-55,68],[-45,60]],
      [[-180,-70],[180,-70],[180,-90],[-180,-90],[-180,-70]]
    ];

    ctx.fillStyle = '#FF8A4C';
    continents.forEach(function (poly) {
      ctx.beginPath();
      poly.forEach(function (pt, i) {
        var x = (pt[0] + 180) / 360 * canvas.width;
        var y = (90 - pt[1]) / 180 * canvas.height;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
    });

    // Dot-matrix punch-out for tech look
    ctx.globalCompositeOperation = 'destination-out';
    for (var y = 0; y < canvas.height; y += 14) {
      for (var x = 0; x < canvas.width; x += 14) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    // Lat/long grid
    ctx.strokeStyle = 'rgba(255, 138, 76, 0.1)';
    ctx.lineWidth = 1;
    for (var lon = -180; lon <= 180; lon += 30) {
      var gx = (lon + 180) / 360 * canvas.width;
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, canvas.height); ctx.stroke();
    }
    for (var lat = -90; lat <= 90; lat += 30) {
      var gy = (90 - lat) / 180 * canvas.height;
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(canvas.width, gy); ctx.stroke();
    }

    var texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  /* ---------- Threat sprite textures ---------- */
  function createThreatTexture(type) {
    var canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);

    if (type === 'worm') {
      ctx.strokeStyle = '#FF4444';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(12, 32);
      ctx.quadraticCurveTo(24, 20, 32, 32);
      ctx.quadraticCurveTo(40, 44, 52, 32);
      ctx.stroke();
      ctx.fillStyle = '#FF4444';
      ctx.beginPath(); ctx.arc(52, 32, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0A0B0E';
      ctx.beginPath(); ctx.arc(54, 30, 1.5, 0, Math.PI * 2); ctx.arc(54, 34, 1.5, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'code') {
      ctx.fillStyle = '#FF4444';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('</>', 32, 32);
    } else if (type === 'hacker') {
      ctx.fillStyle = '#FF4444';
      ctx.beginPath(); ctx.arc(32, 32, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0A0B0E';
      ctx.fillRect(18, 24, 28, 14);
      ctx.fillStyle = '#FF8A4C';
      ctx.beginPath(); ctx.arc(25, 31, 3, 0, Math.PI * 2); ctx.arc(39, 31, 3, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'virus') {
      ctx.strokeStyle = '#FF4444';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(32, 32, 14, 0, Math.PI * 2); ctx.stroke();
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14);
        ctx.lineTo(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22);
        ctx.stroke();
      }
      ctx.fillStyle = '#FF4444';
      ctx.beginPath(); ctx.arc(32, 32, 5, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'skull') {
      ctx.fillStyle = '#FF4444';
      ctx.beginPath(); ctx.arc(32, 28, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(24, 40, 16, 10);
      ctx.fillStyle = '#0A0B0E';
      ctx.beginPath(); ctx.arc(26, 26, 4, 0, Math.PI * 2); ctx.arc(38, 26, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(26, 44, 3, 4); ctx.fillRect(31, 44, 3, 4); ctx.fillRect(36, 44, 3, 4);
    }

    var texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  /* ---------- Shield impact texture ---------- */
  function createShieldImpactTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    var cx = 64, cy = 64;

    ctx.strokeStyle = '#FF8A4C';
    ctx.lineWidth = 3;
    [50, 30].forEach(function (r) {
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        var x = cx + Math.cos(a) * r;
        var y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    });

    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(48, 64); ctx.lineTo(58, 76); ctx.lineTo(82, 48);
    ctx.stroke();

    var texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  /* ---------- Init ---------- */
  function init() {
    var container = document.getElementById('hero-globe');
    if (!container || !window.THREE) return;

    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    camera.position.z = 4;

    function resize() {
      var w = container.clientWidth || 600;
      var h = container.clientHeight || 400;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    // Lights
    scene.add(new THREE.AmbientLight(0x606060, 0.8));
    var keyLight = new THREE.PointLight(COLORS.accent, 1.2, 100);
    keyLight.position.set(5, 3, 5);
    scene.add(keyLight);
    var fillLight = new THREE.PointLight(0x8899ff, 0.4, 50);
    fillLight.position.set(-3, -2, 3);
    scene.add(fillLight);

    // Starfield
    var starGeo = new THREE.BufferGeometry();
    var starCount = 800;
    var starPos = new Float32Array(starCount * 3);
    var starCol = new Float32Array(starCount * 3);
    var col = new THREE.Color();
    for (var i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 60;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 60;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
      col.setHex(Math.random() > 0.85 ? COLORS.accent : 0xffffff);
      starCol[i * 3] = col.r; starCol[i * 3 + 1] = col.g; starCol[i * 3 + 2] = col.b;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.04, vertexColors: true, transparent: true, opacity: 0.4 }));
    scene.add(stars);

    // Globe
    var globeGroup = new THREE.Group();
    scene.add(globeGroup);
    var globe = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 64),
      new THREE.MeshPhongMaterial({ map: createWorldMapTexture(), emissive: 0x0A0B0E, shininess: 20, specular: COLORS.accent })
    );
    globeGroup.add(globe);
    var atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 32, 32),
      new THREE.MeshBasicMaterial({ color: COLORS.accent, transparent: true, opacity: 0.06, side: THREE.BackSide })
    );
    globeGroup.add(atmosphere);

    // Shield
    var shieldGroup = new THREE.Group();
    scene.add(shieldGroup);
    var shieldMat = new THREE.MeshBasicMaterial({ color: COLORS.shield, wireframe: true, transparent: true, opacity: 0.25 });
    shieldGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 2), shieldMat));
    var shieldGlowMat = new THREE.MeshBasicMaterial({ color: COLORS.shield, transparent: true, opacity: 0.06, side: THREE.BackSide });
    shieldGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.35, 32, 32), shieldGlowMat));

    var ringGeo = new THREE.TorusGeometry(1.5, 0.012, 8, 100);
    var ring1 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: COLORS.accent, transparent: true, opacity: 0.4 }));
    ring1.rotation.x = Math.PI / 2;
    shieldGroup.add(ring1);
    var ring2 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: COLORS.accent, transparent: true, opacity: 0.2 }));
    ring2.rotation.x = Math.PI / 4; ring2.rotation.y = Math.PI / 4;
    shieldGroup.add(ring2);
    var ring3 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: COLORS.accent, transparent: true, opacity: 0.12 }));
    ring3.rotation.x = -Math.PI / 4; ring3.rotation.z = Math.PI / 4;
    shieldGroup.add(ring3);

    // Threat sprites
    var threatTypes = ['worm', 'code', 'hacker', 'virus', 'skull'];
    var threatTextures = {};
    threatTypes.forEach(function (t) { threatTextures[t] = createThreatTexture(t); });
    var impactTexture = createShieldImpactTexture();

    var MAX_ATTACKS = 18;
    var attacks = [];
    var impacts = [];

    function spawnAttack() {
      var type = threatTypes[Math.floor(Math.random() * threatTypes.length)];
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: threatTextures[type], transparent: true, opacity: 0.9, depthWrite: false }));
      sprite.scale.set(0.15, 0.15, 1);
      var theta = Math.random() * Math.PI * 2;
      var phi = Math.acos(2 * Math.random() - 1);
      var dist = 6 + Math.random() * 4;
      var x = dist * Math.sin(phi) * Math.cos(theta);
      var y = dist * Math.sin(phi) * Math.sin(theta);
      var z = dist * Math.cos(phi);
      sprite.position.set(x, y, z);
      var speed = 0.02 + Math.random() * 0.025;
      var len = Math.sqrt(x * x + y * y + z * z);
      attacks.push({ sprite: sprite, vx: -x / len * speed, vy: -y / len * speed, vz: -z / len * speed, rot: (Math.random() - 0.5) * 0.05 });
      scene.add(sprite);
    }

    for (var s = 0; s < MAX_ATTACKS; s++) {
      spawnAttack();
      attacks[attacks.length - 1].sprite.position.multiplyScalar(0.2 + Math.random() * 0.8);
    }

    function createImpact(x, y, z) {
      if (impacts.length >= 10) return;
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: impactTexture, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.position.set(x, y, z);
      sprite.scale.set(0.3, 0.3, 1);
      scene.add(sprite);
      var ring = new THREE.Mesh(
        new THREE.RingGeometry(0.1, 0.15, 32),
        new THREE.MeshBasicMaterial({ color: COLORS.accent, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
      );
      ring.position.set(x, y, z);
      ring.lookAt(0, 0, 0);
      scene.add(ring);
      impacts.push({ sprite: sprite, ring: ring, life: 1 });
    }

    var shieldFlash = 0;
    var spawnTimer = 0;
    var clock = new THREE.Clock();

    function frame() {
      var delta = Math.min(clock.getDelta(), 0.1);
      var time = clock.getElapsedTime();

      globeGroup.rotation.y += 0.0015;
      shieldGroup.rotation.y -= 0.0006;
      shieldGroup.rotation.x = Math.sin(time * 0.2) * 0.06;
      shieldGroup.rotation.z = Math.cos(time * 0.15) * 0.04;
      ring1.rotation.z += 0.002;
      ring2.rotation.z -= 0.0015;
      ring3.rotation.y += 0.0015;
      stars.rotation.y += 0.00008;

      spawnTimer += delta;
      if (spawnTimer > 1.2 && attacks.length < MAX_ATTACKS) { spawnTimer = 0; spawnAttack(); }

      for (var i = attacks.length - 1; i >= 0; i--) {
        var atk = attacks[i];
        var p = atk.sprite.position;
        p.x += atk.vx; p.y += atk.vy; p.z += atk.vz;
        atk.sprite.material.rotation += atk.rot * delta;
        var d = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
        if (d < 1.55 && d > 1.25) {
          var n = 1.4 / d;
          createImpact(p.x * n, p.y * n, p.z * n);
          shieldFlash = 1;
          scene.remove(atk.sprite);
          atk.sprite.material.dispose();
          attacks.splice(i, 1);
        } else if (d < 1.2) {
          scene.remove(atk.sprite);
          atk.sprite.material.dispose();
          attacks.splice(i, 1);
        }
      }

      for (var j = impacts.length - 1; j >= 0; j--) {
        var im = impacts[j];
        im.life -= delta * 2;
        im.sprite.material.opacity = im.life;
        var sc = 0.3 + (1 - im.life) * 0.5;
        im.sprite.scale.set(sc, sc, 1);
        im.sprite.material.rotation += delta * 2;
        im.ring.scale.multiplyScalar(1 + delta * 5);
        im.ring.material.opacity = im.life * 0.8;
        if (im.life <= 0) {
          scene.remove(im.sprite); scene.remove(im.ring);
          im.sprite.material.dispose();
          im.ring.geometry.dispose(); im.ring.material.dispose();
          impacts.splice(j, 1);
        }
      }

      if (shieldFlash > 0) {
        shieldFlash -= delta * 2.5;
        var f = Math.max(0, shieldFlash);
        shieldMat.opacity = 0.25 + f * 0.5;
        shieldGlowMat.opacity = 0.06 + f * 0.25;
        ring1.material.opacity = 0.4 + f * 0.4;
        atmosphere.material.opacity = 0.06 + f * 0.15;
      } else {
        var pulse = Math.sin(time * 1.5) * 0.04;
        shieldMat.opacity = 0.25 + pulse;
        shieldGlowMat.opacity = 0.06 + pulse * 0.5;
        ring1.material.opacity = 0.4;
        atmosphere.material.opacity = 0.06;
      }
      var breathe = 1 + Math.sin(time * 2) * 0.012;
      shieldGroup.scale.set(breathe, breathe, breathe);

      renderer.render(scene, camera);
    }

    if (reducedMotion) {
      // Static frame only
      globeGroup.rotation.y = 0.5;
      renderer.render(scene, camera);
    } else {
      (function loop() {
        requestAnimationFrame(loop);
        frame();
      })();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
