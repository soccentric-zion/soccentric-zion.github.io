// Hero animation: one mathematical system per platform, picked by <canvas data-anim>.
// Every scene is driven by an algorithm (attractors, DFT, cellular automata, wave sums),
// upgraded with custom GLSL glowing particles, vertex-colored gradient trails, dynamic
// lighting, ambient orbital telemetry, mouse parallax, drag-to-orbit inertia, and click pulses.
// Falls back silently (the CSS disc returns) without WebGL or on data-saver.
const canvas = document.querySelector("canvas.hero3d");

async function start(canvas) {
  const [THREE, { Line2 }, { LineGeometry }, { LineMaterial }] = await Promise.all([
    import("three"), import("three/addons/lines/Line2.js"),
    import("three/addons/lines/LineGeometry.js"), import("three/addons/lines/LineMaterial.js")]);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const small = matchMedia("(max-width: 720px)").matches;
  const dpr = devicePixelRatio || 1;
  let ratio = small ? Math.min(dpr, 2) : Math.min(dpr * 1.75, 3);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0, 13.0);

  // Palette follows page CSS tokens so dark & light themes stay vivid and harmonious.
  const css = (v, fb = "#f5654a") => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || fb;
  const palette = () => ({
    a: new THREE.Color(css("--accent", "#f5654a")),
    b: new THREE.Color(css("--accent-2", "#9e9eff")),
    c: new THREE.Color(css("--accent-3", "#5fd39a")),
    ink: new THREE.Color(css("--ink", "#fafafa")),
    dark: document.documentElement.dataset.theme !== "light" &&
          (document.documentElement.dataset.theme === "dark" || matchMedia("(prefers-color-scheme: dark)").matches),
  });
  let pal = palette();

  const mats = [];
  const themeHooks = [];
  const onTheme = (fn) => themeHooks.push(fn);
  const mat = (Kind, token, opts = {}) => {
    const m = new Kind(opts);
    m.userData.token = token;
    mats.push(m);
    return m;
  };

  // Custom GLSL soft glowing circular particle material (crisp SDF disc + hot core + phase pulse)
  const makeGlowPointsMat = (baseSize = 18, opacity = 0.95) => {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uPixelRatio: { value: ratio },
        uSize: { value: baseSize },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uTime;
        uniform float uPulse;
        uniform float uPixelRatio;
        uniform float uSize;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float tw = 0.82 + 0.18 * sin(uTime * 2.8 + aPhase);
          vAlpha = tw;
          float s = uSize * aSize * (1.0 + uPulse * 0.45) * uPixelRatio / max(1.2, -mv.z);
          gl_PointSize = clamp(s, 1.5, 48.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uOpacity;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.04, d);
          float hot = smoothstep(0.24, 0.0, d);
          vec3 col = mix(vColor, vec3(1.0), hot * 0.55);
          float alpha = pow(core, 1.55) * vAlpha * uOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    onTheme(() => {
      m.blending = pal.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      m.needsUpdate = true;
    });
    return m;
  };

  const glowMats = [];
  const fats = [];
  const kit = {
    THREE,
    pal: () => pal,
    onTheme,
    A: (o) => mat(THREE.MeshStandardMaterial, "--accent", { roughness: 0.35, metalness: 0.25, ...o }),
    B: (o) => mat(THREE.MeshStandardMaterial, "--accent-2", { roughness: 0.3, metalness: 0.3, ...o }),
    C: (o) => mat(THREE.MeshStandardMaterial, "--accent-3", { roughness: 0.35, metalness: 0.25, ...o }),
    L: (token, o) => mat(THREE.LineBasicMaterial, token, { transparent: true, opacity: 0.8, ...o }),
    glowPoints(n, baseSize = 20, opacity = 0.95) {
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const sz = new Float32Array(n).fill(1);
      const ph = new Float32Array(n);
      for (let i = 0; i < n; i++) ph[i] = i * 0.37;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      g.setAttribute("aSize", new THREE.BufferAttribute(sz, 1));
      g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
      const m = makeGlowPointsMat(baseSize, opacity);
      glowMats.push(m);
      const pts = new THREE.Points(g, m);
      pts.frustumCulled = false;
      return { pts, g, pos, col, sz, ph, m };
    },
    fat(src, token, width = 2, opacity = 1, vertexColors = false) {
      const opts = { linewidth: width, transparent: opacity < 1, opacity, worldUnits: false, vertexColors };
      const m = vertexColors ? new LineMaterial(opts) : mat(LineMaterial, token, opts);
      if (vertexColors) mats.push(m);
      const line = new Line2(new LineGeometry(), m);
      line.frustumCulled = false;
      line.userData = { src, ver: -1, cver: -1, vertexColors };
      fats.push(line);
      return line;
    },
    orb(radius = 0.11, colorKey = "b", withLight = true) {
      const grp = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const shellMat = new THREE.MeshBasicMaterial({ color: pal[colorKey], transparent: true, opacity: 0.34, depthWrite: false });
      const haloMat = new THREE.MeshBasicMaterial({ color: pal[colorKey], transparent: true, opacity: 0.14, depthWrite: false });
      const ringGeo = new THREE.RingGeometry(radius * 1.6, radius * 1.9, 32);
      const ringMat = new THREE.MeshBasicMaterial({ color: pal[colorKey], side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false });
      grp.add(
        new THREE.Mesh(new THREE.SphereGeometry(radius * 0.65, 24, 18), coreMat),
        new THREE.Mesh(new THREE.SphereGeometry(radius * 1.25, 24, 18), shellMat),
        new THREE.Mesh(new THREE.SphereGeometry(radius * 2.1, 20, 16), haloMat),
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      grp.add(ring);
      let light = null;
      if (withLight) {
        light = new THREE.PointLight(pal[colorKey], 2.2, 6.5, 2);
        grp.add(light);
      }
      onTheme(() => {
        const col = pal[colorKey];
        shellMat.color.copy(col); haloMat.color.copy(col); ringMat.color.copy(col);
        if (light) light.color.copy(col);
      });
      grp.userData.ring = ring;
      return grp;
    },
  };

  const syncFats = () => fats.forEach((l) => {
    const a = l.userData.src.attributes.position;
    const c = l.userData.src.attributes.color;
    if (a.version !== l.userData.ver) {
      l.geometry.setPositions(a.array);
      l.userData.ver = a.version;
    }
    if (l.userData.vertexColors && c && c.version !== l.userData.cver) {
      l.geometry.setColors(c.array);
      l.userData.cver = c.version;
    }
  });

  // Ring-buffer gradient trail with vertex colors fading from tail to glowing head
  kit.gradTrail = (n, map, width = 2.0, colA = "a", colB = "b") => {
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const recolor = () => {
      const c1 = pal[colA], c2 = pal[colB], tmp = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const fade = Math.pow(u, 0.55);
        tmp.copy(c2).lerp(c1, Math.pow(u, 0.85));
        if (pal.dark) tmp.multiplyScalar(0.28 + 0.85 * fade);
        col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
      }
      g.attributes.color.needsUpdate = true;
    };
    recolor();
    onTheme(recolor);
    const line = kit.fat(g, "--accent", width, 0.96, true);
    let filled = false;
    return {
      objects: [line],
      push(x, y, z) {
        const [X, Y, Z] = map(x, y, z);
        if (!filled) { for (let i = 0; i < n; i++) pos.set([X, Y, Z], i * 3); filled = true; }
        pos.copyWithin(0, 3);
        pos[n * 3 - 3] = X; pos[n * 3 - 2] = Y; pos[n * 3 - 1] = Z;
        g.attributes.position.needsUpdate = true;
        return [X, Y, Z];
      },
    };
  };

  // 3-point studio lighting rig
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.1); keyLight.position.set(5, 7, 9); scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x9e9eff, 0.85); rimLight.position.set(-7, -3, -5); scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0xf5654a, 0.45); fillLight.position.set(4, -6, 3); scene.add(fillLight);

  // Outer rig handles user pointer parallax & drag-to-orbit; inner root holds the math system
  const rig = new THREE.Group(); scene.add(rig);
  const root = new THREE.Group(); rig.add(root);

  // Subtle orbital telemetry frame + floating ambient energy dust around every scene
  const buildAmbientField = () => {
    const amb = new THREE.Group();
    const ringGeo = new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 129 }, (_, i) => {
        const a = (i / 128) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * 3.45, Math.sin(a) * 3.45, 0);
      })
    );
    const r1 = new THREE.LineLoop(ringGeo, kit.L("--accent-2", { opacity: 0.14 }));
    const r2 = new THREE.LineLoop(ringGeo, kit.L("--accent", { opacity: 0.11 }));
    r1.rotation.set(1.1, 0.4, 0);
    r2.rotation.set(-0.8, 1.0, 0.5);
    amb.add(r1, r2);

    const D = 70;
    const dust = kit.glowPoints(D, 11, 0.55);
    const base = [];
    for (let i = 0; i < D; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const rad = 2.8 + Math.random() * 1.4;
      base.push([rad, th, ph, (Math.random() - 0.5) * 0.25]);
      dust.sz[i] = 0.55 + Math.random() * 0.9;
    }
    const colorDust = () => {
      const tmp = new THREE.Color();
      for (let i = 0; i < D; i++) {
        tmp.copy(i % 3 === 0 ? pal.a : (i % 3 === 1 ? pal.b : pal.c));
        dust.col[i * 3] = tmp.r; dust.col[i * 3 + 1] = tmp.g; dust.col[i * 3 + 2] = tmp.b;
      }
      dust.g.attributes.color.needsUpdate = true;
    };
    colorDust();
    onTheme(colorDust);
    amb.add(dust.pts);
    rig.add(amb);

    return (t, pulse) => {
      r1.rotation.z = t * 0.08;
      r2.rotation.z = -t * 0.06;
      const expand = 1 + pulse * 0.12;
      for (let i = 0; i < D; i++) {
        const [rad, th, ph, sp] = base[i];
        const a = th + t * sp;
        const rr = rad * expand;
        dust.pos[i * 3] = rr * Math.sin(ph) * Math.cos(a);
        dust.pos[i * 3 + 1] = rr * Math.cos(ph) + Math.sin(t * 0.8 + i) * 0.08;
        dust.pos[i * 3 + 2] = rr * Math.sin(ph) * Math.sin(a);
      }
      dust.g.attributes.position.needsUpdate = true;
    };
  };

  const updateAmbient = buildAmbientField();

  const paint = () => {
    pal = palette();
    mats.forEach((m) => { if (m.userData.token && m.color) m.color.set(css(m.userData.token)); });
    rimLight.color.copy(pal.b);
    fillLight.color.copy(pal.a);
    themeHooks.forEach((fn) => fn());
  };

  const def = SCENES[canvas.dataset.anim] || SCENES.hub;
  const update = def.build(root, kit);
  paint();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paint);
  addEventListener("themechange", paint);

  const cap = document.createElement("div");
  cap.className = "hero-math";
  cap.innerHTML = `<b>${def.name}</b>` + [].concat(def.eq).map((l) => `<span>${l}</span>`).join("");
  canvas.after(cap);

  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    mats.forEach((m) => m.isLineMaterial && m.resolution.set(width, height));
    glowMats.forEach((m) => (m.uniforms.uPixelRatio.value = ratio));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas); resize();

  // Interactive pointer parallax, drag-to-orbit with inertia, and click energy shockwave
  const heroEl = canvas.closest(".hero") || document.body;
  let targetX = 0, targetY = 0, curX = 0, curY = 0;
  let dragRotX = 0, dragRotY = 0, velX = 0, velY = 0;
  let dragging = false, lastPx = 0, lastPy = 0, pulse = 0;

  heroEl.addEventListener("pointermove", (e) => {
    const r = heroEl.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    targetX = Math.max(-1, Math.min(1, nx));
    targetY = Math.max(-1, Math.min(1, ny));
    if (dragging) {
      const dx = (e.clientX - lastPx) * 0.008;
      const dy = (e.clientY - lastPy) * 0.008;
      dragRotY += dx; dragRotX += dy;
      velY = dx; velX = dy;
      lastPx = e.clientX; lastPy = e.clientY;
    }
  }, { passive: true });

  heroEl.addEventListener("pointerleave", () => { targetX = 0; targetY = 0; });

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastPx = e.clientX; lastPy = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.classList.add("grabbing");
    pulse = Math.min(1.4, pulse + 0.85);
  });
  const endDrag = () => { dragging = false; canvas.classList.remove("grabbing"); };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let visible = true, last = performance.now(), t = 0;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
  let probe = 0, probeT = 0;

  const frame = (now) => {
    const raw = (now - last) / 1000, dt = Math.max(0, Math.min(raw, 0.05)); last = now;
    if (visible && !document.hidden) {
      pulse = Math.max(0, pulse - dt * 1.45);
      const speed = 1 + pulse * 0.9;
      t += dt * speed;

      // Smooth pointer parallax & inertial drag decay
      curX += (targetX - curX) * Math.min(1, dt * 4.5);
      curY += (targetY - curY) * Math.min(1, dt * 4.5);
      if (!dragging) {
        dragRotY += velY; dragRotX += velX;
        velX *= Math.pow(0.06, dt); velY *= Math.pow(0.06, dt);
      }
      rig.rotation.y = curX * 0.34 + dragRotY;
      rig.rotation.x = curY * 0.24 + dragRotX;
      rig.scale.setScalar(1 + pulse * 0.055);

      glowMats.forEach((m) => { m.uniforms.uTime.value = t; m.uniforms.uPulse.value = pulse; });
      update(t, dt * speed, pulse);
      updateAmbient(t, pulse);
      syncFats();
      renderer.render(scene, camera);

      if (raw > 0 && raw < 0.25 && ++probe <= 90) {
        probeT += raw;
        if (probe === 90 && probeT / 90 > 1 / 40 && ratio > 1) {
          ratio = Math.max(1, ratio * 0.65);
          renderer.setPixelRatio(ratio);
          resize();
          probe = probeT = 0;
        }
      }
    }
    if (!still) requestAnimationFrame(frame);
  };
  if (still) {
    update(3, 1 / 60, 0); updateAmbient(3, 0); syncFats(); renderer.render(scene, camera);
  } else {
    requestAnimationFrame(frame);
  }
  canvas.classList.add("on");
  canvas.closest(".hero")?.classList.add("has3d");
}

// Classical 4th-order Runge-Kutta step for dx/dt = f(x).
function rk4(f, s, h) {
  const k1 = f(s), a = s.map((v, i) => v + (h / 2) * k1[i]);
  const k2 = f(a), b = s.map((v, i) => v + (h / 2) * k2[i]);
  const k3 = f(b), c = s.map((v, i) => v + h * k3[i]);
  const k4 = f(c);
  return s.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

// Twin-trajectory strange attractor: shows sensitive dependence with dual glowing comets.
function attractor({ f, s0, eps = [0.02, -0.01, 0.01], h, perSec, n, map, warm = 2600, spin = 0.14, tilt = [0, 0] }) {
  return (root, kit) => {
    const tr1 = kit.gradTrail(n, map, 2.2, "a", "b");
    const tr2 = kit.gradTrail(Math.floor(n * 0.45), map, 1.4, "c", "b");
    tr1.objects.forEach((o) => root.add(o));
    tr2.objects.forEach((o) => root.add(o));
    const head1 = kit.orb(0.11, "a", true);
    const head2 = kit.orb(0.08, "c", false);
    root.add(head1, head2);

    let s1 = s0.slice();
    let s2 = s0.map((v, i) => v + eps[i]);
    let acc = 0;
    for (let i = 0; i < warm; i++) { s1 = rk4(f, s1, h); s2 = rk4(f, s2, h); }
    for (let i = 0; i < n; i++) { s1 = rk4(f, s1, h); tr1.push(...s1); }
    for (let i = 0; i < Math.floor(n * 0.45); i++) { s2 = rk4(f, s2, h); tr2.push(...s2); }
    head1.position.set(...map(...s1));
    head2.position.set(...map(...s2));
    root.rotation.set(tilt[0], 0, tilt[1]);

    return (t, dt) => {
      acc += dt * perSec;
      for (; acc >= 1; acc--) {
        s1 = rk4(f, s1, h); head1.position.set(...tr1.push(...s1));
        s2 = rk4(f, s2, h); head2.position.set(...tr2.push(...s2));
      }
      head1.userData.ring.rotation.set(t * 2.2, t * 1.7, 0);
      head2.userData.ring.rotation.set(-t * 2.0, t * 1.4, 0);
      root.rotation.y = t * spin;
    };
  };
}

const SCENES = {
  // Hub: Glowing Fibonacci sphere with dual harmonic waves, orbital telemetry rings & faceted core.
  hub: {
    name: "Fibonacci sphere", eq: "θₙ = n·137.5°, yₙ = 1 − 2(n+½)/N",
    build(root, kit) {
      const { THREE, B, L } = kit;
      const N = 1100, ga = Math.PI * (3 - Math.sqrt(5)), base = [];
      const gp = kit.glowPoints(N, 26, 0.96);
      for (let i = 0; i < N; i++) {
        const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), th = i * ga;
        base.push([Math.cos(th) * r, y, Math.sin(th) * r, Math.acos(y), th]);
        gp.sz[i] = 0.75 + 0.55 * (1 - Math.abs(y));
      }
      root.add(gp.pts);

      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), B({ flatShading: true, roughness: 0.25, metalness: 0.35 }));
      const cage = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.15, 1)), L("--accent", { opacity: 0.25 }));
      const orb1 = kit.orb(0.08, "a", true);
      const orb2 = kit.orb(0.07, "c", false);
      root.add(core, cage, orb1, orb2);
      root.rotation.x = 0.32;

      const tmp = new THREE.Color();
      return (t, _dt, pulse) => {
        const p = kit.pal();
        for (let i = 0; i < N; i++) {
          const [x, y, z, phi, th] = base[i];
          const wave = Math.sin(6 * phi - t * 2.4) * 0.08 + Math.cos(4 * th + t * 1.6) * 0.04;
          const k = 2.35 * (1 + wave + pulse * 0.14 * Math.sin(8 * phi - t * 6));
          gp.pos[i * 3] = x * k; gp.pos[i * 3 + 1] = y * k; gp.pos[i * 3 + 2] = z * k;
          const u = 0.5 + 0.5 * Math.sin(3 * phi - t * 1.8);
          tmp.copy(p.a).lerp(p.b, u).lerp(p.c, Math.max(0, wave * 4));
          gp.col[i * 3] = tmp.r; gp.col[i * 3 + 1] = tmp.g; gp.col[i * 3 + 2] = tmp.b;
        }
        gp.g.attributes.position.needsUpdate = true;
        gp.g.attributes.color.needsUpdate = true;
        orb1.position.set(Math.cos(t * 1.1) * 2.9, Math.sin(t * 0.7) * 1.1, Math.sin(t * 1.1) * 2.9);
        orb2.position.set(Math.cos(-t * 0.9 + 2) * 2.7, Math.cos(t * 0.8) * 1.3, Math.sin(-t * 0.9 + 2) * 2.7);
        root.rotation.y = t * 0.24;
        core.rotation.set(t * 0.55, t * 0.75, 0);
        cage.rotation.set(-t * 0.25, -t * 0.35, t * 0.15);
      };
    },
  },

  // Acadia: Twin Lorenz trajectories demonstrating chaos & sensitive dependence.
  acadia: {
    name: "Lorenz attractor", eq: ["ẋ = σ(y − x)", "ẏ = x(ρ − z) − y", "ż = xy − βz", "σ = 10, ρ = 28, β = 8⁄3"],
    build: attractor({
      f: ([x, y, z]) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z],
      s0: [0.1, 0, 0], eps: [0.004, 0.002, -0.002], h: 0.0025, perSec: 840, n: 5600,
      map: (x, y, z) => [x * 0.102, (z - 25) * 0.102, y * 0.102], tilt: [0.16, 0],
    }),
  },

  // Arches: Two-source coherent interference with orbiting glowing emitter beacons & 3-color peaks.
  arches: {
    name: "Two-source interference", eq: "h = sin(kr₁ − ωt) + sin(kr₂ − ωt)",
    build(root, kit) {
      const { THREE } = kit;
      const n = 32, sp = 0.142, g = new THREE.BoxGeometry(0.105, 0.105, 0.105);
      const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.28 });
      const mesh = new THREE.InstancedMesh(g, m, n * n);
      const src1 = kit.orb(0.09, "a", true), src2 = kit.orb(0.09, "b", true);
      root.add(mesh, src1, src2);
      root.rotation.set(-1.02, 0, 0.5);
      const d = new THREE.Object3D(), col = new THREE.Color();
      return (t, _dt, pulse) => {
        const p = kit.pal();
        const s1 = [Math.cos(t * 0.45) * 0.95, Math.sin(t * 0.45) * 0.95], s2 = [-s1[0], -s1[1]];
        src1.position.set(s1[0], s1[1], 0.72);
        src2.position.set(s2[0], s2[1], 0.72);
        let i = 0;
        const amp = 1 + pulse * 0.5;
        for (let x = 0; x < n; x++) for (let y = 0; y < n; y++, i++) {
          const px = (x - n / 2 + 0.5) * sp, py = (y - n / 2 + 0.5) * sp;
          const h = (Math.sin(5 * Math.hypot(px - s1[0], py - s1[1]) - 3.2 * t) +
                     Math.sin(5 * Math.hypot(px - s2[0], py - s2[1]) - 3.2 * t)) / 2;
          d.position.set(px, py, h * 0.48 * amp);
          d.scale.set(1, 1, 1 + Math.abs(h) * 2.8 * amp);
          d.updateMatrix();
          mesh.setMatrixAt(i, d.matrix);
          if (h > 0.55) col.copy(p.b).lerp(p.c, (h - 0.55) / 0.45);
          else if (h > 0) col.copy(p.a).lerp(p.b, h / 0.55);
          else col.copy(p.a).multiplyScalar(0.55 + 0.45 * (1 + h));
          mesh.setColorAt(i, col);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        root.rotation.z = 0.5 + t * 0.08;
      };
    },
  },

  // Joshua: Gradient torus knot morphing smoothly between knot families with 3 racing orbs & ghost torus.
  joshua: {
    name: "Torus knot T(p, q)", eq: ["r = 2 + cos qφ", "(x, y, z) = (r cos pφ, r sin pφ, sin qφ)"],
    build(root, kit) {
      const { THREE, L } = kit;
      const N = 2600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      root.add(kit.fat(g, "--accent", 2.8, 0.98, true));

      const ghost = new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.TorusGeometry(1.7, 0.85, 16, 48)),
        L("--accent-2", { opacity: 0.1 })
      );
      root.add(ghost);

      const beads = [kit.orb(0.11, "a", true), kit.orb(0.09, "b", false), kit.orb(0.08, "c", false)];
      beads.forEach((b) => root.add(b));

      const knots = [[2, 3], [3, 5], [2, 5], [3, 7], [5, 8]];
      const at = (p, q, phi, o = [0, 0, 0]) => {
        const r = 2 + Math.cos(q * phi);
        o[0] = r * Math.cos(p * phi) * 0.85; o[1] = r * Math.sin(p * phi) * 0.85; o[2] = Math.sin(q * phi) * 0.85;
        return o;
      };
      const v = [0, 0, 0], tmp = new THREE.Color();
      return (t) => {
        const pal = kit.pal();
        const u = t / 6, k = ((Math.floor(u) % knots.length) + knots.length) % knots.length, f = u - Math.floor(u);
        const e = f < 0.72 ? 0 : (1 - Math.cos(((f - 0.72) / 0.28) * Math.PI)) / 2;
        const [p0, q0] = knots[k], [p1, q1] = knots[(k + 1) % knots.length];
        const p = p0 + (p1 - p0) * e, q = q0 + (q1 - q0) * e;
        for (let i = 0; i < N; i++) {
          const frac = i / (N - 1);
          at(p, q, frac * Math.PI * 2, v);
          pos.set(v, i * 3);
          const wave = 0.5 + 0.5 * Math.sin(frac * Math.PI * 6 - t * 2.2);
          tmp.copy(pal.a).lerp(pal.b, wave).lerp(pal.c, Math.pow(wave, 4) * 0.5);
          col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
        }
        g.attributes.position.needsUpdate = true;
        g.attributes.color.needsUpdate = true;
        beads.forEach((b, idx) => {
          b.position.set(...at(p, q, t * 0.65 + (idx * Math.PI * 2) / 3));
          b.userData.ring.rotation.set(t * 2, idx + t, 0);
        });
        root.rotation.set(0.88 + Math.sin(t * 0.3) * 0.28, t * 0.22, 0);
      };
    },
  },

  // Pinnacle: Dual-phase 3D Lissajous ribbon with luminous vertex gradient & 3 racing orbs.
  pinnacle: {
    name: "Lissajous curve", eq: "x = sin(3t + δ), y = sin 4t, z = sin 5t",
    build(root, kit) {
      const { THREE } = kit;
      const N = 3200;
      const mkCurve = (width, opacity) => {
        const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        root.add(kit.fat(g, "--accent", width, opacity, true));
        return { g, pos, col };
      };
      const c1 = mkCurve(2.4, 0.98);
      const c2 = mkCurve(1.1, 0.32);
      const beads = [kit.orb(0.11, "a", true), kit.orb(0.085, "b", false), kit.orb(0.075, "c", false)];
      beads.forEach((b) => root.add(b));
      const R = 2.25, tmp = new THREE.Color();
      return (time) => {
        const pal = kit.pal();
        const d = time * 0.38;
        for (let i = 0; i < N; i++) {
          const frac = i / (N - 1), s = frac * Math.PI * 2;
          c1.pos[i * 3] = R * Math.sin(3 * s + d);
          c1.pos[i * 3 + 1] = R * Math.sin(4 * s);
          c1.pos[i * 3 + 2] = R * Math.sin(5 * s + d / 2);
          c2.pos[i * 3] = R * 1.04 * Math.sin(3 * s + d - 0.18);
          c2.pos[i * 3 + 1] = R * 1.04 * Math.sin(4 * s - 0.18);
          c2.pos[i * 3 + 2] = R * 1.04 * Math.sin(5 * s + d / 2 - 0.18);
          const w = 0.5 + 0.5 * Math.sin(s * 3 - time * 2);
          tmp.copy(pal.a).lerp(pal.b, w);
          c1.col[i * 3] = tmp.r; c1.col[i * 3 + 1] = tmp.g; c1.col[i * 3 + 2] = tmp.b;
          tmp.copy(pal.b).lerp(pal.c, w);
          c2.col[i * 3] = tmp.r; c2.col[i * 3 + 1] = tmp.g; c2.col[i * 3 + 2] = tmp.b;
        }
        c1.g.attributes.position.needsUpdate = c1.g.attributes.color.needsUpdate = true;
        c2.g.attributes.position.needsUpdate = c2.g.attributes.color.needsUpdate = true;
        beads.forEach((b, idx) => {
          const s = time * 0.55 + (idx * Math.PI * 2) / 3;
          b.position.set(R * Math.sin(3 * s + d), R * Math.sin(4 * s), R * Math.sin(5 * s + d / 2));
        });
        root.rotation.set(0.38 + Math.sin(time * 0.25) * 0.15, time * 0.2, 0);
      };
    },
  },

  // Sequoia: Twin Rössler chaotic bands with glowing tracers.
  sequoia: {
    name: "Rössler attractor", eq: ["ẋ = −y − z", "ẏ = x + ay", "ż = b + z(x − c)", "a = 0.2, b = 0.2, c = 5.7"],
    build: attractor({
      f: ([x, y, z]) => [-y - z, x + 0.2 * y, 0.2 + z * (x - 5.7)],
      s0: [1, 1, 0], eps: [0.04, -0.02, 0.02], h: 0.006, perSec: 620, n: 4800,
      map: (x, y, z) => [x * 0.2, (z - 4) * 0.135, y * 0.2], tilt: [0.35, 0.1], spin: 0.16,
    }),
  },

  // Zion: Conway's Game of Life on a 32×32 torus with 3-stage age color mapping & scanner sweep.
  zion: {
    name: "Conway's Game of Life", eq: ["born with 3 neighbours, survives with 2 or 3", "rule B3/S23 on a 32 × 32 torus"],
    build(root, kit) {
      const { THREE, L } = kit;
      const n = 32, sp = 0.145, g = new THREE.BoxGeometry(0.118, 0.118, 0.118);
      const m = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.25 });
      const mesh = new THREE.InstancedMesh(g, m, n * n);
      root.add(mesh);

      // Subtle glowing scanner bar sweeping across the FPGA fabric
      const barGeo = new THREE.PlaneGeometry(n * sp, 0.09);
      const barMat = new THREE.MeshBasicMaterial({ color: kit.pal().c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
      const bar = new THREE.Mesh(barGeo, barMat);
      kit.onTheme(() => barMat.color.copy(kit.pal().c));
      root.add(bar);

      const frameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(n * sp + 0.15, n * sp + 0.15, 0.04));
      root.add(new THREE.LineSegments(frameGeo, L("--accent-2", { opacity: 0.22 })));

      root.rotation.set(-0.92, 0, 0.55);
      let grid = new Uint8Array(n * n), age = new Uint8Array(n * n), h = new Float32Array(n * n), gen = 0, acc = 0;
      const seed = () => { for (let i = 0; i < n * n; i++) { grid[i] = Math.random() < 0.33 ? 1 : 0; age[i] = 0; } gen = 0; };
      const step = () => {
        const nx = new Uint8Array(n * n);
        let alive = 0, changed = 0;
        for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
          let c = 0;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
            if (dx || dy) c += grid[((x + dx + n) % n) * n + ((y + dy + n) % n)];
          const i = x * n + y, live = grid[i] ? (c === 2 || c === 3) : c === 3;
          nx[i] = live ? 1 : 0; age[i] = live ? Math.min(age[i] + 1, 9) : 0; alive += nx[i]; changed += nx[i] !== grid[i];
        }
        grid = nx; gen++;
        if (alive < 45 || changed < 6 || gen > 260) seed();
      };
      seed();
      const d = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color();
      return (t, dt) => {
        const pal = kit.pal();
        acc += dt; if (acc > 0.15) { acc = 0; step(); }
        const sweepY = Math.sin(t * 0.9) * (n * sp * 0.48);
        bar.position.set(0, sweepY, 0.06);
        for (let i = 0; i < n * n; i++) {
          h[i] += ((grid[i] ? 1 : 0) - h[i]) * Math.min(1, dt * 11);
          if (h[i] < 0.02) { mesh.setMatrixAt(i, zero); continue; }
          const x = Math.floor(i / n), y = i % n;
          const px = (x - n / 2 + 0.5) * sp, py = (y - n / 2 + 0.5) * sp;
          const scanBoost = Math.exp(-Math.pow((py - sweepY) * 4, 2)) * 0.55;
          d.position.set(px, py, h[i] * (0.12 + scanBoost * 0.1));
          d.scale.set(h[i], h[i], h[i] * (1 + age[i] * 0.36 + scanBoost * 1.4));
          d.updateMatrix();
          mesh.setMatrixAt(i, d.matrix);
          if (age[i] <= 1) col.copy(pal.c);
          else if (age[i] <= 4) col.copy(pal.a);
          else col.copy(pal.b);
          mesh.setColorAt(i, col);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        root.rotation.z = 0.55 + t * 0.065;
      };
    },
  },

  // Orion: Fourier epicycles with luminous gradient star curve, pulsing pen orb & harmonic rings.
  orion: {
    name: "Fourier epicycles", eq: ["z(t) = Σ cₖ eⁱᵏᵗ", "48 largest DFT terms of a star curve"],
    build(root, kit) {
      const { THREE, L } = kit;
      const M = 512, pts = [];
      for (let i = 0; i < M; i++) {
        const a = (i / M) * Math.PI * 2, r = 1 + 0.42 * Math.cos(5 * a) + 0.08 * Math.cos(10 * a);
        pts.push([r * Math.cos(a), r * Math.sin(a)]);
      }
      const terms = [];
      for (let k = -M / 2; k < M / 2; k++) {
        let re = 0, im = 0;
        pts.forEach(([x, y], n) => { const p = (-2 * Math.PI * k * n) / M; re += x * Math.cos(p) - y * Math.sin(p); im += x * Math.sin(p) + y * Math.cos(p); });
        terms.push({ k, a: Math.hypot(re, im) / M, ph: Math.atan2(im, re) });
      }
      terms.sort((u, v) => v.a - u.a); const T = terms.slice(0, 48), S = 1.82;
      const unit = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 120 }, (_, i) => new THREE.Vector3(Math.cos((i / 120) * 6.2832), Math.sin((i / 120) * 6.2832), 0)));
      const rings = T.map((_, idx) => {
        const c = new THREE.LineLoop(unit, L(idx < 4 ? "--accent-2" : "--accent-3", { opacity: Math.max(0.18, 0.55 - idx * 0.01) }));
        root.add(c); return c;
      });
      const armPos = new Float32Array((T.length + 1) * 3), arm = new THREE.BufferGeometry();
      arm.setAttribute("position", new THREE.BufferAttribute(armPos, 3));
      root.add(kit.fat(arm, "--accent-2", 1.5, 0.85));

      const trN = 1200, tp = new Float32Array(trN * 3), tc = new Float32Array(trN * 3);
      const tg = new THREE.BufferGeometry();
      tg.setAttribute("position", new THREE.BufferAttribute(tp, 3));
      tg.setAttribute("color", new THREE.BufferAttribute(tc, 3));
      root.add(kit.fat(tg, "--accent", 2.8, 0.98, true));

      const pen = kit.orb(0.1, "a", true);
      root.add(pen);
      root.rotation.set(-0.32, 0.3, 0);
      const tmp = new THREE.Color();
      return (t) => {
        const pal = kit.pal();
        const w = t * 0.58; let x = 0, y = 0;
        T.forEach((c, i) => {
          rings[i].position.set(x * S, y * S, 0); rings[i].scale.setScalar(Math.max(c.a * S, 1e-4));
          armPos.set([x * S, y * S, 0], i * 3);
          x += c.a * Math.cos(c.k * w + c.ph); y += c.a * Math.sin(c.k * w + c.ph);
        });
        armPos.set([x * S, y * S, 0], T.length * 3); arm.attributes.position.needsUpdate = true;
        pen.position.set(x * S, y * S, 0);
        pen.userData.ring.rotation.set(t * 3, t * 2, 0);
        for (let j = 0; j < trN; j++) {
          const frac = j / (trN - 1);
          const wj = w - (1 - frac) * Math.PI * 2 * 0.88; let X = 0, Y = 0;
          for (const c of T) { X += c.a * Math.cos(c.k * wj + c.ph); Y += c.a * Math.sin(c.k * wj + c.ph); }
          tp[j * 3] = X * S; tp[j * 3 + 1] = Y * S; tp[j * 3 + 2] = 0;
          tmp.copy(pal.b).lerp(pal.a, Math.pow(frac, 0.7));
          if (pal.dark) tmp.multiplyScalar(0.3 + 0.8 * frac);
          tc[j * 3] = tmp.r; tc[j * 3 + 1] = tmp.g; tc[j * 3 + 2] = tmp.b;
        }
        tg.attributes.position.needsUpdate = tg.attributes.color.needsUpdate = true;
        root.rotation.y = 0.3 + Math.sin(t * 0.28) * 0.38;
      };
    },
  },

  // Polaris: Glowing golden-angle Vogel phyllotaxis with 3-color radial wave & crystal core.
  polaris: {
    name: "Phyllotaxis (Vogel)", eq: "rₙ = c√n, θₙ = n · 137.508°",
    build(root, kit) {
      const { THREE, B } = kit;
      const N = 2600, ga = 137.508 * (Math.PI / 180);
      const gp = kit.glowPoints(N, 22, 0.98);
      for (let i = 0; i < N; i++) gp.sz[i] = 0.6 + 0.75 * Math.sqrt(i / N);
      root.add(gp.pts);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), B({ flatShading: true, roughness: 0.2, metalness: 0.4 }));
      const coreOrb = kit.orb(0.14, "a", true);
      root.add(star, coreOrb);
      const c = 2.75 / Math.sqrt(N), tmp = new THREE.Color();
      root.rotation.x = 0.58;
      return (t, _dt, pulse) => {
        const pal = kit.pal();
        const shown = Math.min(N, Math.floor((t * 280 + N * 0.72) % (N * 1.35)));
        for (let n = 0; n < shown; n++) {
          const frac = n / N;
          const r = c * Math.sqrt(n), th = n * ga + t * 0.16;
          const wave = Math.sin(r * 2.4 - t * 2.0) * (0.16 + pulse * 0.16);
          gp.pos[n * 3] = r * Math.cos(th);
          gp.pos[n * 3 + 1] = wave;
          gp.pos[n * 3 + 2] = r * Math.sin(th);
          if (frac < 0.5) tmp.copy(pal.b).lerp(pal.a, frac * 2);
          else tmp.copy(pal.a).lerp(pal.c, (frac - 0.5) * 2);
          gp.col[n * 3] = tmp.r; gp.col[n * 3 + 1] = tmp.g; gp.col[n * 3 + 2] = tmp.b;
        }
        gp.g.attributes.position.needsUpdate = gp.g.attributes.color.needsUpdate = true;
        gp.g.setDrawRange(0, shown);
        star.rotation.set(t * 0.7, t * 1.1, 0);
        coreOrb.userData.ring.rotation.set(t * 1.8, -t * 1.3, 0);
        root.rotation.y = -t * 0.09;
      };
    },
  },

  // Vela: Gerstner trochoidal ocean waves with glowing foam-crest spray & luminous wireframe.
  vela: {
    name: "Gerstner waves", eq: ["x = x₀ + Σ Qᵢ Aᵢ dᵢ cos(kᵢ·x₀ − ωᵢt)", "z = Σ Aᵢ sin(kᵢ·x₀ − ωᵢt)"],
    build(root, kit) {
      const { THREE, A, L } = kit;
      const S = 72, g = new THREE.PlaneGeometry(4.2, 4.2, S, S), base = g.attributes.position.array.slice();
      const surf = new THREE.Mesh(g, A({ side: THREE.DoubleSide, flatShading: true, roughness: 0.35, metalness: 0.25 }));
      const wire = new THREE.LineSegments(new THREE.WireframeGeometry(g), L("--accent-2", { opacity: 0.22 }));
      const vCount = base.length / 3;
      const spray = kit.glowPoints(vCount, 14, 0.9);
      root.add(surf, wire, spray.pts);
      root.rotation.set(-1.02, 0, 0.45);
      const W = [[1, 0.25, 0.23, 2.2], [0.6, 0.8, 0.13, 3.1], [-0.4, 0.9, 0.08, 4.6]].map(([dx, dy, a, k]) => {
        const l = Math.hypot(dx, dy); return { dx: dx / l, dy: dy / l, a, k, w: Math.sqrt(9.8 * k) * 0.48, q: 0.72 };
      });
      const tmp = new THREE.Color();
      return (t, _dt, pulse) => {
        const pal = kit.pal();
        const p = g.attributes.position.array;
        const boost = 1 + pulse * 0.4;
        for (let i = 0, vi = 0; i < p.length; i += 3, vi++) {
          const x0 = base[i], y0 = base[i + 1]; let x = x0, y = y0, z = 0;
          for (const w of W) {
            const ph = w.k * (w.dx * x0 + w.dy * y0) - w.w * t, c = Math.cos(ph);
            x += w.q * w.a * boost * w.dx * c; y += w.q * w.a * boost * w.dy * c; z += w.a * boost * Math.sin(ph);
          }
          p[i] = x; p[i + 1] = y; p[i + 2] = z;
          spray.pos[i] = x; spray.pos[i + 1] = y; spray.pos[i + 2] = z + 0.04;
          const crest = Math.max(0, (z - 0.14) * 3.8);
          spray.sz[vi] = crest > 0.05 ? Math.min(1.6, crest) : 0.0;
          tmp.copy(pal.b).lerp(pal.c, Math.min(1, crest));
          spray.col[i] = tmp.r; spray.col[i + 1] = tmp.g; spray.col[i + 2] = tmp.b;
        }
        g.attributes.position.needsUpdate = true; g.computeVertexNormals();
        spray.g.attributes.position.needsUpdate = spray.g.attributes.aSize.needsUpdate = spray.g.attributes.color.needsUpdate = true;
        wire.geometry.dispose(); wire.geometry = new THREE.WireframeGeometry(g);
        root.rotation.z = 0.45 + t * 0.055;
      };
    },
  },

  // Lyra: Twin Aizawa chaotic trajectories around the torus-sphere with axial tube & glowing orbs.
  lyra: {
    name: "Aizawa attractor", eq: ["ẋ = (z − b)x − dy", "ẏ = dx + (z − b)y", "ż = c + az − z³⁄3 − (x² + y²)(1 + ez) + fzx³", "a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, f = 0.1"],
    build: attractor({
      f: ([x, y, z]) => [
        (z - 0.7) * x - 3.5 * y,
        3.5 * x + (z - 0.7) * y,
        0.6 + 0.95 * z - (z ** 3) / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x ** 3,
      ],
      s0: [0.1, 0, 0], eps: [0.008, -0.006, 0.004], h: 0.004, perSec: 740, n: 5600,
      map: (x, y, z) => [x * 1.6, (z - 0.6) * 1.6, y * 1.6], tilt: [0.25, 0], spin: 0.19,
    }),
  },
};

const lite = navigator.connection?.saveData;
const go = () => start(canvas).catch((e) => { console.warn("hero3d:", e); canvas.remove(); });
const idle = (cb) => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 1500 }) : setTimeout(cb, 200));
if (canvas && lite) canvas.remove();
else if (canvas) document.readyState === "complete" ? idle(go) : addEventListener("load", () => idle(go), { once: true });
