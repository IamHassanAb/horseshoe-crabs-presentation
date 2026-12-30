// The moving sea floor behind the cards: one large walking horseshoe crab,
// 173 small crabs (one per record) and one exhibit per variable.
// Nothing here computes a result; the evidence is the static R plot on the card.
(async function () {
  let THREE, LineSegments2, LineSegmentsGeometry, LineMaterial;
  try {
    THREE = await import('three');
    ({ LineSegments2 } = await import('three/addons/lines/LineSegments2.js'));
    ({ LineSegmentsGeometry } = await import('three/addons/lines/LineSegmentsGeometry.js'));
    ({ LineMaterial } = await import('three/addons/lines/LineMaterial.js'));
  } catch (e) {
    document.documentElement.classList.add('no-scene');
    return;
  }

  // ------------------------------------------------------------ data
  const rows = window.CRABS_CSV.trim().split('\n').map(r => r.split(','));
  const head = rows.shift();
  const crabs = rows.map(r => Object.fromEntries(head.map((h, i) => [h, isNaN(r[i]) ? r[i] : +r[i]])));
  const N = crabs.length;

  // ------------------------------------------------------------ renderer
  const canvas = document.getElementById('sea');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (e) {
    document.documentElement.classList.add('no-scene');
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0x000000, 24, 60);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);

  // ------------------------------------------------------------ materials
  const fat = [], paint = []; // fat lines need the screen size; paint = recolour on theme change
  const lineMat = (key, width) => {
    const m = new LineMaterial({ linewidth: width, fog: true });
    fat.push(m); paint.push([m, key]); return m;
  };
  const thinMat = key => { const m = new THREE.LineBasicMaterial(); paint.push([m, key]); return m; };
  const fillMat = key => {
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    paint.push([m, key]); return m;
  };
  const M = {
    fill: fillMat('bg'), shell: fillMat('shell'), copperFill: fillMat('copper'),
    ink: lineMat('ink', 1.9), faint: lineMat('faint', 1.1), copper: lineMat('copper', 2.4), teal: lineMat('teal', 2),
    thinInk: thinMat('ink'), thinFaint: thinMat('faint'), thinTeal: thinMat('teal'), thinCopper: thinMat('copper'),
    mini: fillMat('mini'), miniHi: fillMat('copper'), miniDim: fillMat('bg')
  };
  function applyTheme() {
    const css = getComputedStyle(document.documentElement);
    const c = k => css.getPropertyValue('--3d-' + k).trim();
    paint.forEach(([m, k]) => m.color.set(c(k)));
    scene.background.set(c('bg'));
    scene.fog.color.set(c('bg'));
  }

  // ------------------------------------------------------------ drawing helpers
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function segments(flat, mat) {
    const g = new LineSegmentsGeometry(); g.setPositions(flat);
    return new LineSegments2(g, mat);
  }
  function polyline(pts, mat, closed) {
    const flat = [];
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      flat.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    return segments(flat, mat);
  }
  function thin(pts, mat) {
    return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }
  const circle = (cx, cy, cz, rx, rz, n = 24) =>
    Array.from({ length: n }, (_, i) => V(cx + Math.cos(i / n * 6.2832) * rx, cy, cz + Math.sin(i / n * 6.2832) * rz));
  function solid(geo, mat = M.ink, angle = 25, fill = M.fill) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, fill));
    g.add(segments(new THREE.EdgesGeometry(geo, angle).attributes.position.array, mat));
    return g;
  }
  const box = (w, h, d, x, y, z, mat, fill) => {
    const o = solid(new THREE.BoxGeometry(w, h, d), mat, 25, fill); o.position.set(x, y, z); return o;
  };

  // ------------------------------------------------------------ the horseshoe crab
  // Plan view: x = across, z = forward. Outline of the front shell (prosoma).
  function halfToLoop(half) { // right half from front to back, mirrored to a closed loop
    const left = half.slice(1, -1).reverse().map(([x, z]) => [-x, z]);
    return half.concat(left);
  }
  const curve = (pts, n) => new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(n).map(p => [p.x, p.y]);
  const prosoma = halfToLoop(
    curve([[0, 1.02], [.46, .95], [.83, .73], [1.02, .4], [1.07, .02], [1.04, -.36], [.98, -.78]], 30)
      .concat([[.86, -.56], [.73, -.39], [.52, -.3], [.28, -.37], [0, -.39]]));
  const opisthosoma = halfToLoop([[0, .04], [.3, .08], [.52, .03], [.66, -.14], [.6, -.34], [.49, -.54], [.36, -.71], [.18, -.82], [0, -.74]]);

  // A domed plate built from its outline: returns the mesh geometry and a height function.
  function resample(loop, n) { // evenly spaced points round the outline
    const seg = loop.map((p, i) => Math.hypot(loop[(i + 1) % loop.length][0] - p[0], loop[(i + 1) % loop.length][1] - p[1]));
    const total = seg.reduce((s, v) => s + v, 0);
    let i = 0, before = 0;
    return Array.from({ length: n }, (_, k) => {
      const d = k / n * total;
      while (before + seg[i] < d) before += seg[i++];
      const u = (d - before) / seg[i], p = loop[i], q = loop[(i + 1) % loop.length];
      return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
    });
  }
  function dome(loop, center, height, ridge, rings = 14) {
    const RINGS = rings;
    const reach = a => { // distance from the centre to the outline in direction a
      const dx = Math.cos(a), dz = Math.sin(a);
      let best = Infinity;
      loop.forEach((p, i) => {
        const q = loop[(i + 1) % loop.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) return;
        const px = p[0] - center[0], pz = p[1] - center[1];
        const r = (px * ez - pz * ex) / den, u = (px * dz - pz * dx) / den;
        if (r > 0 && u >= -1e-6 && u <= 1 + 1e-6 && r < best) best = r;
      });
      return best;
    };
    const y = (x, z, t) => height * Math.pow(Math.sin(t * Math.PI / 2), .75) + ridge * Math.exp(-((x / .09) ** 2)) * Math.min(1, t * 4)
      + ridge * .7 * Math.exp(-(((Math.abs(x) - .46) / .1) ** 2)) * Math.min(1, t * 3);
    const h = (x, z) => {
      const t = Math.max(0, 1 - Math.hypot(x - center[0], z - center[1]) / reach(Math.atan2(z - center[1], x - center[0])));
      return y(x, z, t);
    };
    const pos = [], idx = [], n = loop.length;
    for (let k = 0; k < RINGS; k++) {
      const t = k / RINGS;
      for (const [x, z] of loop) {
        const px = x + (center[0] - x) * t, pz = z + (center[1] - z) * t;
        pos.push(px, y(px, pz, t), pz);
      }
    }
    pos.push(center[0], y(center[0], center[1], 1), center[1]);
    for (let k = 0; k < RINGS - 1; k++) for (let i = 0; i < n; i++) {
      const a = k * n + i, b = k * n + (i + 1) % n;
      idx.push(a, b, a + n, b, b + n, a + n);
    }
    for (let i = 0; i < n; i++) idx.push((RINGS - 1) * n + i, (RINGS - 1) * n + (i + 1) % n, RINGS * n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    return { geo, h };
  }
  function plate(loop, center, height, ridge) {
    const { geo, h } = dome(resample(loop, 110), center, height, ridge);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, M.shell));
    const rim = loop.map(([x, z]) => V(x, .005, z));
    g.add(polyline(rim, M.ink, true));
    g.add(polyline(rim.map(p => V(p.x * .99, -.07, p.z * .99)), M.faint, true));
    g.add(polyline(loop.map(([x, z]) => {
      const px = x + (center[0] - x) * .13, pz = z + (center[1] - z) * .13;
      return V(px, h(px, pz) + .012, pz);
    }), M.faint, true));
    const ridgeLine = (x0, z0, x1, z1, mat) => g.add(polyline(Array.from({ length: 16 }, (_, i) => {
      const x = x0 + (x1 - x0) * i / 15, z = z0 + (z1 - z0) * i / 15;
      return V(x, h(x, z) + .012, z);
    }), mat));
    return { g, h, ridgeLine };
  }

  function segmentProto(r0, r1) { // a leg segment of length 1 along +y
    const geo = new THREE.CylinderGeometry(r1, r0, 1, 6, 1, false); geo.translate(0, .5, 0);
    return { geo, edges: new THREE.EdgesGeometry(geo, 20).attributes.position.array };
  }
  const legUpper = segmentProto(.075, .055), legLower = segmentProto(.055, .02);
  const part = (proto, mat) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(proto.geo, M.fill), segments(proto.edges, mat));
    return g;
  };

  function makeHero() {
    const root = new THREE.Group(), body = new THREE.Group();
    body.position.y = .56; root.add(body);

    const front = plate(prosoma, [0, .17], .46, .055);
    body.add(front.g);
    front.ridgeLine(0, -.34, 0, .86, M.ink);
    for (const s of [-1, 1]) {
      front.ridgeLine(s * .36, -.22, s * .5, .5, M.ink);
      const eye = circle(0, 0, 0, .055, .11, 14).map(p => V(s * .57 + p.x, front.h(s * .57 + p.x, .26 + p.z) + .03, .26 + p.z));
      body.add(polyline(eye, M.copper, true));
      body.add(polyline(circle(s * .045, front.h(.045, .8) + .03, .8, .022, .022, 10), M.copper, true));
    }

    const rear = new THREE.Group(); rear.position.set(0, -.01, -.38); body.add(rear);
    const back = plate(opisthosoma, [0, -.34], .27, .04);
    rear.add(back.g);
    back.ridgeLine(0, .02, 0, -.66, M.ink);
    const spines = [];
    for (const s of [-1, 1]) {
      back.ridgeLine(s * .2, 0, s * .26, -.55, M.faint);
      [[.63, -.11], [.62, -.24], [.57, -.38], [.5, -.51], [.42, -.62], [.31, -.73]].forEach(([x, z], i) => {
        const spine = new THREE.Group(); spine.position.set(s * x, .03, z);
        spine.add(polyline([V(0, 0, .04), V(s * .12, -.01, -.085), V(0, 0, -.04)], M.ink));
        spine.userData = { s, i }; spines.push(spine); rear.add(spine);
      });
    }
    const gills = Array.from({ length: 5 }, (_, i) => {
      const g = new THREE.Group(); g.position.set(0, -.03, -.08 - i * .13);
      const w = .44 - i * .05;
      g.add(polyline([V(-w, 0, 0), V(-w * .8, -.04, -.11), V(0, -.05, -.07), V(w * .8, -.04, -.11), V(w, 0, 0)], M.teal));
      rear.add(g); return g;
    });

    const tail = new THREE.Group(); tail.position.set(0, .05, -.76); rear.add(tail);
    const spike = new THREE.ConeGeometry(.095, 1.75, 3); spike.rotateX(-Math.PI / 2); spike.translate(0, 0, -.875);
    tail.add(solid(spike, M.ink, 10, M.shell));

    // five pairs of legs, solved every frame from hip to foot
    const hipZ = [.5, .32, .14, -.04, -.2];
    const foot = [[.8, 1.08], [1.18, .72], [1.36, .26], [1.38, -.25], [1.2, -.76]];
    const legs = [];
    for (const s of [-1, 1]) foot.forEach(([fx, fz], i) => {
      const hip = V(s * .28, .42, hipZ[i]), rest = V(s * fx, .015, fz);
      const len = hip.distanceTo(rest) * .56;
      const upper = part(legUpper, M.ink), lower = part(legLower, M.ink);
      const tipPts = i === 4 // the last pair ends in a flat pushing fan
        ? [V(0, 0, 0), V(s * .14, 0, -.03), V(0, 0, 0), V(s * .1, 0, -.13), V(0, 0, 0), V(s * .02, 0, -.16)]
        : [V(0, 0, 0), V(s * .07, 0, .08), V(0, 0, 0), V(s * .09, 0, -.01)];
      const tip = segments(tipPts.flatMap(p => [p.x, p.y, p.z]), M.copper);
      root.add(upper, lower, tip);
      legs.push({ hip, rest, len, upper, lower, tip, offset: (i % 2) * .5 + (s > 0 ? .5 : 0) });
    });

    const UP = V(0, 1, 0), d = V(0, 0, 0), pole = V(0, 0, 0), knee = V(0, 0, 0), f = V(0, 0, 0), h = V(0, 0, 0);
    const span = (obj, a, b) => {
      d.subVectors(b, a); const l = d.length();
      obj.position.copy(a); obj.scale.set(1, l, 1); obj.quaternion.setFromUnitVectors(UP, d.divideScalar(l));
    };
    function pose(t, walked, amount) {
      const STRIDE = .34, DUTY = .62, CYCLE = STRIDE / DUTY;
      body.position.y = .56 + Math.sin(walked / CYCLE * 12.566) * .012 * amount + Math.sin(t * 1.7) * .006;
      legs.forEach(leg => {
        const p = ((walked / CYCLE + leg.offset) % 1 + 1) % 1;
        let z = 0, lift = 0;
        if (p < DUTY) z = STRIDE * (.5 - p / DUTY);
        else { const u = (p - DUTY) / (1 - DUTY); z = STRIDE * (u * u * (3 - 2 * u) - .5); lift = Math.sin(u * Math.PI) * .16; }
        f.copy(leg.rest); f.z += z * amount; f.y += lift * amount;
        f.x += Math.sin(t * 1.3 + leg.offset * 6 + leg.rest.z * 4) * .018 * (1 - amount); // fidget while standing
        h.copy(leg.hip); h.y += body.position.y - .56;
        d.subVectors(f, h); let dist = d.length(); const max = leg.len * 1.98; if (dist > max) dist = max;
        d.normalize();
        pole.set(Math.sign(leg.rest.x) * .7, .55, 0); pole.addScaledVector(d, -pole.dot(d)).normalize();
        knee.copy(h).addScaledVector(d, dist / 2).addScaledVector(pole, Math.sqrt(Math.max(0, leg.len ** 2 - (dist / 2) ** 2)));
        const k = knee.clone(), foot_ = f.clone(), hp = h.clone();
        span(leg.upper, hp, k); span(leg.lower, k, foot_); leg.tip.position.copy(foot_);
      });
      rear.rotation.x = Math.sin(t * .9) * .035;
      tail.rotation.y = Math.sin(t * 1.15) * .16 + Math.sin(walked * 2.6) * .07 * amount;
      tail.rotation.x = -.06 + Math.sin(t * .7) * .035;
      gills.forEach((g, i) => g.rotation.x = Math.sin(t * 3.2 - i * .8) * .42);
      spines.forEach(sp => sp.rotation.y = sp.userData.s * Math.sin(t * 2 + sp.userData.i * .5) * .09);
    }
    return { root, pose };
  }

  // ------------------------------------------------------------ the 173 small crabs
  const miniLoop = halfToLoop([[0, 1.02], [.62, .86], [1.02, .4], [1.05, -.2], [.98, -.78], [.66, -.36], [.62, -.55], [.36, -1.08], [0, -1.14]]);
  const miniGeo = dome(miniLoop, [0, -.02], .4, 0, 5).geo;
  const miniOutline = [];
  miniLoop.forEach(([x, z], i) => {
    const [x2, z2] = miniLoop[(i + 1) % miniLoop.length];
    miniOutline.push(V(x, .02, z), V(x2, .02, z2));
  });
  miniOutline.push(V(0, .1, -1.1), V(0, .02, -2.2), V(0, .43, -.4), V(0, .43, .5));
  const legSet = k => [-1, 1].flatMap(s => [.45, .05, -.35].flatMap((z, i) =>
    (i + (s > 0 ? 1 : 0)) % 2 === k ? [V(s * .85, .02, z), V(s * 1.42, -.05, z + .12)] : []));
  const legGeoA = legSet(0), legGeoB = legSet(1);
  const ringPts = circle(0, .5, 0, 1.55, 1.55, 20).flatMap((p, i, a) => [p, a[(i + 1) % a.length]]);

  const minis = crabs.map((c, i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(miniGeo, M.mini);
    const outline = thin(miniOutline, M.thinInk);
    const a = thin(legGeoA, M.thinTeal), b = thin(legGeoB, M.thinTeal);
    const ring = thin(ringPts, M.thinCopper); ring.visible = false;
    g.add(body, outline, a, b, ring);
    g.scale.setScalar(.11);
    scene.add(g);
    return { g, body, outline, a, b, ring, c, i, from: V(0, 0, 0), to: V(0, 0, 0), start: 0, dur: 1, yaw: Math.PI, phase: (i * 1.618) % 6.28 };
  });

  // ------------------------------------------------------------ labels (HTML placed over the 3D view)
  const labelLayer = document.getElementById('labels');
  let labels = [];
  function label(station, pos, text, cls = '', when) {
    const el = document.createElement('span');
    el.textContent = text; el.className = cls; el.hidden = true;
    labelLayer.append(el);
    const l = { station, pos, el, when };
    labels.push(l); return l;
  }

  // ------------------------------------------------------------ sea floor
  const ORDER = ['intro', 'temp', 'width', 'age', 'scatter', 'salinity', 'weight', 'eggs', 'food', 'satellites', 'end'];
  const GAP = 30;
  const originZ = name => -ORDER.indexOf(name) * GAP;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const drifters = [];
  {
    const zMin = originZ('end') - 40, len = 26 - zMin;
    for (let i = 0; i < 520; i++) { // current streaks that drift sideways
      const x = -34 + rnd() * 68, z = zMin + rnd() * len, l = .25 + rnd() * .8;
      const s = thin([V(0, 0, 0), V(l, 0, 0)], M.thinFaint);
      s.position.set(x, -.35 - rnd() * .5, z); scene.add(s); drifters.push({ s, v: .25 + rnd() * .55 });
    }
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) { // distant dunes
      const pts = [];
      for (let z = 20; z > zMin; z -= 3) {
        const p = V(side * (15 + row * 5 + Math.sin(z * .21 + row * 2) * 1.6 + rnd()), row * 1.4 + rnd() * .7, z);
        if (pts.length) pts.push(pts[pts.length - 1].clone(), p); else pts.push(p);
        if (pts.length > 1 && z - 3 > zMin) { /* joined pairs */ }
      }
      scene.add(thin(pts, M.thinFaint));
    }
    for (let i = 0; i < 90; i++) { // shells and pebbles
      const x = (rnd() > .5 ? 1 : -1) * (8 + rnd() * 7), z = zMin + rnd() * len;
      scene.add(thin(circle(x, -.3, z, .1 + rnd() * .3, .08 + rnd() * .2, 7).flatMap((p, k, a) => [p, a[(k + 1) % a.length]]), M.thinFaint));
    }
  }
  const weed = []; // swaying sea grass beside every exhibit
  ORDER.forEach(name => {
    const z0 = originZ(name);
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      g.position.set((i % 2 ? -1 : 1) * (6.4 + rnd() * 3), -.2, z0 - 8 + rnd() * 9);
      const h = .7 + rnd() * 1.4;
      g.add(polyline(Array.from({ length: 7 }, (_, k) => V(Math.sin(k * .8) * .12, k / 6 * h, 0)), M.teal));
      scene.add(g); weed.push({ g, p: rnd() * 6 });
    }
  });

  // ------------------------------------------------------------ formations
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  // stack crabs into columns: key(c) gives the column, x(col) its position
  function columns(cols, colOf, xOf, wide, dx, dz, front = 2.6) {
    const count = Array(cols).fill(0);
    return crabs.map(c => {
      const k = colOf(c); if (k < 0) return null;
      const n = count[k]++;
      return V(xOf(k) + (n % wide - (wide - 1) / 2) * dx, 0, front - Math.floor(n / wide) * dz);
    });
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const tempX = t => -5 + (t - 17) / 13 * 9.4;
  const widthX = w => -5 + (w - 21) / 13 * 10;
  const binTemp = () => columns(13, c => clamp(Math.floor(c.Water_temperature) - 17, 0, 12), k => tempX(17.5 + k), 2, .3, .32);
  const binWidth = () => columns(13, c => clamp(Math.floor(c.width) - 21, 0, 12), k => widthX(21.5 + k), 2, .31, .32);
  const ageX = a => -4.55 + (a - 9) * 1.3;
  const binAge = () => columns(8, c => c.Age - 9, k => ageX(9 + k), 3, .31, .33);
  const scX = w => -5 + (w - 20.5) / 13.5 * 10;
  const scZ = kg => 3 - (kg - 1) / 4.5 * 8;
  const scatter = () => crabs.map(c => V(scX(c.width), 0, scZ(c.weight)));
  const HAB = ['Sandy', 'Muddy', 'Mixed'], habX = [-3.7, .1, 3.9];
  const byHabitat = () => columns(3, c => HAB.indexOf(c.Habitat), k => habX[k], 8, .39, .42, 2);
  const byParasite = () => columns(2, c => c.Parasite_presence === 'No' ? 0 : 1, k => [-2.6, 3][k], 11, .4, .42, 2);
  const FOOD = ['Low', 'Medium', 'High'], foodX = [-3.6, .1, 3.8];
  const byFood = () => columns(3, c => FOOD.indexOf(c.Food_availability), k => foodX[k], 5, .42, .42, 1.3);
  const byColour = () => columns(4, c => c.color - 1, k => [-4.2, -1.6, 1.3, 4.1][k], 6, .34, .4, -1.2);
  const colourOne = () => { // the twelve colour-1 crabs in a 2 x 2 table, the rest at the back
    const cell = {}, rest = byColour();
    return crabs.map((c, i) => {
      if (c.color !== 1) return rest[i].clone().add(V(0, 0, -2.4));
      const col = c.y === 1 ? 1 : 0, row = c.Parasite_presence === 'Yes' ? 1 : 0;
      const n = cell[col + '' + row] = (cell[col + '' + row] ?? -1) + 1;
      return V(-4.3 + col * 2.4 + (n % 3) * .55, 0, .9 + row * 1.4 + Math.floor(n / 3) * .5);
    });
  };
  const school = () => crabs.map((c, i) => V(-5.2 + (i % 15) * .72 + (Math.floor(i / 15) % 2) * .3, 0, 2.6 - Math.floor(i / 15) * .58));
  const FORM = {
    intro: () => crabs.map(() => { let x, z; do { x = -10 + rnd() * 20; z = -11 + rnd() * 15; } while (Math.hypot(x / 1.2, z) < 4.4); return V(x, 0, z); }),
    temp: binTemp, width: binWidth, age: binAge, scatter, salinity: byHabitat, weight: byParasite,
    eggs: byHabitat, food: byFood, satellites: byColour, end: school
  };

  // ------------------------------------------------------------ exhibits
  const exhibits = {};
  const stationGroup = name => { const g = new THREE.Group(); g.position.z = originZ(name); scene.add(g); return g; };
  const at = (name, x, y, z) => V(x, y, z + originZ(name));
  const tick = (g, x, z = 3.15) => g.add(thin([V(x, 0, z), V(x, 0, z + .18)], M.thinInk));
  const vline = (g, x, mat, z0 = 3.1, z1 = -4.6) => { const l = polyline([V(x, .02, z0), V(x, .02, z1)], mat); g.add(l); return l; };
  const dashed = (a, b, mat, n = 18) => {
    const flat = [];
    for (let i = 0; i < n; i++) {
      const p = a.clone().lerp(b, i / n), q = a.clone().lerp(b, (i + .55) / n);
      flat.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
    return segments(flat, mat);
  };
  function axis(name, g, x0, x1, values, xOf, unit) {
    g.add(polyline([V(x0, 0, 3.15), V(x1, 0, 3.15)], M.ink));
    values.forEach(v => { tick(g, xOf(v)); label(name, at(name, xOf(v), 0, 3.55), String(v), 'tick'); });
    label(name, at(name, (x0 + x1) / 2, 0, 4.15), unit, 'unit');
  }

  { // water temperature: a thermometer that reads one crab at a time
    const g = stationGroup('temp');
    axis('temp', g, -5.2, 4.6, [17, 20, 23, 26, 29], tempX, 'water temperature, °C (one crab per mark)');
    const meanLine = vline(g, tempX(mean(crabs.map(c => c.Water_temperature))), M.copper);
    const ref = dashed(V(tempX(24), .03, 3.1), V(tempX(24), .03, -4.6), M.ink); g.add(ref);
    const sdBand = new THREE.Group(); g.add(sdBand);
    [-1.893, 1.893].forEach(s => sdBand.add(dashed(V(tempX(24.185 + s), .02, 3.1), V(tempX(24.185 + s), .02, -4.2), M.teal)));
    const nullBand = new THREE.Group(); g.add(nullBand);
    [-2, 2].forEach(s => nullBand.add(dashed(V(tempX(24.185 + s), .05, 3.1), V(tempX(24.185 + s), .05, -4.2), M.ink)));
    const T = new THREE.Group(); T.position.set(5.1, 0, -2.2); g.add(T);
    const ty = t => .7 + (t - 17) / 13 * 3.6;
    T.add(polyline([V(-.16, .55, 0), V(-.16, 4.5, 0), V(-.08, 4.62, 0), V(.08, 4.62, 0), V(.16, 4.5, 0), V(.16, .55, 0)], M.ink));
    T.add(polyline(circle(0, 0, 0, .34, .34).map(p => V(p.x, .34 + p.z, 0)), M.ink, true));
    T.add(new THREE.Mesh(new THREE.CircleGeometry(.24, 20), M.copperFill)).children.at(-1).position.set(0, .34, 0);
    const column = new THREE.Mesh(new THREE.BoxGeometry(.18, 1, .08).translate(0, .5, 0), M.copperFill);
    column.position.y = .45; T.add(column);
    for (let t = 17; t <= 29; t += 3) { T.add(thin([V(.16, ty(t), 0), V(.34, ty(t), 0)], M.thinInk)); label('temp', at('temp', 5.65, ty(t), -2.2), t + '°', 'tick'); }
    const live = label('temp', at('temp', 4.7, 5.05, -2.2), '', 'live');
    label('temp', at('temp', tempX(24.18) + .2, .02, -4.95), 'mean 24.18', 'mark', v => v !== 'q3' && v !== 'q5');
    label('temp', at('temp', tempX(24) - .9, .02, -4.95), 'H₀: 24', 'note', v => v === 'q3');
    label('temp', at('temp', tempX(24.18) + 1, .02, -4.95), 'mean 24.18', 'mark', v => v === 'q3');
    label('temp', at('temp', tempX(26.08), .02, -4.6), '±1 SD = 1.89', 'note', v => v === 'q2');
    label('temp', at('temp', tempX(26.5), .02, -4.6), 'tested: SD 2 (variance 4)', 'note', v => v === 'q5');
    let level = ty(24);
    exhibits.temp = {
      variant(v) { ref.visible = v === 'q3'; meanLine.visible = true; sdBand.visible = v === 'q2' || v === 'q5'; nullBand.visible = v === 'q5'; },
      spot(c) { this.target = ty(c.Water_temperature); live.el.textContent = `crab ${c.crab}: ${c.Water_temperature.toFixed(2)} °C`; },
      update(dt, t) { level += ((this.target ?? ty(24)) - level) * Math.min(1, dt * 3); column.scale.y = Math.max(.05, level - .45 + Math.sin(t * 4) * .012); }
    };
  }

  { // width: callipers that open to one crab's width
    const g = stationGroup('width');
    axis('width', g, -5.2, 5.2, [21, 24, 27, 30, 33], widthX, 'carapace width, cm');
    vline(g, widthX(26.30), M.copper);
    g.add(dashed(V(widthX(26), .03, 3.1), V(widthX(26), .03, -4.6), M.ink));
    label('width', at('width', widthX(26) - .65, 0, -4.9), 'H₀: 26', 'note');
    label('width', at('width', widthX(26.3) + .8, 0, -4.9), 'mean 26.30', 'mark');
    const jaws = [-1, 1].map(s => {
      const j = new THREE.Group();
      j.add(box(.14, .2, 1.5, 0, .1, .1, M.ink), polyline([V(0, .1, .85), V(-s * .35, .1, .85)], M.copper), polyline([V(0, .1, -.65), V(-s * .35, .1, -.65)], M.copper));
      j.position.set(s, 0, 5.5); j.userData.s = s; g.add(j); return j;
    });
    g.add(box(8, .12, .2, 0, .12, 6.35, M.ink));
    const shell = new THREE.Group(); shell.position.set(0, 0, 5.5); g.add(shell);
    shell.add(polyline(prosoma.map(([x, z]) => V(x, 0, z * .8)), M.teal, true));
    const live = label('width', at('width', 0, .1, 6.95), '', 'live');
    let half = 1;
    exhibits.width = {
      variant() { },
      spot(c) { this.target = c.width / 26.3; live.el.textContent = `crab ${c.crab}: ${c.width.toFixed(1)} cm wide`; },
      update(dt) {
        half += ((this.target ?? 1) - half) * Math.min(1, dt * 3);
        jaws.forEach(j => j.position.x = j.userData.s * half * 1.14); shell.scale.setScalar(half);
      }
    };
  }

  { // age: one column per year
    const g = stationGroup('age');
    axis('age', g, -5.2, 5.2, [9, 10, 11, 12, 13, 14, 15, 16], ageX, 'estimated age, years');
    const frame = polyline([V(-.55, .02, 3), V(.55, .02, 3), V(.55, .02, -5), V(-.55, .02, -5)], M.copper, true); g.add(frame);
    const live = label('age', at('age', 0, .8, -5), '', 'live');
    exhibits.age = {
      variant() { },
      spot(c) { this.x = ageX(c.Age); live.el.textContent = `crab ${c.crab}: age ${c.Age}, ${c.width.toFixed(1)} cm`; },
      update(dt) { frame.position.x += ((this.x ?? 0) - frame.position.x) * Math.min(1, dt * 5); live.pos.x = frame.position.x; }
    };
  }

  { // width against weight
    const g = stationGroup('scatter');
    axis('scatter', g, -5.2, 5.2, [21, 24, 27, 30, 33], scX, 'width, cm →');
    g.add(polyline([V(-5.3, 0, 3.15), V(-5.3, 0, -5.2)], M.ink));
    [1, 2, 3, 4, 5].forEach(kg => { g.add(thin([V(-5.45, 0, scZ(kg)), V(-5.3, 0, scZ(kg))], M.thinInk)); label('scatter', at('scatter', -5.75, 0, scZ(kg)), kg + ' kg', 'tick'); });
    const fit = w => -3.944 + .242642 * w;
    const line = polyline([V(scX(21), .08, scZ(fit(21))), V(scX(33.5), .08, scZ(fit(33.5)))], M.copper); g.add(line);
    const pred = new THREE.Group(); g.add(pred);
    pred.add(dashed(V(scX(28), .06, 3.15), V(scX(28), .06, scZ(fit(28))), M.ink), dashed(V(scX(28), .06, scZ(fit(28))), V(-5.3, .06, scZ(fit(28))), M.ink));
    const marker = polyline(circle(0, 0, 0, .3, .3), M.copper, true); marker.position.set(scX(28), .1, scZ(fit(28))); pred.add(marker);
    label('scatter', at('scatter', scX(28) + 1.5, .1, scZ(fit(28)) + .9), '28 cm → 2.85 kg', 'mark', v => v === 'q16');
    const cross = new THREE.Group(); g.add(cross);
    const hBar = polyline([V(0, .05, 0), V(1, .05, 0)], M.teal), vBar = polyline([V(0, .05, 0), V(0, .05, 1)], M.teal); cross.add(hBar, vBar);
    const live = label('scatter', at('scatter', 0, .6, 0), '', 'live');
    exhibits.scatter = {
      variant(v) { line.visible = v === 'q16' || v === 'q14'; pred.visible = v === 'q16'; },
      spot(c) {
        const x = scX(c.width), z = scZ(c.weight);
        hBar.position.set(-5.3, 0, z); hBar.scale.x = x + 5.3; vBar.position.set(x, 0, z); vBar.scale.z = 3.15 - z;
        live.pos.copy(at('scatter', x, .7, z)); live.el.textContent = `crab ${c.crab}: ${c.width.toFixed(1)} cm, ${c.weight} kg`;
      },
      update() { marker.scale.setScalar(1 + Math.sin(t * 3.8) * .18); }
    };
  }

  // three habitats with distinct textures
  function habitats(name, g) {
    habX.forEach((x, k) => {
      g.add(polyline([V(x - 1.8, -.05, 2.5), V(x + 1.8, -.05, 2.5), V(x + 1.8, -.05, -3), V(x - 1.8, -.05, -3)], M.ink, true));
      for (let i = 0; i < 70; i++) {
        const px = x - 1.65 + rnd() * 3.3, pz = 2.35 - rnd() * 5.2;
        const sandy = k === 0 || (k === 2 && i % 2);
        g.add(thin(sandy ? [V(px, -.05, pz), V(px + .05, -.05, pz + .02)]
          : [V(px, -.05, pz), V(px + .09, -.05, pz - .05), V(px + .09, -.05, pz - .05), V(px + .18, -.05, pz)], M.thinFaint));
      }
      label(name, at(name, x, 0, 3.05), `${['sandy', 'muddy', 'mixed'][k]} · ${[71, 73, 29][k]}`, 'unit');
    });
  }

  { // salinity: one gauge per habitat
    const g = stationGroup('salinity');
    habitats('salinity', g);
    const sy = s => .5 + (s - 26) / 9 * 2.8;
    const gauges = [[0, 32.02, 1.281], [1, 28.90, 1.499]].map(([k, m, sd]) => {
      const G = new THREE.Group(); G.position.set(habX[k], 0, -3.6); g.add(G);
      G.add(polyline([V(0, sy(26), 0), V(0, sy(35), 0)], M.ink));
      for (let s = 26; s <= 35; s += 3) { G.add(thin([V(-.1, sy(s), 0), V(.1, sy(s), 0)], M.thinInk)); if (k === 0) label('salinity', at('salinity', habX[k] - .55, sy(s), -3.6), s + '', 'tick'); }
      const meanBar = polyline([V(-.7, sy(m), 0), V(.7, sy(m), 0)], M.copper); G.add(meanBar);
      const spread = new THREE.Group(); G.add(spread);
      spread.add(polyline([V(.4, sy(m - sd), 0), V(.55, sy(m - sd), 0), V(.55, sy(m + sd), 0), V(.4, sy(m + sd), 0)], M.teal));
      const drop = polyline(circle(0, 0, 0, .16, .16, 12).map(p => V(p.x, p.z, 0)), M.teal, true); drop.position.y = sy(m); G.add(drop);
      label('salinity', at('salinity', habX[k] + 1.25, sy(m), -3.6), `SD ${sd.toFixed(2)}`, 'note', v => v === 'q6');
      label('salinity', at('salinity', habX[k] + 1.45, sy(m), -3.6), `mean ${m.toFixed(2)}`, 'mark', v => v === 'q7');
      return { spread, meanBar, drop, y: sy(m), target: sy(m) };
    });
    const live = label('salinity', at('salinity', habX[1], 4, -3.6), '', 'live');
    exhibits.salinity = {
      variant(v) { gauges.forEach(x => { x.spread.visible = v === 'q6'; x.meanBar.visible = v === 'q7'; }); },
      spot(c) {
        const k = HAB.indexOf(c.Habitat); if (k < 2) gauges[k].target = sy(c.Salinity);
        live.el.textContent = `crab ${c.crab}: ${c.Salinity.toFixed(2)} PSU, ${c.Habitat.toLowerCase()}`;
      },
      update(dt, t) { gauges.forEach((x, i) => { x.y += (x.target - x.y) * Math.min(1, dt * 3); x.drop.position.y = x.y + Math.sin(t * 2.4 + i) * .03; }); }
    };
  }

  { // weight after 30 days: two balances
    const g = stationGroup('weight');
    const balances = [['No', -2.6, .095, '2.443 → 2.539 kg'], ['Yes', 3, -.001, '2.421 → 2.420 kg']].map(([who, x, change, text]) => {
      g.add(polyline([V(x - 2.4, -.05, 2.5), V(x + 2.4, -.05, 2.5), V(x + 2.4, -.05, -2.8), V(x - 2.4, -.05, -2.8)], M.faint, true));
      label('weight', at('weight', x, 0, 3.05), who === 'No' ? 'no parasites · 126' : 'with parasites · 47', 'unit');
      const G = new THREE.Group(); G.position.set(x, 0, -3.8); g.add(G);
      G.add(box(.9, .14, .5, 0, .07, 0, M.ink), polyline([V(0, .1, 0), V(0, 1.9, 0)], M.ink));
      const beam = new THREE.Group(); beam.position.y = 1.9; G.add(beam);
      beam.add(polyline([V(-1.3, 0, 0), V(1.3, 0, 0)], who === 'No' ? M.ink : M.copper));
      const pans = [-1, 1].map(s => {
        const p = new THREE.Group(); beam.add(p); p.position.x = s * 1.3;
        p.add(polyline([V(0, 0, 0), V(-.45, -.8, 0), V(.45, -.8, 0)], M.faint, true), polyline(circle(0, -.8, 0, .45, .2), M.ink, true));
        return p;
      });
      label('weight', at('weight', x - 1.3, .75, -3.8), 'day 0', 'tick'); label('weight', at('weight', x + 1.3, .75, -3.8), 'day 30', 'tick');
      label('weight', at('weight', x, 2.45, -3.8), text, 'mark', v => v === (who === 'No' ? 'q8' : 'q10') || v === 'meet');
      return { beam, pans, tilt: -change * .9, G };
    });
    const live = label('weight', at('weight', .2, 3.3, -3.8), '', 'live');
    exhibits.weight = {
      variant(v) { balances[0].active = v !== 'q10'; balances[1].active = v !== 'q8'; },
      spot(c) { const d = c.Weight_followup - c.weight; live.el.textContent = `crab ${c.crab}: ${c.weight.toFixed(2)} → ${c.Weight_followup.toFixed(2)} kg (${d >= 0 ? '+' : '−'}${Math.abs(d * 1000).toFixed(0)} g)`; },
      update(dt, t) {
        balances.forEach(b => {
          b.beam.rotation.z += ((b.tilt + Math.sin(t * 1.4) * (b.active ? .008 : 0)) - b.beam.rotation.z) * Math.min(1, dt * 2);
          b.pans.forEach(p => p.rotation.z = -b.beam.rotation.z);
        });
      }
    };
  }

  { // egg counts and parasites by habitat
    const g = stationGroup('eggs');
    habitats('eggs', g);
    const eggGeo = new THREE.SphereGeometry(.1, 8, 6);
    const eggs = [];
    const baskets = new THREE.Group(); g.add(baskets);
    [[0, 11321, '11,321'], [1, 13685, '13,685']].forEach(([k, median, text]) => {
      const x = habX[k], z = -4.1;
      baskets.add(polyline(circle(x, 1, z, 1, .45), M.ink, true), polyline(circle(x, .1, z, .65, .3), M.ink, true));
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; baskets.add(thin([V(x + Math.cos(a), 1, z + Math.sin(a) * .45), V(x + Math.cos(a) * .65, .1, z + Math.sin(a) * .3)], M.thinInk)); }
      const total = Math.round(median / 500);
      for (let i = 0; i < total; i++) {
        const e = new THREE.Mesh(eggGeo, M.copperFill);
        const rest = V(x + ((i % 6) - 2.5) * .22 + (Math.floor(i / 6) % 2) * .08, .25 + Math.floor(i / 6) * .2, z + (i % 2) * .08);
        baskets.add(e); eggs.push({ e, rest, i });
      }
      label('eggs', at('eggs', x, 1.9, z), `median ${text}`, 'mark', v => v !== 'q12');
    });
    label('eggs', at('eggs', 3.9, .9, -4.1), 'one dot ≈ 500 eggs', 'note', v => v !== 'q12');
    ['9.9%', '46.6%', '20.7%'].forEach((p, k) => label('eggs', at('eggs', habX[k], .4, -3.2), p + ' with parasites', 'mark', v => v === 'q12'));
    const live = label('eggs', at('eggs', 3.9, 2.4, -3.2), '', 'live');
    let t0 = 0, clock = 0;
    exhibits.eggs = {
      variant(v) { baskets.visible = v !== 'q12'; t0 = clock; },
      spot(c) { live.el.textContent = variant === 'q12'
        ? `crab ${c.crab}: ${c.Habitat.toLowerCase()}, ${c.Parasite_presence === 'Yes' ? 'parasites' : 'no parasites'}`
        : `crab ${c.crab}: ${c.Egg_count.toLocaleString('en-GB')} eggs`; },
      update(dt, t) {
        clock = t;
        eggs.forEach(({ e, rest, i }) => {
          const u = still ? 1 : clamp((t - t0 - .6 - i * .09) / .7, 0, 1);
          e.visible = u > 0; e.position.copy(rest); e.position.y = rest.y + (1 - u * u) * 2.2 + Math.sin(t * 2 + i) * .008;
        });
      }
    };
  }

  { // food availability: three bowls
    const g = stationGroup('food');
    const heaps = [];
    FOOD.forEach((name, k) => {
      const x = foodX[k], z = 2.7;
      g.add(polyline(circle(x, .5, z, .95, .5), M.ink, true), polyline(circle(x, .05, z, .55, .3), M.ink, true));
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; g.add(thin([V(x + Math.cos(a) * .95, .5, z + Math.sin(a) * .5), V(x + Math.cos(a) * .55, .05, z + Math.sin(a) * .3)], M.thinInk)); }
      for (let i = 0; i < (k + 1) * 6; i++) {
        const p = solid(new THREE.IcosahedronGeometry(.13, 0), M.teal, 1);
        p.position.set(x + ((i % 6) - 2.5) * .24, .35 + Math.floor(i / 6) * .24, z); g.add(p); heaps.push(p);
      }
      label('food', at('food', x, 0, 3.8), `${name.toLowerCase()} food · ${[49, 59, 65][k]}`, 'unit');
      g.add(polyline([V(x - 1.2, .02, 1.3 - (57.667 / 5 - .5) * .42), V(x + 1.2, .02, 1.3 - (57.667 / 5 - .5) * .42)], M.copper));
    });
    label('food', at('food', 5.7, .02, 1.3 - 11 * .42), 'expected 57.7', 'note');
    const live = label('food', at('food', .1, 2, 2.7), '', 'live');
    exhibits.food = {
      variant() { },
      spot(c) { live.el.textContent = `crab ${c.crab}: ${c.Food_availability.toLowerCase()} food`; },
      update(dt, t) { heaps.forEach((p, i) => p.rotation.set(t * .4 + i, t * .6 + i * .7, 0)); }
    };
  }

  { // colour codes and satellite males
    const g = stationGroup('satellites');
    const female = makeHero(); female.root.scale.setScalar(.95); female.root.position.set(3.4, 0, 2); female.root.rotation.y = Math.PI * .82; g.add(female.root);
    const males = [0, 1, 2, 3].map(i => { const m = makeHero(); m.root.scale.setScalar(.45); g.add(m.root); return { m, a: i * 2.1, walked: 0 }; });
    const nodes = new THREE.Group(); g.add(nodes);
    const codes = label('satellites', at('satellites', -1.6, 0, -.4), 'colour 1 · 12 crabs', 'mark', v => v === 'meet');
    [2, 3, 4].forEach((c, i) => label('satellites', at('satellites', [-1.6, 1.3, 4.1][i], 0, -.55), 'code ' + c, 'tick', v => v === 'meet'));
    codes.pos.copy(at('satellites', -4.2, 0, -.55));
    label('satellites', at('satellites', -4, 0, .45), 'no satellites', 'unit', v => v === 'q13');
    label('satellites', at('satellites', -1.55, 0, .45), 'satellites', 'unit', v => v === 'q13');
    label('satellites', at('satellites', -5.6, 0, 1.05), 'no parasites', 'tick', v => v === 'q13');
    label('satellites', at('satellites', -5.6, 0, 2.45), 'parasites', 'tick', v => v === 'q13');
    nodes.add(polyline([V(-4.8, -.05, .55), V(-.3, -.05, .55), V(-.3, -.05, 3.4), V(-4.8, -.05, 3.4)], M.ink, true),
      polyline([V(-2.45, -.05, .55), V(-2.45, -.05, 3.4)], M.ink), polyline([V(-4.8, -.05, 1.95), V(-.3, -.05, 1.95)], M.ink));
    label('satellites', at('satellites', 3.6, 0, 4.7), 'illustration: not our data', 'note');
    exhibits.satellites = {
      variant(v) { nodes.visible = v === 'q13'; },
      spot() { },
      update(dt, t) {
        female.pose(t, 0, 0);
        males.forEach((s, i) => {
          if (i === 0) { // attached male, holding on behind
            s.m.root.position.set(3.4 + Math.sin(Math.PI * .82) * -1.25, .12, 2 + Math.cos(Math.PI * .82) * -1.25);
            s.m.root.rotation.y = female.root.rotation.y; s.m.pose(t + 1, 0, 0); return;
          }
          s.a += dt * .22; s.walked += dt * 1.1;
          const r = 2.05 + Math.sin(t * .5 + i) * .15;
          s.m.root.position.set(3.4 + Math.cos(s.a) * r, 0, 2 + Math.sin(s.a) * r * .85);
          s.m.root.rotation.y = Math.atan2(-Math.sin(s.a), Math.cos(s.a) * .85);
          s.m.pose(t + i, s.walked, 1);
        });
      }
    };
  }

  // ------------------------------------------------------------ the guide crab
  const hero = makeHero();
  scene.add(hero.root);
  // where the large crab strolls at each stop: centre x, centre z, radius x, radius z, size
  const STROLL = {
    intro: [0, .3, 1.1, .7, 1.2], temp: [3.4, 5.1, 1.7, .4, .58], width: [5.7, 1, .4, 1.3, .55], age: [3, 5.2, 2, .4, .55],
    scatter: [2.9, 1.7, 1.5, .55, .55], salinity: [3.2, 5.1, 1.5, .35, .55], weight: [.2, 3.9, 1.6, .45, .55],
    eggs: [3.2, 5.1, 1.5, .35, .55], food: [-5.6, .6, .6, 1.4, .55], satellites: [.4, 5.5, 1.6, .35, .5], end: [0, 3.4, 3.2, .8, 1]
  };
  const guide = { pos: V(0, 0, .2), a: .9, yaw: .9, walked: 0, amount: 1 };

  // ------------------------------------------------------------ state and camera
  let station = 'intro', variant = 'meet', step = 3, paused = false, t = 0, last = 0, spotAt = 0, spotted = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const look = V(0, 0, 0), eye = V(0, 6, 12);
  const pointer = { x: 0, y: 0 };
  addEventListener('pointermove', e => { pointer.x = e.clientX / innerWidth - .5; pointer.y = e.clientY / innerHeight - .5; });

  function view() {
    const w = innerWidth, h = innerHeight, wide = w > 900;
    // leave the left part of the screen for the card
    const card = wide && station !== 'intro' && station !== 'end' ? Math.min(w * .5, 660) : wide ? w * .36 : 0;
    const free = w - card;
    const intro = station === 'intro';
    const span = intro ? 8.6 : station === 'end' ? 12 : 13.6; // world units that must fit across the free area
    const tan = Math.tan(camera.fov * Math.PI / 360);
    const dist = clamp(span * h / (2 * tan * Math.max(free, 320)), intro ? 10 : 13, 38);
    const z = originZ(station);
    const lookAt = V(0, intro ? .35 : .5, z + (intro ? 0 : -.3));
    const elevation = intro ? .55 : station === 'end' ? .55 : .8; // radians above the sea floor
    const azimuth = intro ? .5 : 0;
    const want = V(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation)).multiplyScalar(dist).add(lookAt);
    return { want, lookAt, shift: card / 2, dist };
  }
  let shift = 0;

  function move(dt) {
    const v = view();
    const k = still || dt === 0 ? 1 : Math.min(1, dt * 2.1);
    eye.lerp(v.want, k); look.lerp(v.lookAt, k); shift += (v.shift - shift) * k;
    camera.position.copy(eye);
    if (!still && !paused) { camera.position.x += pointer.x * .9 + Math.sin(t * .23) * .16; camera.position.y += -pointer.y * .5 + Math.sin(t * .31) * .09; }
    camera.lookAt(look);
    camera.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight);
    scene.fog.near = v.dist + 8; scene.fog.far = v.dist + 42;
  }

  function formation(instant) {
    const targets = FORM[station]();
    const z0 = originZ(station);
    const special = station === 'satellites' && variant === 'q13' ? colourOne() : null;
    minis.forEach((m, i) => {
      const goal = (special || targets)[i].clone(); goal.z += z0;
      if (Math.abs(m.g.position.z - goal.z) > GAP * .6) // crabs from far away walk in from behind the new exhibit
        m.g.position.set(goal.x * 1.3 + ((i % 7) - 3) * .3, 0, goal.z + ((m.g.position.z > goal.z) ? 7 : -7));
      m.from.copy(m.g.position); m.to.copy(goal);
      m.start = t + (instant ? -9 : (i % 41) * .016);
      m.dur = instant ? .01 : 1.7 + (i % 9) * .07;
      // highlights and rings carry information, so they follow the variable on screen
      const rings = station === 'weight' || (station === 'eggs' && variant !== 'q9') || (station === 'satellites' && variant === 'q13' && m.c.color === 1);
      m.ring.visible = rings && m.c.Parasite_presence === 'Yes';
      m.dim = (station === 'satellites' && m.c.color !== 1 && variant === 'q13')
        || (station === 'weight' && ((variant === 'q8' && m.c.Parasite_presence === 'Yes') || (variant === 'q10' && m.c.Parasite_presence === 'No')))
        || (station === 'salinity' && m.c.Habitat === 'Mixed' && (variant === 'q6' || variant === 'q7'))
        || (station === 'eggs' && m.c.Habitat === 'Mixed' && variant === 'q9');
      m.g.scale.setScalar(station === 'intro' ? .14 : station === 'satellites' && m.c.color === 1 ? .15 : .115);
    });
    paintMinis();
  }
  function paintMinis() {
    minis.forEach(m => {
      m.body.material = m === spotted ? M.miniHi : m.dim ? M.miniDim : M.mini;
      m.outline.material = m.dim ? M.thinFaint : M.thinInk;
      m.a.visible = m.b.visible = !m.dim;
    });
  }

  function frame(dt) {
    const animate = !paused && !still;
    if (animate) t += dt;
    const calm = step >= 3 && /^q/.test(variant); // slow down while the answer is being read
    // guide crab
    const [cx, cz, rx, rz, size] = STROLL[station];
    if (animate) guide.a += dt * (calm ? .05 : station === 'intro' ? .24 : .3);
    const goal = V(cx + Math.cos(guide.a) * rx, 0, originZ(station) + cz + Math.sin(guide.a) * rz);
    if (Math.abs(guide.pos.z - goal.z) > GAP * .6) guide.pos.set(goal.x, 0, goal.z + 8);
    const before = guide.pos.clone();
    if (still || paused) guide.pos.copy(goal); else if (animate) guide.pos.lerp(goal, Math.min(1, dt * 1.6));
    const vel = guide.pos.clone().sub(before), speed = dt ? vel.length() / dt : 0;
    if (speed > .03) {
      let want = Math.atan2(vel.x, vel.z) - guide.yaw;
      want = Math.atan2(Math.sin(want), Math.cos(want));
      guide.yaw += want * Math.min(1, dt * 3.5);
    }
    guide.walked += Math.min(vel.length() / size, dt * 1.7);
    guide.amount += (clamp(speed * 4, 0, 1) - guide.amount) * Math.min(1, dt * 4);
    hero.root.position.copy(guide.pos); hero.root.rotation.y = guide.yaw;
    hero.root.scale.setScalar(hero.root.scale.x + (size - hero.root.scale.x) * (still ? 1 : Math.min(1, dt * 3)));
    hero.pose(t, guide.walked, still ? 0 : guide.amount);

    // small crabs
    minis.forEach(m => {
      const u = still ? 1 : clamp((t - m.start) / m.dur, 0, 1), e = u * u * (3 - 2 * u);
      m.g.position.lerpVectors(m.from, m.to, e);
      const walking = u > 0 && u < 1 && m.from.distanceToSquared(m.to) > .02;
      const face = walking ? Math.atan2(m.to.x - m.from.x, m.to.z - m.from.z) : Math.PI + Math.sin(t * .6 + m.phase) * .16;
      m.yaw += Math.atan2(Math.sin(face - m.yaw), Math.cos(face - m.yaw)) * (still ? 1 : Math.min(1, dt * 6));
      m.g.rotation.y = m.yaw;
      const sway = Math.sin(t * (walking ? 17 : 2.2) + m.phase) * (walking ? .3 : .07);
      m.a.rotation.y = sway; m.b.rotation.y = -sway;
      m.g.position.y = walking ? Math.abs(Math.sin(t * 9 + m.phase)) * .03 : 0;
    });

    // every few seconds, read one crab on the current exhibit
    if (t >= spotAt && exhibits[station]) {
      spotAt = t + (calm ? 5 : 2.4);
      const pool = minis.filter(m => !m.dim && (station !== 'salinity' || m.c.Habitat !== 'Mixed'));
      spotted = pool[Math.floor(Math.random() * pool.length)];
      exhibits[station].spot(spotted.c); paintMinis();
    }
    if (spotted) spotted.g.position.y = .25 + Math.sin(t * 5) * .06;
    exhibits[station]?.update(dt, t);

    if (animate) {
      drifters.forEach(d => { d.s.position.x += d.v * dt; if (d.s.position.x > 34) d.s.position.x = -34; });
      weed.forEach(w => w.g.rotation.z = Math.sin(t * 1.1 + w.p) * .17);
    }
    move(still ? 0 : dt);
    renderer.render(scene, camera);
    place();
  }

  const P = V(0, 0, 0);
  function place() {
    labels.forEach(l => {
      const show = l.station === station && (!l.when || l.when(variant)) && l.el.textContent;
      if (show) {
        P.copy(l.pos).project(camera);
        if (P.z < 1) l.el.style.transform = `translate(-50%,-50%) translate(${(P.x + 1) / 2 * innerWidth}px,${(1 - P.y) / 2 * innerHeight}px)`;
      }
      l.el.hidden = !show;
    });
  }

  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (!paused) frame(dt); // while paused, only a change of card or window size redraws
    requestAnimationFrame(loop);
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    fat.forEach(m => m.resolution.set(innerWidth, innerHeight));
    if (still || paused) redraw();
  }
  function redraw() { frame(0); frame(0); }

  window.CrabScene = {
    go(name, v) {
      if (name === station && v === variant) return;
      const moved = name !== station;
      station = name; variant = v; spotted = null; spotAt = t + 1.4;
      labels.filter(l => l.el.classList.contains('live')).forEach(l => l.el.textContent = '');
      exhibits[station]?.variant(variant);
      formation(still || paused);
      if (moved && exhibits[station]) exhibits[station].variant(variant);
      if (still || paused) redraw();
    },
    setStep(s) { step = s; if (still || paused) redraw(); },
    setPaused(p) { paused = p; },
    setTheme() { applyTheme(); if (still || paused) redraw(); }
  };

  applyTheme(); resize(); addEventListener('resize', resize);
  const start = window.pendingScene || ['intro', 'meet'];
  station = ''; window.CrabScene.go(...start);
  minis.forEach(m => m.g.position.copy(m.to));
  const first = view(); eye.copy(first.want); look.copy(first.lookAt); shift = first.shift;
  guide.pos.z = originZ(station) + STROLL[station][1];
  hero.root.scale.setScalar(STROLL[station][4]);
  requestAnimationFrame(loop);
  dispatchEvent(new Event('sceneready'));
})();
