/* Agia — maquette TV (16/12) : la rue 3D de Paris, de nuit, dans une télévision cathodique.
 * Dérivé de Site/js/rue3d.js (v7). Différences : 5 arrêts = 5 onglets du site (de vrais lieux, voir lieux3d.js),
 * ambiance nocturne (lune, réverbères au sodium, brume sombre), rendu basse définition (~300 lignes)
 * puis passe « tube cathodique » : courbure, lignes de balayage, masque RVB, aberration, bruit, glitchs modérés.
 *
 * ---- en-tête d'origine ----
 * Agia — Archives : quartier de Paris en 3D (WebGL, Three.js)
 *
 * Remplace la rue en CSS 3D quand WebGL est disponible ; sinon la version CSS reste.
 * Les œuvres sont collées à même la pierre des immeubles haussmanniens, à hauteur de rue,
 * avec une taille (×1 à ×1,6) et une inclinaison (±10°) tirées au hasard à chaque visite.
 * La caméra parcourt plusieurs rues (virages, carrefours, ronds-points, pattes d'oie) au lendemain
 * d'une manifestation : poubelles renversées, pneus brûlés, barrières, palettes, pavés, tracts.
 *
 * Ce qui garde les IPS hauts :
 *  - rendu à la demande : on ne dessine que pendant les déplacements de caméra (0 image au repos) ;
 *  - aucun post-traitement plein écran (tonemapping et brume sont faits dans les shaders) ;
 *  - textures générées une seule fois au chargement (aucun fichier à télécharger) ;
 *  - tout le décor fixe est fusionné en quelques maillages, le mobilier est en « instancing »
 *    (une vingtaine d'appels de dessin pour tout le quartier) ;
 *  - ombres recalculées seulement quand la caméra bouge, sur une zone limitée autour d'elle ;
 *  - résolution adaptative : si les IPS chutent, la définition baisse toute seule (puis les ombres) ;
 *  - rien n'est dessiné quand la section n'est pas à l'écran.
 *
 * Debug : ?fps affiche les IPS pendant les déplacements ; ?css force l'ancienne version (pour comparer).
 */
import * as THREE from './vendor/three.module.min.js';
import { LIEUX, makeLieu } from './lieux3d.js';

var A = window.AgiaArchives;
var street = document.getElementById('street');
if (A && street && !/[?&]css\b/.test(location.search)) start(); // ?css : forcer l'ancienne version

function start() {
  /* ---------- Démarrage : dès que le navigateur est libre après le chargement, ou plus tôt si la
   * section approche de l'écran ; la rue est donc prête avant que le visiteur n'y arrive ---------- */
  var io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) boot(); }, { rootMargin: '1200px 0px' });
    io.observe(street);
  }
  var idle = function () {
    if (window.requestIdleCallback) requestIdleCallback(boot, { timeout: 2500 }); else setTimeout(boot, 300);
  };
  if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle);
  function boot() {
    if (start.done) return;
    start.done = true;
    if (io) io.disconnect();
    try { init(); } catch (err) { console.warn('[rue3d] WebGL indisponible, version CSS conservée.', err); document.body.classList.add('no-3d'); if (A.ready) A.ready(); }
  }
}

/* ======================================================================== */

function init() {
  var dpr = window.devicePixelRatio || 1;
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var low = coarse || (navigator.hardwareConcurrency || 4) <= 4 || window.innerWidth < 760;
  var Q = low
    ? { prMax: 1, prMin: 0.5, shadows: false, aniso: 2, tex: 0.5, aa: false, props: 0.6 }
    : { prMax: 1, prMin: 0.55, shadows: false, aniso: 4, tex: 0.5, aa: false, props: 1 };
  var saved = parseFloat(sessionStorage.getItem('rue3d-pr'));
  var pr = saved > 0 ? Math.min(saved, Q.prMax) : Q.prMax;

  var canvas = document.createElement('canvas');
  canvas.className = 'street__gl';
  canvas.setAttribute('aria-hidden', 'true');
  var renderer = new THREE.WebGLRenderer({
    canvas: canvas, antialias: Q.aa, alpha: true, stencil: false,
    powerPreference: 'high-performance'
  });
  renderer.setClearColor(0x000000, 0); // le ciel = le dégradé CSS derrière le canvas
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // garde les gris de la DA
  renderer.shadowMap.enabled = Q.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  // la rue est dessinée dans une texture (crt.rt) puis passée au filtre de la télé : la sortie suit l'écran (net),
  // et « pr » règle seulement le nombre de lignes de la rue (on le baisse si l'ordinateur peine)
  var OUT = Math.min(dpr, 2);
  renderer.setPixelRatio(OUT);
  var maxAniso = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy());

  /* ---------- Scène, brume, caméra ---------- */
  var scene = new THREE.Scene();
  var FOG = new THREE.Color('#12151b');
  scene.fog = new THREE.Fog(FOG, 700, 5600);
  var camera = new THREE.PerspectiveCamera(40, 1, 20, 8000);
  camera.rotation.order = 'YXZ';
  // ciel : dôme qui suit la caméra, de la couleur exacte de la brume à l'horizon (aucune ligne d'horizon visible)
  var sky = makeSkyDome(FOG);
  scene.add(sky);

  /* ---------- Lumière : ciel couvert (IBL) + soleil voilé ---------- */
  scene.environment = makeSkyEnvironment(renderer);
  scene.environmentIntensity = 0.1;
  var sun = new THREE.DirectionalLight('#8c9cbd', 0.35); // lune
  var SUN_OFFSET = new THREE.Vector3(-1500, 2600, 900);
  sun.castShadow = Q.shadows;
  if (Q.shadows) {
    sun.shadow.mapSize.set(1024, 1024);
    var sc = sun.shadow.camera;
    sc.left = -2600; sc.right = 2600; sc.top = 2600; sc.bottom = -2600; sc.near = 50; sc.far = 7000;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 4;
    sun.shadow.radius = 3;
  }
  scene.add(sun, sun.target);

  /* ---------- Constantes (1 unité ≈ 1 cm) ---------- */
  var works = A.works, N = works.length;
  var GROUND = -550, FH = 2140, FW = 2600, WALK = 260, KERB = 16;
  var MODS = 4;                         // 4 modules d'immeubles par côté et par rue
  var BASE = 475, DBASE = 1400;         // taille de base des collages (×1,25) et recul de caméra associé
  var CAM_Y = GROUND + 175;             // hauteur d'œil
  var rnd = rng(1871);                  // tracé du quartier : le même à chaque visite
  var V2 = THREE.Vector2, UP = new THREE.Vector3(0, 1, 0);
  function dir(a) { return new V2(Math.cos(a), Math.sin(a)); }
  function leftOf(u) { return new V2(u.y, -u.x); }
  function rad(d) { return d * Math.PI / 180; }

  var T = makeTextures(Q.tex);
  [T.ground.map, T.ground.normal, T.ground.rough, T.walk.map, T.walk.normal, T.walk.rough, T.rail, T.zinc].forEach(function (t) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
  });
  [T.facade.map, T.facade.normal, T.facade.rough].forEach(function (t) { t.anisotropy = maxAniso; });

  /* ======================================================================
   * 1. Plan du quartier : une suite de rues reliées par des carrefours variés
   * ==================================================================== */
  // turn : virage pris par la caméra ; extra : autres rues du carrefour (angles relatifs à l'arrivée)
  var PLAN = [
    { type: 'cross', turn: 90, extra: [0, -90] },
    { type: 'fork', turn: -35, extra: [35] },                 // patte d'oie
    { type: 'round', turn: 60, extra: [-60, -120] },          // rond-point (sortie à droite : tour court)
    { type: 'cross', turn: -60, extra: [0, 110] },            // carrefour en biais
    { type: 'tee', turn: -70, extra: [110] },                 // rue qui bute sur un immeuble
    { type: 'fork', turn: 30, extra: [-30, -95] },            // patte d'oie à trois branches
    { type: 'round', turn: 45, extra: [-70, 120] },
    { type: 'cross', turn: -80, extra: [0, 100] },
    { type: 'fork', turn: 40, extra: [-25] }
  ];
  // chaque rue porte 2 œuvres, et chaque carrefour 1 (sur un immeuble du carrefour)
  var nSeg = Math.max(1, Math.ceil((N + 1) / 3));
  var segHW = [], segHead = [], heading = -Math.PI / 2;
  for (var i = 0; i < nSeg; i++) segHW.push(1180 + rnd() * 170);
  var nodes = [{ type: 'end', branches: [{ u: dir(heading), hw: segHW[0], route: true }] }];
  segHead.push(heading);
  for (i = 1; i < nSeg; i++) {
    var plan = PLAN[(i - 1) % PLAN.length], hin = heading, hout = heading + rad(plan.turn);
    var br = [{ u: dir(hin + Math.PI), hw: segHW[i - 1], route: true }, { u: dir(hout), hw: segHW[i], route: true }];
    plan.extra.forEach(function (a) { br.push({ u: dir(hin + rad(a)), hw: 950 + rnd() * 350, route: false, len: 4200 + rnd() * 2600 }); });
    nodes.push({ type: plan.type, branches: br });
    heading = hout; segHead.push(heading);
  }
  nodes.push({ type: 'end', branches: [{ u: dir(heading + Math.PI), hw: segHW[nSeg - 1], route: true }] });

  // recul des façades autour de chaque carrefour (assez pour que deux rues voisines ne se chevauchent pas)
  nodes.forEach(function (nd) {
    nd.branches.sort(function (a, b) { return Math.atan2(a.u.y, a.u.x) - Math.atan2(b.u.y, b.u.x); });
    if (nd.type === 'end') { nd.e = 0; return; }
    var e = nd.type === 'round' ? 3200 : 2000, n = nd.branches.length;
    for (var j = 0; j < n; j++) {
      var a = nd.branches[j], b = nd.branches[(j + 1) % n];
      var gap = Math.atan2(b.u.y, b.u.x) - Math.atan2(a.u.y, a.u.x);
      if (gap <= 0) gap += Math.PI * 2;
      if (gap < Math.PI - 0.01) e = Math.max(e, Math.max(a.hw, b.hw) / Math.tan(gap / 2) + 450);
    }
    nd.e = e;
  });
  nodes[0].p = new V2(0, 0);
  for (i = 1; i < nodes.length; i++) {
    nodes[i].p = nodes[i - 1].p.clone().add(dir(segHead[i - 1]).multiplyScalar(nodes[i - 1].e + nodes[i].e + MODS * FW));
  }

  // rues : tronçons du parcours + rues adjacentes (en impasse visuelle, fermées par un immeuble)
  var streets = [];
  for (i = 0; i < nSeg; i++) {
    var a0 = nodes[i], a1 = nodes[i + 1], len = a0.p.distanceTo(a1.p);
    streets.push({ a: a0.p, u: dir(segHead[i]), hw: segHW[i], from: a0.e, to: len - a1.e, len: len, route: true, seg: i, na: i, nb: i + 1 });
  }
  nodes.forEach(function (nd, ni) {
    nd.branches.forEach(function (b) {
      if (b.route) return;
      var s = { a: nd.p, u: b.u, hw: b.hw, from: nd.e, to: b.len, len: b.len, route: false, na: ni, nb: -1, branch: b };
      trimBranch(s);
      b.len = s.len = s.to;
      streets.push(s);
    });
  });
  // une rue adjacente ne doit pas rentrer dans une autre rue du quartier
  function trimBranch(s) {
    for (var d = s.from + 400; d < s.to; d += 200) {
      var px = s.a.x + s.u.x * d, pz = s.a.y + s.u.y * d, hit = false;
      for (var k = 0; k < streets.length && !hit; k++) {
        var o = streets[k];
        if (o.na === s.na || o.nb === s.na) continue;
        if (segDist(px, pz, o) < s.hw + o.hw + 900) hit = true;
      }
      for (k = 0; k < nodes.length && !hit; k++) {
        if (k !== s.na && Math.hypot(px - nodes[k].p.x, pz - nodes[k].p.y) < nodes[k].e + s.hw + 1500) hit = true;
      }
      if (hit) { s.to = Math.max(s.from + 1800, d - 600); return; }
    }
  }
  function segDist(px, pz, o) {
    var dx = px - o.a.x, dz = pz - o.a.y, t = Math.max(0, Math.min(o.len, dx * o.u.x + dz * o.u.y));
    return Math.hypot(dx - o.u.x * t, dz - o.u.y * t);
  }

  // façades : deux côtés par rue + pans coupés aux carrefours + immeubles qui ferment les impasses
  var pieces = [];
  streets.forEach(function (s) {
    [-1, 1].forEach(function (sd) {
      var v = leftOf(s.u).multiplyScalar(sd);
      pieces.push({
        p0: s.a.clone().addScaledVector(s.u, s.from).addScaledVector(v, s.hw),
        p1: s.a.clone().addScaledVector(s.u, s.to).addScaledVector(v, s.hw),
        n: v.clone().negate(), street: s, side: sd
      });
    });
    if (!s.route) {
      var vl = leftOf(s.u), end = s.a.clone().addScaledVector(s.u, s.to);
      pieces.push({ p0: end.clone().addScaledVector(vl, s.hw), p1: end.clone().addScaledVector(vl, -s.hw), n: s.u.clone().negate(), wall: true });
    }
  });
  nodes.forEach(function (nd, ni) {
    var n = nd.branches.length;
    for (var j = 0; j < n; j++) {
      var a = nd.branches[j], b = nd.branches[(j + 1) % n];
      var va = new V2(-a.u.y, a.u.x), vb = new V2(-b.u.y, b.u.x); // côté « suivant » de a, côté « précédent » de b
      var pa = nd.p.clone().addScaledVector(a.u, nd.e).addScaledVector(va, a.hw);
      var pb = nd.p.clone().addScaledVector(b.u, nd.e).addScaledVector(vb, -b.hw);
      if (pa.distanceTo(pb) < 30) continue;
      var t = pb.clone().sub(pa).normalize(), nn = new V2(-t.y, t.x);
      var ref = nd.p.clone().addScaledVector(a.u.clone().add(b.u), 60);
      if (nn.dot(ref.clone().sub(pa)) < 0) nn.negate();
      pieces.push({ p0: pa, p1: pb, n: nn, corner: true, node: ni });
    }
  });

  /* ======================================================================
   * 2. Œuvres : collées au centre d'un module d'immeuble, taille et inclinaison au hasard
   * ==================================================================== */
  // centres des modules d'une façade (mêmes calculs que la construction plus bas)
  function modules(pc) {
    var n3 = new THREE.Vector3(pc.n.x, 0, pc.n.y), xl = new THREE.Vector3().crossVectors(UP, n3);
    var p0 = pc.p0, p1 = pc.p1;
    if ((p1.x - p0.x) * xl.x + (p1.y - p0.y) * xl.z < 0) { p0 = pc.p1; p1 = pc.p0; }
    var len = p0.distanceTo(p1), m = len < FW * 0.75 ? 1 : Math.max(1, Math.round(len / FW)), w = len / m, out = [];
    for (var j = 0; j < m; j++) out.push({ p: new V2(p0.x + xl.x * w * (j + 0.5), p0.y + xl.z * w * (j + 0.5)), w: len < FW * 0.75 ? len : w });
    return out;
  }
  var posters = [];
  works.forEach(function (w, k) {
    var g = Math.floor(k / 3), j = k % 3, scale = 1 + Math.random() * 0.6, tilt = rad((Math.random() * 2 - 1) * 10), P;
    if (j < 2 || g + 1 >= nodes.length - 1) {
      // dans la rue : modules 1 et 2, un de chaque côté
      var s = streets[Math.min(nSeg - 1, g)], jj = Math.min(j, 1);
      var sv = leftOf(s.u).multiplyScalar(jj === 0 ? 1 : -1);
      P = { s: s, side: sv, n: sv.clone().negate(), p: s.a.clone().addScaledVector(s.u, s.from + FW * (jj + 1.5)).addScaledVector(sv, s.hw) };
    } else {
      // au carrefour : sur le pan coupé le plus en face de la caméra qui arrive
      var ni = g + 1, uin = dir(segHead[ni - 1]), best = null, bs = -2;
      pieces.forEach(function (pc) {
        if (!pc.corner || pc.node !== ni || pc.p0.distanceTo(pc.p1) < 900) return;
        var sc = -(pc.n.x * uin.x + pc.n.y * uin.y);
        if (sc > bs) { bs = sc; best = pc; }
      });
      var mods = modules(best), md = mods[Math.floor((mods.length - 1) / 2)];
      var nd = nodes[ni], toC = nd.p.distanceTo(md.p);
      var room = toC - (nd.type === 'round' ? 1150 : 500);   // recul possible sans entrer dans l'îlot
      scale = Math.min(scale, (md.w - 260) / BASE, room / DBASE);
      P = { node: nd, n: best.n.clone(), p: md.p.clone(), s: streets[g] };
    }
    P.k = k; P.scale = scale; P.size = BASE * scale; P.tilt = tilt; P.y = GROUND + 40 + P.size / 2;
    // onglet du site : un vrai lieu (galerie, arcade, cabine, cinéma, boîte) au lieu d'une affiche collée
    var L = LIEUX[w.id];
    if (L) {
      P.lieu = L; P.size = L.w; P.tilt = 0; P.y = GROUND + L.y;
      P.D = P.node ? Math.min(L.D, room - (L.out || 0)) : L.D;
      if (L.out) P.p.addScaledVector(P.n, L.out);
    }
    posters.push(P);
  });

  /* ======================================================================
   * 3. Trajet de la caméra : ligne médiane des rues, adoucie, contourne les ronds-points
   * ==================================================================== */
  var raw = [nodes[0].p.clone()];
  for (i = 1; i < nodes.length - 1; i++) {
    var nd = nodes[i], uin = dir(segHead[i - 1]), uout = dir(segHead[i]);
    if (nd.type === 'round') {
      // entrée et sortie en courbes de Bézier tangentes à l'anneau : aucune cassure de direction
      var R = 1700, LEAD = R + 1600, H = 1000;
      var a0r = Math.atan2(-uin.y, -uin.x), a1r = Math.atan2(uout.y, uout.x);
      while (a1r >= a0r) a1r -= Math.PI * 2;               // on tourne en laissant l'îlot à gauche
      var span = a0r - a1r, dl = Math.min(rad(55), span / 3);
      var aE = a0r - dl, aX = a1r + dl;
      var ringP = function (a) { return new V2(nd.p.x + Math.cos(a) * R, nd.p.y + Math.sin(a) * R); };
      var ringD = function (a) { return new V2(Math.sin(a), -Math.cos(a)); };   // tangente dans le sens du trajet
      var RA = nd.p.clone().addScaledVector(uin, -LEAD), RB = nd.p.clone().addScaledVector(uout, LEAD);
      var E = ringP(aE), X = ringP(aX);
      var bez = function (p0, p1, p2, p3, n, incl0) {
        for (var bt = incl0 ? 0 : 1; bt <= n; bt++) {
          var t = bt / n, u = 1 - t;
          raw.push(new V2(u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
                          u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y));
        }
      };
      bez(RA, RA.clone().addScaledVector(uin, H), E.clone().addScaledVector(ringD(aE), -H * 0.8), E, 14, true);
      var steps = Math.max(1, Math.ceil((aE - aX) / rad(6)));
      for (var st = 1; st < steps; st++) raw.push(ringP(aE + (aX - aE) * st / steps));
      bez(X, X.clone().addScaledVector(ringD(aX), H * 0.8), RB.clone().addScaledVector(uout, -H), RB, 14, true);
    } else {
      var rc = nd.e * 0.6;
      raw.push(nd.p.clone().addScaledVector(uin, -rc), nd.p.clone(), nd.p.clone().addScaledVector(uout, rc));
    }
  }
  raw.push(nodes[nodes.length - 1].p.clone());
  var path = resample(chaikin(chaikin(raw)), 40);
  function chaikin(pts) {
    var out = [pts[0]];
    for (var j = 0; j < pts.length - 1; j++) {
      var p = pts[j], q = pts[j + 1];
      out.push(new V2(p.x * 0.75 + q.x * 0.25, p.y * 0.75 + q.y * 0.25), new V2(p.x * 0.25 + q.x * 0.75, p.y * 0.25 + q.y * 0.75));
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function resample(pts, stepLen) {
    var xs = [], zs = [], acc = 0, j = 0, segLen, t = 0;
    xs.push(pts[0].x); zs.push(pts[0].y);
    for (j = 0; j < pts.length - 1; j++) {
      segLen = pts[j].distanceTo(pts[j + 1]);
      if (segLen < 1e-6) continue;
      t = stepLen - acc;
      while (t <= segLen) {
        xs.push(pts[j].x + (pts[j + 1].x - pts[j].x) * t / segLen);
        zs.push(pts[j].y + (pts[j + 1].y - pts[j].y) * t / segLen);
        t += stepLen;
      }
      acc = segLen - (t - stepLen);
    }
    return { x: xs, z: zs, step: stepLen, len: (xs.length - 1) * stepLen };
  }
  function at(s) {
    s = Math.max(0, Math.min(path.len, s));
    var f = s / path.step, i0 = Math.min(path.x.length - 2, Math.floor(f)), t = f - i0;
    var x = path.x[i0] + (path.x[i0 + 1] - path.x[i0]) * t, z = path.z[i0] + (path.z[i0 + 1] - path.z[i0]) * t;
    var a = Math.max(0, i0 - 4), b = Math.min(path.x.length - 1, i0 + 5);
    var tx = path.x[b] - path.x[a], tz = path.z[b] - path.z[a], tl = Math.hypot(tx, tz) || 1;
    return { x: x, z: z, tx: tx / tl, tz: tz / tl };
  }
  function project(x, z) {
    var best = 0, bd = Infinity;
    for (var j = 0; j < path.x.length; j++) {
      var d = (path.x[j] - x) * (path.x[j] - x) + (path.z[j] - z) * (path.z[j] - z);
      if (d < bd) { bd = d; best = j; }
    }
    return best * path.step;
  }

  // point de vue sur l'œuvre k : de biais, en amont, recul proportionnel à la taille, toujours sur la chaussée
  function view(k) {
    var P = posters[k], D = P.D || DBASE * P.scale, cx, cz;
    if (P.node) {                                     // pan coupé : de face, depuis la place
      cx = P.p.x + P.n.x * D; cz = P.p.y + P.n.y * D;
      if (P.lieu && P.lieu.turn) {                    // un objet posé sur le trottoir se lit mieux de trois quarts
        var ca = Math.cos(rad(P.lieu.turn)), sa = Math.sin(rad(P.lieu.turn));
        cx = P.p.x + (P.n.x * ca - P.n.y * sa) * D; cz = P.p.y + (P.n.x * sa + P.n.y * ca) * D;
      }
    } else {
      var th = rad(38), cosT = Math.min(Math.cos(th), (2 * P.s.hw - 480) / D);
      th = Math.acos(cosT);
      cx = P.p.x + P.n.x * D * cosT - P.s.u.x * D * Math.sin(th);
      cz = P.p.y + P.n.y * D * cosT - P.s.u.y * D * Math.sin(th);
    }
    var s = project(cx, cz), b = frameAt(s), nx = b.nx, nz = b.nz;
    var l = (cx - b.x) * nx + (cz - b.z) * nz;
    return {
      s: s, l: l, cx: cx - (b.x + nx * l), cz: cz - (b.z + nz * l),
      yaw: Math.atan2(-(P.p.x - cx), -(P.p.y - cz)),
      pitch: Math.atan2(P.y - CAM_Y, D)
    };
  }
  var views = posters.map(function (p, k) { return view(k); });

  // repère le long du trajet, lissé sur 14 m : aux angles de rue, la normale tourne en douceur au lieu de pivoter
  // d'un coup (avec une caméra loin du trajet, ce pivot faisait sauter l'image juste avant d'arriver à la cabine)
  function frameAt(s) {
    var b = at(s), p = at(s - 700), q = at(s + 700), tx = q.x - p.x, tz = q.z - p.z, L = Math.hypot(tx, tz) || 1;
    return { x: (p.x + q.x + 2 * b.x) / 4, z: (p.z + q.z + 2 * b.z) / 4, nx: tz / L, nz: -tx / L };
  }
  function lerpAngle(a, b, t) {
    var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return a + d * t;
  }
  // état de la caméra entre deux points de vue (e : avancement 0 → 1, déjà adouci)
  function camAt(F, G, e) {
    var ds = G.s - F.s, far = Math.abs(ds) > 1800;
    var s = F.s + ds * e, b = frameAt(s), nx = b.nx, nz = b.nz;
    var bump = Math.sin(Math.PI * e);
    var l = (F.l + (G.l - F.l) * e) * (1 - (far ? 0.75 : 0.35) * bump);
    var cx = F.cx + (G.cx - F.cx) * e, cz = F.cz + (G.cz - F.cz) * e;
    var x = b.x + nx * l + cx, z = b.z + nz * l + cz;
    var q = at(s + (ds >= 0 ? 1 : -1) * 1500);        // regard loin devant : pas d'à-coups dans les courbes
    var w = Math.pow(bump, 1.5) * (far ? 0.9 : 0.45);
    var yaw = lerpAngle(lerpAngle(F.yaw, G.yaw, e), Math.atan2(-(q.x - x), -(q.z - z)), w);
    var pitch = (F.pitch + (G.pitch - F.pitch) * e) * (1 - w);
    return { s: s, l: l, cx: cx, cz: cz, x: x, z: z, yaw: yaw, pitch: pitch };
  }

  /* ---------- Zones à garder libres : trajets de caméra et lignes de vue vers les œuvres ---------- */
  var CELL = 400, grid = {};
  function mark(x, z) { var key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); (grid[key] = grid[key] || []).push(x, z); }
  function isFree(x, z, r) {
    var cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), n = Math.ceil(r / CELL);
    for (var a = cx - n; a <= cx + n; a++) for (var b = cz - n; b <= cz + n; b++) {
      var l = grid[a + ',' + b];
      if (!l) continue;
      for (var j = 0; j < l.length; j += 2) if ((l[j] - x) * (l[j] - x) + (l[j + 1] - z) * (l[j + 1] - z) < r * r) return false;
    }
    return true;
  }
  views.forEach(function (v, k) {
    var c = camAt(v, v, 0), P = posters[k];
    // lignes de vue vers le centre et les bords de l'œuvre
    var t = new V2(-P.n.y, P.n.x);
    [-0.55, 0, 0.55].forEach(function (o) {
      var ex = P.p.x + t.x * P.size * o, ez = P.p.y + t.y * P.size * o;
      for (var f = 0; f <= 1; f += 0.06) mark(c.x + (ex - c.x) * f, c.z + (ez - c.z) * f);
    });
    if (k < views.length - 1) for (var e = 0; e <= 1; e += 0.02) { var m = camAt(v, views[k + 1], e); mark(m.x, m.z); }
    // devant un lieu : le trottoir reste dégagé (pas de réverbère, potelet ni barricade devant la porte)
    if (P.lieu) for (var o2 = -0.6; o2 <= 0.6; o2 += 0.1) for (var d2 = 0; d2 <= 420; d2 += 70) mark(P.p.x + t.x * P.size * o2 + P.n.x * d2, P.p.y + t.y * P.size * o2 + P.n.y * d2);
  });

  /* ======================================================================
   * 4. Construction du décor fixe (fusionné : quelques appels de dessin)
   * ==================================================================== */
  var GRAF = makeGraffitiAtlas();
  var grafM = new Chunked();
  var facM = new Chunked(), stoneM = new Chunked(), railM = new Chunked(), zincM = new Chunked(), walkM = new Chunked(), kerbM = new Chunked();
  var basis = new THREE.Matrix4(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  var boxCache = {};
  function box(w, h, d) { var key = w + 'x' + h + 'x' + d; return boxCache[key] || (boxCache[key] = new THREE.BoxGeometry(w, h, d)); }

  // ouvertures des lieux sur un module de façade : [début, fin] le long du mur (depuis le centre c), hauteur
  function holesOn(c, xl, n3, w) {
    var out = [];
    posters.forEach(function (P) {
      if (!P.lieu || !P.lieu.hole || P.n.x * n3.x + P.n.y * n3.z < 0.99) return;
      var dx = P.p.x - c.x, dz = P.p.y - c.z;
      if (Math.abs(dx * n3.x + dz * n3.z) > 30) return;
      var t = dx * xl.x + dz * xl.z, H = P.lieu.hole, a = Math.max(-w / 2, t + H[0]), b = Math.min(w / 2, t + H[1]);
      if (b > a + 1) out.push([a, b, H[2]]);
    });
    return out.sort(function (p, q) { return p[0] - q[0]; });
  }
  pieces.forEach(function (pc, pi) {
    var p0 = pc.p0, p1 = pc.p1, n3 = new THREE.Vector3(pc.n.x, 0, pc.n.y);
    var xl = new THREE.Vector3().crossVectors(UP, n3);
    if ((p1.x - p0.x) * xl.x + (p1.y - p0.y) * xl.z < 0) { var tmp = p0; p0 = p1; p1 = tmp; }
    var len = p0.distanceTo(p1);
    if (len < 20) return;
    var mid = new THREE.Vector3((p0.x + p1.x) / 2, 0, (p0.y + p1.y) / 2);
    basis.makeBasis(xl, UP, n3);
    var tone = 0.9 + rnd() * 0.14, col = [tone, tone * (0.99 + rnd() * 0.02), tone * (0.97 + rnd() * 0.04)];

    // façade : modules de 2 immeubles, en miroir au hasard ; pan coupé étroit = partie centrale du module
    var m = len < FW * 0.75 ? 1 : Math.max(1, Math.round(len / FW)), w = len / m;
    for (var j = 0; j < m; j++) {
      var c = new THREE.Vector3(p0.x, 0, p0.y).addScaledVector(xl, w * (j + 0.5));
      var u0 = 0, u1 = 1;
      if (len < FW * 0.75) { u0 = 0.5 - len / FW / 2; u1 = 0.5 + len / FW / 2; }
      if (rnd() < 0.5) { var t2 = u0; u0 = u1; u1 = t2; }       // miroir : le centre (où l'on colle) reste aveugle
      // ouvertures des lieux (vitrines, porches) : le mur est découpé, la salle est construite derrière (lieux3d.js)
      var hs = holesOn(c, xl, n3, w);
      if (!hs.length) facM.at(mid.x, mid.z).quad(c, xl, w, GROUND, FH, n3, u0, u1, 0, 1, col);
      else {
        var U = function (t) { return u0 + (u1 - u0) * (t + w / 2) / w; }, prev = -w / 2;
        hs.forEach(function (hh) {
          if (hh[0] > prev) facM.at(mid.x, mid.z).quad(c.clone().addScaledVector(xl, (prev + hh[0]) / 2), xl, hh[0] - prev, GROUND, FH, n3, U(prev), U(hh[0]), 0, 1, col);
          facM.at(mid.x, mid.z).quad(c.clone().addScaledVector(xl, (hh[0] + hh[1]) / 2), xl, hh[1] - hh[0], GROUND + hh[2], FH - hh[2], n3, U(hh[0]), U(hh[1]), hh[2] / FH, 1, col);
          prev = hh[1];
        });
        if (prev < w / 2) facM.at(mid.x, mid.z).quad(c.clone().addScaledVector(xl, (prev + w / 2) / 2), xl, w / 2 - prev, GROUND, FH, n3, U(prev), U(w / 2), 0, 1, col);
      }
      // graffitis au rez-de-chaussée (jamais sous une œuvre)
      var ng = 1 + Math.floor(rnd() * 3.5);
      for (var gi = 0; gi < ng; gi++) {
        var cell = Math.floor(rnd() * GRAF.cells), gwid = GRAF.w[cell] * (1.2 + rnd() * 0.7);
        var off = (rnd() - 0.5) * Math.max(0, w - gwid - 60), gy = GROUND + KERB + 10 + rnd() * (rnd() < 0.8 ? 160 : 300);
        var gc = c.clone().addScaledVector(xl, off), clear = true;
        posters.forEach(function (P) {
          if (Math.hypot(P.p.x - gc.x, P.p.y - gc.z) < P.size / 2 + gwid / 2 + 80) clear = false;
        });
        if (!clear) continue;
        var uv = GRAF.uv(cell);
        grafM.at(mid.x, mid.z).quad(gc.clone().addScaledVector(n3, 1.5 + gi * 0.4), xl, gwid, gy, gwid * GRAF.ratio, n3, uv[0], uv[1], uv[2], uv[3], null);
      }
    }
    // balcons filants (2e et 5e), garde-corps, corniche, toit en zinc
    [820, 1790].forEach(function (h) {
      stoneM.at(mid.x, mid.z).geo(box(len, 18, 60), basis, mid.x + n3.x * 30, GROUND + h - 9, mid.z + n3.z * 30);
      railM.at(mid.x, mid.z).quad(new THREE.Vector3(mid.x + n3.x * 58, 0, mid.z + n3.z * 58), xl, len, GROUND + h, 95, n3, 0, len / 300, 0, 1, null, true);
    });
    stoneM.at(mid.x, mid.z).geo(box(len, 55, 80), basis, mid.x + n3.x * 40, GROUND + 2080 + 27, mid.z + n3.z * 40);
    zincM.at(mid.x, mid.z).roof(mid, xl, len, GROUND + FH, n3);
    // trottoir + bordure
    var hw = KERB + (pi % 9) * 0.35;
    walkM.at(mid.x, mid.z).geo(box(len, hw + 10, WALK - 1), basis, mid.x + n3.x * (WALK / 2 + 0.5), GROUND + hw / 2 - 5, mid.z + n3.z * (WALK / 2 + 0.5), len / 400, WALK / 400);
    // la bordure dépasse de 3 unités du trottoir (aucune face confondue = pas de scintillement)
    kerbM.at(mid.x, mid.z).geo(box(len + 4, hw + 3, 26), basis, mid.x + n3.x * (WALK - 10), GROUND + (hw + 3) / 2 - 0.5, mid.z + n3.z * (WALK - 10));
  });

  // îlots des ronds-points : bordure, terre, colonne commémorative taguée
  var darkM = new Chunked();
  nodes.forEach(function (nd) {
    if (nd.type !== 'round') return;
    var cyl = new THREE.CylinderGeometry(780, 780, 18, 40), soil = new THREE.CylinderGeometry(750, 750, 24, 40);
    m4.identity();
    kerbM.at(nd.p.x, nd.p.y).geo(cyl, m4, nd.p.x, GROUND + 9, nd.p.y);
    darkM.at(nd.p.x, nd.p.y).geo(soil, m4, nd.p.x, GROUND + 12, nd.p.y);
    stoneM.at(nd.p.x, nd.p.y).geo(box(420, 80, 420), m4, nd.p.x, GROUND + 64, nd.p.y);
    stoneM.at(nd.p.x, nd.p.y).geo(box(320, 360, 320), m4, nd.p.x, GROUND + 284, nd.p.y);
    stoneM.at(nd.p.x, nd.p.y).geo(box(380, 40, 380), m4, nd.p.x, GROUND + 484, nd.p.y);
    stoneM.at(nd.p.x, nd.p.y).geo(new THREE.CylinderGeometry(55, 65, 1300, 20), m4, nd.p.x, GROUND + 1154, nd.p.y);
    stoneM.at(nd.p.x, nd.p.y).geo(box(180, 45, 180), m4, nd.p.x, GROUND + 1826, nd.p.y);
    darkM.at(nd.p.x, nd.p.y).geo(new THREE.ConeGeometry(50, 190, 10), m4, nd.p.x, GROUND + 1944, nd.p.y);
    darkM.at(nd.p.x, nd.p.y).geo(new THREE.SphereGeometry(40, 12, 8), m4, nd.p.x, GROUND + 2055, nd.p.y);
    // l'îlot est une zone interdite pour le mobilier
    for (var gx = -750; gx <= 750; gx += 250) for (var gz = -750; gz <= 750; gz += 250) if (gx * gx + gz * gz < 800 * 800) mark(nd.p.x + gx, nd.p.y + gz);
  });

  // sol pavé (un seul grand plan)
  var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  pieces.forEach(function (pc) { [pc.p0, pc.p1].forEach(function (p) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.y); maxZ = Math.max(maxZ, p.y); }); });
  var gw = maxX - minX + 4000, gd = maxZ - minZ + 4000;
  T.ground.map.repeat.set(gw / 820, gd / 820); T.ground.normal.repeat.copy(T.ground.map.repeat); T.ground.rough.repeat.copy(T.ground.map.repeat);
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), new THREE.MeshStandardMaterial({
    map: T.ground.map, normalMap: T.ground.normal, roughnessMap: T.ground.rough,
    roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.1, 1.1)
  }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((minX + maxX) / 2, GROUND, (minZ + maxZ) / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  var facadeMat = new THREE.MeshStandardMaterial({
    map: T.facade.map, normalMap: T.facade.normal, roughnessMap: T.facade.rough,
    roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.4, 1.4), vertexColors: true
  });
  var stoneMat = new THREE.MeshStandardMaterial({ color: '#bdbab2', roughness: 0.85 });
  var railMat = new THREE.MeshStandardMaterial({ map: T.rail, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.55 });
  var zincMat = new THREE.MeshStandardMaterial({ map: T.zinc, color: '#9aa0a3', roughness: 0.42, metalness: 0.65, side: THREE.DoubleSide });
  var walkMat = new THREE.MeshStandardMaterial({ map: T.walk.map, normalMap: T.walk.normal, roughnessMap: T.walk.rough, roughness: 1, metalness: 0 });
  var kerbMat = new THREE.MeshStandardMaterial({ color: '#a7a8a4', roughness: 0.7 });
  var darkMat = new THREE.MeshStandardMaterial({ color: '#2e2f2d', roughness: 0.8, metalness: 0.2 });
  addStatic(facM, facadeMat, false, true);
  addStatic(stoneM, stoneMat, true, true);
  addStatic(railM, railMat, true, false);
  addStatic(zincM, zincMat, false, false);
  addStatic(walkM, walkMat, false, true);
  addStatic(kerbM, kerbMat, false, true);
  addStatic(darkM, darkMat, true, true);
  addStatic(grafM, new THREE.MeshStandardMaterial({
    map: GRAF.tex, transparent: true, alphaTest: 0.04, depthWrite: false, roughness: 0.75, emissive: '#ffffff', emissiveMap: GRAF.tex, emissiveIntensity: 0.12,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }), false, true);
  // un maillage par matériau et par carré de 90 m de côté : ce qui est hors champ (ou hors de la zone d'ombre) n'est pas dessiné
  function addStatic(ch, mat, cast, receive) {
    Object.keys(ch.c).forEach(function (key) {
      var mg = ch.c[key];
      if (!mg.count()) return;
      var mesh = new THREE.Mesh(mg.build(), mat);
      mesh.castShadow = cast; mesh.receiveShadow = receive;
      scene.add(mesh);
    });
  }

  /* ---------- Réverbères et potelets (instancing), jamais sur un trajet ni devant une œuvre ---------- */
  var lampPos = [], bollPos = [];
  pieces.forEach(function (pc) {
    if (!pc.street) return;
    var len = pc.p0.distanceTo(pc.p1), t = pc.p1.clone().sub(pc.p0).normalize();
    var bollards = rnd() < 0.55;
    for (var d = 500 + rnd() * 800; d < len - 300; d += 2200 + rnd() * 600) {
      var x = pc.p0.x + t.x * d + pc.n.x * (WALK - 45), z = pc.p0.y + t.y * d + pc.n.y * (WALK - 45);
      if (isFree(x, z, 300)) lampPos.push([x, z]);
    }
    if (bollards) for (d = 300; d < len - 200; d += 380) {
      x = pc.p0.x + t.x * d + pc.n.x * (WALK - 22); z = pc.p0.y + t.y * d + pc.n.y * (WALK - 22);
      if (isFree(x, z, 260)) bollPos.push([x, z]);
    }
  });
  var ironMat = new THREE.MeshStandardMaterial({ color: '#26292a', roughness: 0.45, metalness: 0.5 });
  var glassMat = new THREE.MeshStandardMaterial({ color: '#3a3128', roughness: 0.15, emissive: '#ffb265', emissiveIntensity: 2.6 });
  var poleGeo = lathe([[66, 0], [66, 90], [50, 130], [40, 320], [26, 360], [19, 1100], [15, 1520], [26, 1545], [12, 1565], [0, 1566]], 14);
  var lanternGeo = new THREE.CylinderGeometry(72, 40, 190, 6, 1); lanternGeo.translate(0, 1660, 0);
  var capGeo = new THREE.ConeGeometry(88, 95, 6, 1); capGeo.translate(0, 1802, 0);
  var bollardGeo = lathe([[26, 0], [26, 30], [20, 50], [20, 280], [28, 296], [28, 314], [17, 334], [6, 345], [0, 346]], 10);
  // échelle réelle : réverbère de ~7 m, potelet de ~1,15 m
  [poleGeo, lanternGeo, capGeo].forEach(function (g) { g.scale(0.38, 0.38, 0.38); });
  bollardGeo.scale(0.36, 0.33, 0.36);
  var walkY = GROUND + KERB;
  instancedAt(poleGeo, ironMat, lampPos, walkY, true);
  instancedAt(capGeo, ironMat, lampPos, walkY, true);
  instancedAt(lanternGeo, glassMat, lampPos, walkY, false);
  instancedAt(bollardGeo, ironMat, bollPos, walkY, true);

  /* ======================================================================
   * 5. Après la manifestation : mobilier renversé, pneus brûlés, barrières, tracts…
   * ==================================================================== */
  var P = makeProps(THREE, T, GROUND);
  var lists = {}; Object.keys(P).forEach(function (k) { lists[k] = []; });
  function put(kind, x, z, yaw, opts) {
    opts = opts || {};
    lists[kind].push({ x: x, y: opts.y || 0, z: z, yaw: yaw, rx: opts.rx || 0, rz: opts.rz || 0, s: opts.s || 1, c: opts.c });
  }
  function streetPoint(s, d, l) { var v = leftOf(s.u); return [s.a.x + s.u.x * d + v.x * l, s.a.y + s.u.y * d + v.y * l]; }
  var cars = 0;
  streets.forEach(function (s) {
    var span = s.to - s.from;
    var count = Math.round(span / 450 * Q.props);
    for (var j = 0; j < count; j++) {
      var d = s.from + 250 + rnd() * (span - 500);
      // plutôt le long des trottoirs (la caméra roule au milieu), parfois au milieu de la chaussée
      var lim = s.hw - WALK - 90, l = (rnd() < 0.75 ? lim - rnd() * 500 : rnd() * lim) * (rnd() < 0.5 ? -1 : 1);
      var pt = streetPoint(s, d, l);
      var roll = rnd(), yawS = Math.atan2(-s.u.x, -s.u.y);
      if (roll < 0.06 && cars < 5 && isFree(pt[0], pt[1], 700)) {             // voiture incendiée, le long du trottoir
        var side = rnd() < 0.5 ? -1 : 1; pt = streetPoint(s, d, side * (s.hw - WALK - 140));
        if (isFree(pt[0], pt[1], 520)) { put('car', pt[0], pt[1], yawS + (rnd() - 0.5) * 0.3); put('soot', pt[0], pt[1], rnd() * 6, { s: 900 }); cars++; }
      } else if (roll < 0.30) {                                                 // poubelles renversées + sacs éventrés
        var nb = 1 + Math.floor(rnd() * 3);
        for (var b = 0; b < nb; b++) {
          var px = pt[0] + (rnd() - 0.5) * 260, pz = pt[1] + (rnd() - 0.5) * 260;
          if (!isFree(px, pz, 260)) continue;
          var fallen = rnd() < 0.75;
          put('bin', px, pz, rnd() * 6.28, fallen ? { rx: -Math.PI / 2, y: 47 } : { y: 65 });
          for (var g = 0; g < 2 + rnd() * 3; g++) put('bag', px + (rnd() - 0.5) * 220, pz + (rnd() - 0.5) * 220, rnd() * 6, { s: 0.7 + rnd() * 0.6, y: 18 });
        }
      } else if (roll < 0.50) {                                                 // pile de pneus brûlés, suie, fumée
        if (!isFree(pt[0], pt[1], 320)) continue;
        var h = 2 + Math.floor(rnd() * 5);
        for (var t = 0; t < h; t++) put('tire', pt[0] + (rnd() - 0.5) * 16, pt[1] + (rnd() - 0.5) * 16, rnd() * 6, { y: 11 + t * 21, rx: (rnd() - 0.5) * 0.15 });
        for (t = 0; t < 2; t++) put('tire', pt[0] + (rnd() - 0.5) * 300, pt[1] + (rnd() - 0.5) * 300, rnd() * 6, { y: 11, rx: (rnd() - 0.5) * 0.2 });
        put('soot', pt[0], pt[1], rnd() * 6, { s: 380 + rnd() * 320 });
      } else if (roll < 0.70) {                                                 // barrières de police (Vauban), certaines couchées
        var by = yawS + (rnd() - 0.5) * 1.2, nbb = 2 + Math.floor(rnd() * 3);
        for (b = 0; b < nbb; b++) {
          var bx = pt[0] + Math.cos(by) * b * 282, bz = pt[1] - Math.sin(by) * b * 282;
          if (!isFree(bx, bz, 314)) continue;
          var down = rnd() < 0.4;
          put('barrier', bx, bz, by + (rnd() - 0.5) * 0.4, down ? { rx: -Math.PI / 2, y: 5 } : { y: 1.4 });
        }
      } else if (roll < 0.82) {                                                 // palettes de barricade, en partie calcinées
        if (!isFree(pt[0], pt[1], 340)) continue;
        var py = rnd() * 6, stack = 1 + Math.floor(rnd() * 4);
        for (b = 0; b < stack; b++) {                                         // pile : chaque palette repose sur la précédente
          put('pallet', pt[0] + (rnd() - 0.5) * 12, pt[1] + (rnd() - 0.5) * 12, py + (rnd() - 0.5) * 0.25, { y: 9.3 + b * 14.6, c: 0.45 + rnd() * 0.5 });
        }
        for (b = 0; b < rnd() * 3; b++) {                                     // palettes éparpillées, à plat ou sur la tranche
          var ox2 = pt[0] + (rnd() - 0.5) * 320, oz2 = pt[1] + (rnd() - 0.5) * 320;
          if (!isFree(ox2, oz2, 190)) continue;
          if (rnd() < 0.5) put('pallet', ox2, oz2, rnd() * 6, { y: 9.3, c: 0.4 + rnd() * 0.5 });
          else put('pallet', ox2, oz2, rnd() * 6, { rx: -Math.PI / 2, y: 53.2, c: 0.4 + rnd() * 0.5 });
        }
        put('soot', pt[0], pt[1], rnd() * 6, { s: 300 + rnd() * 200 });
      } else {                                                                  // pavés arrachés
        for (b = 0; b < 10 + rnd() * 16; b++) {
          var sx = pt[0] + (rnd() - 0.5) * 420, sz = pt[1] + (rnd() - 0.5) * 420;
          if (isFree(sx, sz, 120)) put('cobble', sx, sz, rnd() * 6, { y: 5, rx: (rnd() - 0.5) * 1.2, rz: (rnd() - 0.5) * 1.2 });
        }
      }
    }
    // tracts et papiers éparpillés (à plat : la caméra passe au-dessus)
    for (j = 0; j < span / 120 * Q.props; j++) {
      var onWalk = rnd() < 0.2, fl = onWalk ? s.hw - 40 - rnd() * (WALK - 70) : rnd() * (s.hw - WALK - 20);
      var fp = streetPoint(s, s.from + rnd() * span, (rnd() < 0.5 ? -1 : 1) * fl);
      put('flyer', fp[0], fp[1], rnd() * 6.28, { y: onWalk ? KERB + 3.5 : 0.6, c: 0.75 + rnd() * 0.25 });
    }
  });
  Object.keys(P).forEach(function (kind) {
    var def = P[kind], groups = {}, e3 = new THREE.Euler(0, 0, 0, 'YXZ'), col = new THREE.Color();
    lists[kind].forEach(function (o) { var k = chunkKey(o.x, o.z); (groups[k] = groups[k] || []).push(o); });
    Object.keys(groups).forEach(function (key) {
      var L = groups[key], im = new THREE.InstancedMesh(def.geo, def.mat, L.length);
      L.forEach(function (o, idx) {
        e3.set(o.rx, o.yaw, o.rz);
        q4.setFromEuler(e3);
        m4.compose(new THREE.Vector3(o.x, GROUND + o.y, o.z), q4, def.flat ? new THREE.Vector3(o.s, 1, o.s) : new THREE.Vector3(o.s, o.s, o.s));
        im.setMatrixAt(idx, m4);
        if (def.tint) { var c = o.c != null ? o.c : 0.75 + rnd() * 0.35; im.setColorAt(idx, col.setRGB(c, c, c)); }
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = !!def.cast; im.receiveShadow = true;
      scene.add(im);
    });
  });

  /* ======================================================================
   * 6. Les œuvres collées
   * ==================================================================== */
  var LAMP_I = 1.4e6;
  var loader = new THREE.TextureLoader();
  // texture d'attente (papier) : le matériau a dès le départ la même forme qu'une fois l'œuvre chargée,
  // donc pas de recompilation de shader au moment où l'image arrive (source des saccades)
  var blankC = document.createElement('canvas'); blankC.width = blankC.height = 4;
  var blankX = blankC.getContext('2d'); blankX.fillStyle = '#d8d4ca'; blankX.fillRect(0, 0, 4, 4);
  var blank = new THREE.CanvasTexture(blankC); blank.colorSpace = THREE.SRGBColorSpace;
  var premiere = false, lieuGroups = [], reduitAnim = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  posters.forEach(function (P2) {
    if (P2.lieu) {
      var grp = makeLieu(THREE, works[P2.k].id, { aniso: maxAniso, lampI: LAMP_I, onUpdate: function () { uploadLieux(); invalidate(true); } });
      lieuGroups.push(grp);
      var nL = new THREE.Vector3(P2.n.x, 0, P2.n.y), xL = new THREE.Vector3().crossVectors(UP, nL);
      basis.makeBasis(xL, UP, nL);
      grp.quaternion.setFromRotationMatrix(basis);
      grp.position.set(P2.p.x, GROUND, P2.p.y);
      scene.add(grp);
      // lumière devant le lieu (couleur de son enseigne) : éclaire le trottoir et la façade
      var lampL = new THREE.PointLight(P2.lieu.lamp, LAMP_I * P2.lieu.li, 0, 2);
      lampL.position.set(P2.p.x + nL.x * (P2.lieu.out ? 0 : 330), GROUND + (P2.lieu.out ? 240 : 430), P2.p.y + nL.z * (P2.lieu.out ? 0 : 330));
      scene.add(lampL);
      return;
    }
    var maps = pasteMaps(P2.size, 40, maxAniso, P2.tilt);
    var mat = new THREE.MeshStandardMaterial({
      color: '#f2f0ea', alphaTest: 0.5, roughness: 0.88, metalness: 0,
      normalMap: maps.normal, aoMap: maps.ao, aoMapIntensity: 1,
      map: blank, emissiveMap: blank, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.16
    });
    var mesh = new THREE.Mesh(paperGeometry(P2.size, P2.size, P2.k + 1), mat);
    var n3 = new THREE.Vector3(P2.n.x, 0, P2.n.y), xl = new THREE.Vector3().crossVectors(UP, n3);
    basis.makeBasis(xl, UP, n3);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.rotateZ(P2.tilt);
    mesh.position.set(P2.p.x + n3.x * 1.2, P2.y, P2.p.y + n3.z * 1.2);
    mesh.receiveShadow = true;
    mesh.userData = { src: works[P2.k].src, loading: false };
    // réverbère au sodium au-dessus de l'affiche : elle reste lisible dans la nuit
    var lamp = new THREE.PointLight('#ffad62', LAMP_I, 0, 2);
    lamp.position.set(P2.p.x + n3.x * 420, P2.y + P2.size * 0.5 + 260, P2.p.y + n3.z * 420);
    scene.add(lamp);
    scene.add(mesh);
    P2.mesh = mesh;
  });
  function loadOne(mesh, done) {
    if (!mesh) { if (done) done(); return; }
    var u = mesh.userData;
    if (u.loading) { if (done) done(); return; }
    u.loading = true;
    loader.load(u.src, function (tx) {
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = maxAniso;
      renderer.initTexture(tx);                 // envoi au GPU tout de suite, pas pendant une image de trajet
      mesh.material.map = tx;
      mesh.material.emissiveMap = tx;           // l'œuvre reste lisible dans la brume
      invalidate(true);
      if (done) done();
    }, undefined, function () { if (done) done(); });
  }
  function loadNear(k) {
    for (var j = Math.max(0, k - 3); j <= Math.min(N - 1, k + 3); j++) loadOne(posters[j].mesh);
  }
  // les autres œuvres se chargent une à une quand la caméra est à l'arrêt
  var idleQ = posters.map(function (P3) { return P3.mesh; }).filter(Boolean);
  // textures des lieux (canvas) envoyées à la carte graphique pendant les temps morts, pas au moment où un lieu
  // entre dans le champ (sinon saccade pendant le trajet) ; refait quand les polices ou les images arrivent
  var lieuTex = [], texTimer = 0;
  lieuGroups.forEach(function (gr) { gr.traverse(function (o) {
    var ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    ms.forEach(function (m) { ['map', 'emissiveMap'].forEach(function (k) { if (m[k] && lieuTex.indexOf(m[k]) < 0) lieuTex.push(m[k]); }); });
  }); });
  // rien de lourd tant que le zoom d'arrivée n'est pas fini (2,6 s après la classe « pret »)
  var zoomFin = 0;
  function zoomEnCours() {
    var h = document.documentElement.classList;
    if (h.contains('retour')) return false;
    if (!h.contains('pret')) return true;
    if (!zoomFin) zoomFin = performance.now() + 3000;   // fin de la séquence d'allumage (logo compris)
    return performance.now() < zoomFin;
  }
  function uploadLieux() {
    clearTimeout(texTimer);
    texTimer = setTimeout(function step() {
      if (to || entering || zoomEnCours()) { texTimer = setTimeout(step, 300); return; }
      lieuTex.forEach(function (t) { renderer.initTexture(t); });
    }, 200);
  }
  function idleLoad() {
    uploadLieux();
    if (!idleQ.length) return;
    if (to || zoomEnCours()) { setTimeout(idleLoad, 400); return; }
    var go = function () { loadOne(idleQ.shift(), function () { setTimeout(idleLoad, 120); }); };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1500 }); else go();
  }

  /* ======================================================================
   * 7. Caméra, rendu à la demande, qualité adaptative
   * ==================================================================== */
  var cur = camAt(views[A.current()], views[A.current()], 0), from = null, to = null, t0 = 0, dur = 1800;
  var SZ = SUN_OFFSET.clone().normalize(), SX = new THREE.Vector3().crossVectors(UP, SZ).normalize(), SY = new THREE.Vector3().crossVectors(SZ, SX);
  var TEXEL = 5200 / 1024;
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function applyCam(c) {
    camera.position.set(c.x, c.y || CAM_Y, c.z);
    sky.position.set(c.x, CAM_Y, c.z);
    camera.rotation.set(c.pitch, c.yaw, 0);
    // ombres : la zone calculée suit le regard
    // la carte d'ombre avance par pas entiers de texel : sinon le bord des ombres « grésille » en mouvement
    v3.set(c.x - Math.sin(c.yaw) * 1300, GROUND, c.z - Math.cos(c.yaw) * 1300);
    var a = v3.dot(SX), b = v3.dot(SY);
    v3.addScaledVector(SX, Math.round(a / TEXEL) * TEXEL - a).addScaledVector(SY, Math.round(b / TEXEL) * TEXEL - b);
    sun.target.position.copy(v3);
    sun.position.copy(sun.target.position).add(SUN_OFFSET);
    renderer.shadowMap.needsUpdate = true;
  }

  var W = 0, H = 0;
  function resize() {
    // taille de mise en page (sans le zoom d'arrivée, qui ne doit pas réduire la définition)
    W = Math.max(1, street.clientWidth); H = Math.max(1, street.clientHeight);
    renderer.setSize(W, H, false);
    crt.resize(W * OUT, H * OUT, pr / Q.prMax);
    camera.aspect = W / H;
    // même perspective que la version CSS, mais au moins 44° de champ horizontal (téléphones en portrait)
    // en dessous de 760 px de haut, on garde le cadrage de 760 px (l'œuvre rétrécit au lieu d'être coupée)
    var fovV = 2 * Math.atan(Math.max(H, 760) / 2 / 1000), minH = rad(44);
    fovV = Math.max(fovV, 2 * Math.atan(Math.tan(minH / 2) / camera.aspect));
    camera.fov = THREE.MathUtils.radToDeg(Math.min(fovV, rad(70)));
    camera.setViewOffset(W, H, 0, H * 0.04, W, H); // œuvre un peu au-dessus du centre (cartel en bas)
    camera.updateProjectionMatrix();
    invalidate(true);
  }

  var visible = true, raf = 0, dirty = true, last = 0, samples = [], target = 0;
  var crt = makeCRT(renderer, invalidate);
  function invalidate(force) { if (force) dirty = true; if (!raf && visible) raf = requestAnimationFrame(frame); }
  // entrer dans un lieu : la caméra quitte son point de vue, se place face à la porte et la franchit
  // (courbe de Bézier : caméra → devant la porte → dans la salle ; le regard suit la courbe)
  var entering = null;
  function enterCam(t) {
    var E = entering, u = 1 - t, e = easeInOut(t);
    var x = u * u * E.a.x + 2 * u * t * E.b.x + t * t * E.c.x, z = u * u * E.a.z + 2 * u * t * E.b.z + t * t * E.c.z;
    var dx = 2 * u * (E.b.x - E.a.x) + 2 * t * (E.c.x - E.b.x), dz = 2 * u * (E.b.z - E.a.z) + 2 * t * (E.c.z - E.b.z);
    var look = Math.atan2(-dx, -dz), w = Math.min(1, t / 0.45);
    return { x: x, z: z, y: CAM_Y + (E.y - CAM_Y) * e, yaw: lerpAngle(E.yaw, look, w * w * (3 - 2 * w)), pitch: E.pitch * (1 - e) };
  }
  function frame(now) {
    raf = 0;
    if (entering) {
      var te = Math.max(0, Math.min(1, (now - entering.t0) / entering.dur));
      var ce = enterCam(easeInOut(entering.sortie ? 1 - te : te));
      applyCam(ce);
      if (!entering.sortie && te > 0.82 && !entering.zapped) { entering.zapped = true; crt.zap(); }
      if (entering.sortie && te >= 1) { var fin = entering.done; entering = null; applyCam(cur); dirty = true; if (fin) fin(); raf = requestAnimationFrame(frame); return; }
      renderer.setRenderTarget(crt.rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
      crt.draw(now);
      if (!premiere) { premiere = true; if (A.ready) A.ready(); }
      if (entering.last) track(now - entering.last); entering.last = now;
      if (te >= 1) { var done = entering.done; entering.finished = true; if (done) done(); return; }
      raf = requestAnimationFrame(frame); return;
    }
    var moving = !!to;
    if (moving && last) track(now - last);                                   // qualité adaptative : mesurée pendant les déplacements
    if (moving) {
      var t = Math.min(1, (now - t0) / dur);
      cur = camAt(from, to, easeInOut(t));
      if (t >= 1) { to = null; if (A.arrived) A.arrived(target); }
      applyCam(cur);
      last = now;
    } else { last = 0; }
    // éléments animés des lieux (néon de la cabine) : on ne redessine la scène que quand leur état change
    if (!reduitAnim) for (var li = 0; li < lieuGroups.length; li++) { var tk = lieuGroups[li].userData.tick; if (tk && tk(now)) dirty = true; }
    if (moving || dirty) { renderer.setRenderTarget(crt.rt); renderer.render(scene, camera); renderer.setRenderTarget(null); dirty = false; }
    if (!premiere) { premiere = true; if (A.ready) A.ready(); }
    crt.draw(now);
    if (visible && (to || crt.live())) raf = requestAnimationFrame(frame);
  }
  function track(dt) {
    samples.push(dt);
    if (samples.length < 20) return;
    var avg = samples.reduce(function (a, b) { return a + b; }, 0) / samples.length;
    samples.length = 0;
    if (avg > 21 && pr > Q.prMin + 0.01) setPR(pr - 0.25);                     // < ~48 IPS : on baisse
    else if (avg > 21 && renderer.shadowMap.enabled) toggleShadows(false);      // puis on coupe les ombres
    else if (avg < 11.5 && pr < Q.prMax - 0.01) setPR(pr + 0.25);              // marge confortable : on remonte
  }
  function setPR(v) {
    pr = Math.max(Q.prMin, Math.min(Q.prMax, v));
    crt.resize(W * OUT, H * OUT, pr / Q.prMax); dirty = true;
    try { sessionStorage.setItem('rue3d-pr', pr); } catch (e) {}
  }
  function toggleShadows(on) {
    renderer.shadowMap.enabled = on;
    scene.traverse(function (o) { if (o.material) o.material.needsUpdate = true; });
  }

  /* ---------- Branchement sur la page ---------- */
  street.insertBefore(canvas, street.firstChild);
  resize();
  applyCam(cur);
  loadNear(A.current());
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(street);
  else window.addEventListener('resize', resize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) {
      visible = e[0].isIntersecting;
      if (visible) invalidate(true);         // toujours redessiner en revenant à l'écran (canvas jamais vide)
    }).observe(street);
  }
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); canvas.remove(); A.detach(); });

  A.attach({
    zap: function () { crt.zap(); invalidate(); },
    info: function () { return 'WebGL · définition ×' + pr.toFixed(2) + (renderer.shadowMap.enabled ? ' · ombres' : ' · sans ombres'); },
    // entrer dans le lieu k (galerie, arcade…) puis appeler done (qui ouvre la page)
    // opt.sortie : le trajet inverse (on ressort du lieu vers la rue), après opt.delai ms passés à l'intérieur
    enter: function (k, done, opt) {
      opt = opt || {};
      var P = posters[k], L = P.lieu || {}, dr = L.door || [0, 250];
      var xl = { x: P.n.y, z: -P.n.x }, n = { x: P.n.x, z: P.n.y };
      var px = P.p.x + xl.x * dr[0], pz = P.p.y + xl.z * dr[0];
      if (opt.sortie) { to = null; cur = camAt(views[k], views[k], 0); }
      var start = to ? camAt(from, to, 1) : cur;
      to = null;
      entering = {
        a: { x: start.x, z: start.z }, b: { x: px + n.x * 420, z: pz + n.z * 420 }, c: { x: px - n.x * dr[1], z: pz - n.z * dr[1] },
        yaw: start.yaw, pitch: start.pitch, y: P.lieu && P.lieu.out ? GROUND + 160 : CAM_Y,
        t0: performance.now() + (opt.delai || 0), dur: opt.sortie ? 1500 : 1700, done: done, sortie: !!opt.sortie
      };
      invalidate(true);
    },
    goTo: function (k, instant) {
      entering = null;
      loadNear(k);
      if (instant) { to = null; cur = camAt(views[k], views[k], 0); applyCam(cur); invalidate(true); return; }
      from = cur; to = views[k]; target = k; crt.zap();
      dur = Math.max(1700, Math.min(4200, 1100 + Math.abs(to.s - from.s) * 0.22));
      t0 = performance.now(); last = 0;
      invalidate(true);
    }
  });
  // shaders compilés en parallèle par le pilote quand c'est possible (le fil principal ne reste pas bloqué)
  // puis textures envoyées à la carte graphique, avant la première image
  var warm = function () {
    scene.traverse(function (o) {
      var ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach(function (m) { ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'alphaMap'].forEach(function (k) { if (m[k] && m[k].image) renderer.initTexture(m[k]); }); });
    });
    // une image de toute la rue, sans élagage, dans une cible minuscule : toutes les géométries partent sur la carte
    // graphique maintenant, et pas au moment où un lieu entre dans le champ (sinon à-coup en arrivant devant)
    var culled = [];
    scene.traverse(function (o) { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    var tiny = new THREE.WebGLRenderTarget(8, 8);
    renderer.setRenderTarget(tiny); renderer.render(scene, camera); renderer.setRenderTarget(null);
    culled.forEach(function (o) { o.frustumCulled = true; });
    tiny.dispose();
    invalidate(true);
  };
  if (renderer.compileAsync) renderer.compileAsync(scene, camera).then(warm, warm); else { renderer.compile(scene, camera); warm(); }
  setTimeout(idleLoad, 3200);                // après le zoom d'arrivée : rien de lourd pendant l'animation
  if (/[?&]debug\b/.test(location.search)) window.__rue3d = { camAt: camAt, views: views, ease: easeInOut, lists: Object.keys(lists).map(function (k) { return k + ':' + lists[k].length; }).join(' '), THREE: THREE, scene: scene, camera: camera, renderer: renderer, nodes: nodes, path: path };

  /* ---------- Utilitaires ---------- */
  function lathe(pts, seg) { return new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), seg); }
  function instancedAt(geo, mat, list, y, shadow) {
    var groups = {};
    list.forEach(function (p) { var k = chunkKey(p[0], p[1]); (groups[k] = groups[k] || []).push(p); });
    Object.keys(groups).forEach(function (k) {
      var L = groups[k], im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach(function (p, i) { m4.makeTranslation(p[0], y, p[1]); im.setMatrixAt(i, m4); });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = shadow; im.receiveShadow = true;
      scene.add(im);
    });
  }
  // Papier collé : léger gondolement + un coin qui se décolle
  function paperGeometry(w, h, seed) {
    var g = new THREE.PlaneGeometry(w, h, 12, 12), pos = g.attributes.position, r = rng(seed * 97);
    var a1 = r() * 6, a2 = r() * 6, corner = Math.floor(r() * 4);
    var cx = corner % 2 ? 1 : -1, cy = corner < 2 ? 1 : -1;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i) / w * 2, y = pos.getY(i) / h * 2;
      var z = (Math.sin(x * 3.1 + a1) * Math.sin(y * 2.3 + a2) + 1) * 0.5 + r() * 0.3;
      var dc = Math.max(0, 1 - Math.hypot(x - cx, y - cy) / 0.55);
      z += dc * dc * 6;
      pos.setZ(i, z);
    }
    g.computeVertexNormals();
    return g;
  }
}

/* ======================================================================== */
/* Ciel : dôme en dégradé, raccordé à la couleur de la brume sous l'horizon */
function makeSkyDome(fog) {
  var g = new THREE.SphereGeometry(7000, 32, 16), pos = g.attributes.position, col = [], c = new THREE.Color();
  var top = new THREE.Color('#06070a'), hor = fog.clone();
  for (var i = 0; i < pos.count; i++) {
    var y = pos.getY(i) / 7000;
    if (y > 0) c.copy(hor).lerp(top, Math.min(1, Math.pow(y * 1.6, 0.8))); else c.copy(hor);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

/* Graffitis, d'après des murs parisiens : lettres tracées à main levée (squelettes de lettres déformés,
   adoucis, penchés), au marqueur ou à la bombe, flops en lettres bulles, murs saturés de tags superposés.
   Aucune ombre portée : seulement le trait, un léger halo de bombe et quelques coulures. Couleurs passées. */
var GLYPHS = {
  A: [[[0, 12], [4, 0], [8, 12]], [[1.5, 7], [6.5, 7]]],
  B: [[[0, 12], [0, 0], [5, 0], [7, 1.5], [7, 4.5], [5, 6], [0, 6]], [[5, 6], [7.5, 7.5], [7.5, 10.5], [5, 12], [0, 12]]],
  C: [[[8, 2], [6, 0], [2, 0], [0, 3], [0, 9], [2, 12], [6, 12], [8, 10]]],
  D: [[[0, 0], [0, 12], [4, 12], [7, 9], [7, 3], [4, 0], [0, 0]]],
  E: [[[8, 0], [0, 0], [0, 12], [8, 12]], [[0, 6], [6, 6]]],
  F: [[[8, 0], [0, 0], [0, 12]], [[0, 6], [6, 6]]],
  G: [[[8, 2], [6, 0], [2, 0], [0, 3], [0, 9], [2, 12], [6, 12], [8, 10], [8, 7], [5, 7]]],
  H: [[[0, 0], [0, 12]], [[8, 0], [8, 12]], [[0, 6], [8, 6]]],
  I: [[[4, 0], [4, 12]]],
  J: [[[7, 0], [7, 9], [5, 12], [2, 12], [0, 10]]],
  K: [[[0, 0], [0, 12]], [[8, 0], [0, 7]], [[2.5, 5.5], [8, 12]]],
  L: [[[0, 0], [0, 12], [7, 12]]],
  M: [[[0, 12], [0, 0], [4, 7], [8, 0], [8, 12]]],
  N: [[[0, 12], [0, 0], [8, 12], [8, 0]]],
  O: [[[4, 0], [1, 1], [0, 6], [1, 11], [4, 12], [7, 11], [8, 6], [7, 1], [4, 0]]],
  P: [[[0, 12], [0, 0], [5, 0], [7.5, 1.5], [7.5, 4.5], [5, 6], [0, 6]]],
  Q: [[[4, 0], [1, 1], [0, 6], [1, 11], [4, 12], [7, 11], [8, 6], [7, 1], [4, 0]], [[5, 9], [8.5, 13]]],
  R: [[[0, 12], [0, 0], [5, 0], [7.5, 1.5], [7.5, 4.5], [5, 6], [0, 6]], [[4, 6], [8, 12]]],
  S: [[[8, 1.5], [6, 0], [2, 0], [0, 2], [0, 4], [2, 6], [6, 6], [8, 8], [8, 10], [6, 12], [2, 12], [0, 10.5]]],
  T: [[[0, 0], [8, 0]], [[4, 0], [4, 12]]],
  U: [[[0, 0], [0, 9], [2, 12], [6, 12], [8, 9], [8, 0]]],
  V: [[[0, 0], [4, 12], [8, 0]]],
  W: [[[0, 0], [2, 12], [4, 5], [6, 12], [8, 0]]],
  X: [[[0, 0], [8, 12]], [[8, 0], [0, 12]]],
  Y: [[[0, 0], [4, 6], [8, 0]], [[4, 6], [4, 12]]],
  Z: [[[0, 0], [8, 0], [0, 12], [8, 12]]]
};

function makeGraffitiAtlas() {
  var CW = 512, CH = 256, COLS = 4, ROWS = 4, c = cnv(CW * COLS, CH * ROWS), x = c.getContext('2d'), r = rng(75011);
  // couleurs relevées sur les exemples (noir, rouge, bleu, rose, cyan, argent…), passées pour l'atmosphère
  var DARK = ['#1b1b1c', '#232325', '#2a2a2e'];
  var COL = ['#9e463e', '#3f6790', '#a65a78', '#4d8b93', '#5c7c58', '#ad7444', '#6a5281', '#b39a52'];
  var FILL = ['#bdbdb7', '#cbc8be', '#b0ab9e', '#a4adae', '#b8a9a6', '#b9b096'];
  // les lettres les plus épaisses (flops, gros tags à la bombe) : couleurs encore plus éteintes
  function mute(hex, f) {
    var n = parseInt(hex.slice(1), 16), g = [110, 110, 107];
    var rgb = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v, i) { return Math.round(v + (g[i] - v) * f); });
    return '#' + rgb.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  var SOFT = COL.map(function (h) { return mute(h, 0.45); });
  var WORDS = ['KEZO', 'VERS', 'NEKO', 'DAZE', 'ROSK', 'TEKS', 'ZOKA', 'MAKR', 'SIRK', 'JONE', 'OKER', 'AZOR', 'BREK', 'LUTZ', 'KORA', 'SNOR', 'DUKE', 'VEX', 'MOSK', 'ZEDH', 'CREW', 'NOWA', 'PUKE', 'GRIM'];
  function pick(a) { return a[Math.floor(r() * a.length)]; }
  function smooth(pts, n) {
    for (var k = 0; k < n; k++) {
      var out = [pts[0]];
      for (var i = 0; i < pts.length - 1; i++) {
        var p = pts[i], q = pts[i + 1];
        out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
      }
      out.push(pts[pts.length - 1]); pts = out;
    }
    return pts;
  }
  // mot -> traits (coordonnées locales), avec la « main » du graffeur : pente, largeur, sauts, boucles, rallonges
  function strokes(word, o) {
    var out = [], cx = 0;
    for (var li = 0; li < word.length; li++) {
      var g = GLYPHS[word[li]] || GLYPHS.O, hs = 1 + (r() - 0.5) * o.bounce, dy = (r() - 0.5) * o.bounce * 6;
      g.forEach(function (st, si) {
        var pts = st.map(function (p) {
          var px = p[0] * o.wide + (r() - 0.5) * o.jit, py = p[1] * hs + dy + (r() - 0.5) * o.jit;
          return [cx + px - py * o.slant, py];
        });
        // rallonge typique : premier trait qui part loin, dernier qui finit en virgule
        if (o.flair && li === 0 && si === 0) { var f = pts[0]; pts.unshift([f[0] - 6 - r() * 6, f[1] + 3 + r() * 3]); }
        if (o.flair && li === word.length - 1 && si === g.length - 1) { var l = pts[pts.length - 1]; pts.push([l[0] + 5 + r() * 8, l[1] - 4 - r() * 6]); }
        out.push(smooth(pts, o.round));
      });
      cx += 8 * o.wide + o.gap;
    }
    return { s: out, w: cx - o.gap, h: 12 };
  }
  function drawWord(word, ox, oy, scale, o, color, lw, halo) {
    var W = strokes(word, o);
    x.save(); x.translate(ox - W.w * scale / 2, oy - W.h * scale / 2); x.scale(scale, scale);
    x.lineCap = x.lineJoin = 'round';
    W.s.forEach(function (pts) {
      x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
      if (halo) { x.strokeStyle = color; x.globalAlpha = 0.07; x.lineWidth = lw * 2 / scale; x.stroke(); }
      x.strokeStyle = color; x.globalAlpha = o.alpha || 0.9; x.lineWidth = lw / scale; x.stroke();
    });
    x.restore();
    return W;
  }
  function drips(cx, cy, w, color, n, lw) {
    x.save(); x.strokeStyle = color; x.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var dx = cx + (r() - 0.5) * w, len = 8 + r() * 45;
      x.lineWidth = lw * (0.4 + r() * 0.4); x.globalAlpha = 0.75;
      x.beginPath(); x.moveTo(dx, cy); x.lineTo(dx + (r() - 0.5) * 1.5, cy + len); x.stroke();
      x.beginPath(); x.arc(dx, cy + len, x.lineWidth * 0.7, 0, 7); x.fillStyle = color; x.fill();
    }
    x.restore();
  }
  function tagStyle(kind) {
    if (kind === 'marker') return { wide: 0.55 + r() * 0.3, slant: 0.2 + r() * 0.35, jit: 0.9, bounce: 0.5, gap: 1 + r(), round: 2, flair: r() < 0.7 };
    if (kind === 'spray') return { wide: 0.75 + r() * 0.35, slant: 0.05 + r() * 0.3, jit: 0.7, bounce: 0.35, gap: 1.5, round: 2, flair: r() < 0.5 };
    return { wide: 1.05 + r() * 0.2, slant: (r() - 0.5) * 0.2, jit: 0.5, bounce: 0.3, gap: -1.5, round: 3, flair: false };
  }
  var widths = [];
  for (var k = 0; k < COLS * ROWS; k++) {
    var ox = (k % COLS) * CW, oy = Math.floor(k / COLS) * CH;
    x.save(); x.beginPath(); x.rect(ox, oy, CW, CH); x.clip(); x.translate(ox, oy);
    var kind = k < 4 ? 'wall' : (k < 8 ? 'flop' : (k % 2 ? 'spray' : 'marker'));
    if (kind === 'wall') {
      // mur saturé : une trentaine de tags superposés, toutes tailles et couleurs
      for (var t = 0; t < 24; t++) {
        var sub = r() < 0.6 ? 'marker' : 'spray', o = tagStyle(sub), col = r() < 0.5 ? pick(DARK) : pick(sub === 'spray' ? SOFT : COL);
        var sc = sub === 'marker' ? 2.2 + r() * 2 : 3 + r() * 2.5;
        var wd = drawWord(pick(WORDS).slice(0, 3 + Math.floor(r() * 2)), 30 + r() * (CW - 60), 20 + r() * (CH - 40), sc, o, col, sub === 'marker' ? 1.6 + r() * 1.6 : 3.5 + r() * 3, sub === 'spray');
        if (sub === 'spray' && r() < 0.4) drips(30 + r() * (CW - 60), 30 + r() * (CH - 40), 30, col, 2, 3);
      }
      widths.push(380);
    } else if (kind === 'flop') {
      // flop : lettres bulles, contour d'une couleur, remplissage d'une autre (pas d'ombre)
      var fo = tagStyle('flop'), word = pick(WORDS).slice(0, 3 + Math.floor(r() * 2)), sc2 = 9.5 + r() * 1.5;
      var line = r() < 0.8 ? pick(DARK) : pick(SOFT), fill = pick(FILL);
      var seedState = r; var saved = rng(k * 131 + 7); r = saved;            // même tracé pour contour et remplissage
      drawWord(word, CW / 2, CH / 2 + 6, sc2, fo, line, 34, false);
      r = rng(k * 131 + 7);
      drawWord(word, CW / 2, CH / 2 + 6, sc2, fo, fill, 23, false);
      r = rng(k * 131 + 7);
      fo.alpha = 0.45; drawWord(word, CW / 2 - 3, CH / 2 + 3, sc2, fo, '#efece3', 3, false);   // reflet intérieur
      r = seedState;
      x.globalAlpha = 0.9; x.font = 'bold 22px sans-serif'; x.fillStyle = line; x.textAlign = 'right';
      x.fillText(pick(WORDS).toLowerCase(), CW - 30, CH - 18);
      widths.push(300);
    } else {
      var o2 = tagStyle(kind), col2 = r() < 0.55 ? pick(DARK) : pick(kind === 'spray' ? SOFT : COL);
      var lw = kind === 'marker' ? 4 + r() * 3 : 7 + r() * 4;
      drawWord(pick(WORDS), CW / 2, CH / 2, kind === 'marker' ? 8 + r() * 3 : 10 + r() * 3, o2, col2, lw, kind === 'spray');
      if (r() < 0.6) {                                                       // soulignement / couronne
        x.strokeStyle = col2; x.lineWidth = lw * 0.7; x.globalAlpha = 0.85; x.lineCap = 'round';
        x.beginPath(); x.moveTo(90, CH - 50); x.quadraticCurveTo(CW / 2, CH - 30 - r() * 30, CW - 70, CH - 62); x.stroke();
      }
      if (kind === 'spray') drips(CW / 2, CH / 2 + 50, 260, col2, 5, lw);
      widths.push(kind === 'marker' ? 180 : 230);
    }
    x.restore();
  }
  var t2 = tex(c, true);
  t2.anisotropy = 4;
  return {
    tex: t2, cells: COLS * ROWS, ratio: CH / CW, w: widths,
    uv: function (k) { var cx = k % COLS, cy = Math.floor(k / COLS); return [cx / COLS, (cx + 1) / COLS, 1 - (cy + 1) / ROWS, 1 - cy / ROWS]; }
  };
}

/* ======================================================================== */
/* Fusion de géométries : tout le décor fixe d'un même matériau en un seul maillage */
function chunkKey(x, z) { return Math.floor(x / 9000) + '_' + Math.floor(z / 9000); }
function Chunked() { this.c = {}; }
Chunked.prototype.at = function (x, z) { var k = chunkKey(x, z); return this.c[k] || (this.c[k] = new Merger()); };
function Merger() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
Merger.prototype.count = function () { return this.p.length / 3; };
Merger.prototype._v = function (x, y, z, nx, ny, nz, u, v, col) {
  this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v);
  if (col) this.c.push(col[0], col[1], col[2]); else this.c.push(1, 1, 1);
};
// rectangle vertical : centre c (au sol), axe horizontal xl, largeur w, de y0 à y0 + h, normale n
Merger.prototype.quad = function (c, xl, w, y0, h, n, u0, u1, v0, v1, col, both) {
  var b = this.count(), hx = xl.x * w / 2, hz = xl.z * w / 2;
  this._v(c.x - hx, y0, c.z - hz, n.x, n.y, n.z, u0, v0, col);
  this._v(c.x + hx, y0, c.z + hz, n.x, n.y, n.z, u1, v0, col);
  this._v(c.x + hx, y0 + h, c.z + hz, n.x, n.y, n.z, u1, v1, col);
  this._v(c.x - hx, y0 + h, c.z - hz, n.x, n.y, n.z, u0, v1, col);
  this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
};
// toit mansardé : part du haut de la façade et monte en s'éloignant de la rue
Merger.prototype.roof = function (mid, xl, len, y0, n) {
  var b = this.count(), hx = xl.x * len / 2, hz = xl.z * len / 2, back = 300, up = 460;
  var nl = Math.hypot(up, back), ny = back / nl, nh = up / nl;
  var bx = mid.x + n.x * 20, bz = mid.z + n.z * 20, tx = mid.x - n.x * back, tz = mid.z - n.z * back;
  var u1 = len / 90;
  this._v(bx - hx, y0, bz - hz, n.x * nh, ny, n.z * nh, 0, 0);
  this._v(bx + hx, y0, bz + hz, n.x * nh, ny, n.z * nh, u1, 0);
  this._v(tx + hx, y0 + up, tz + hz, n.x * nh, ny, n.z * nh, u1, 1);
  this._v(tx - hx, y0 + up, tz - hz, n.x * nh, ny, n.z * nh, 0, 1);
  this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
};
// géométrie quelconque, orientée par « basis », posée en (x, y, z) ; su, sv : répétition de la texture
Merger.prototype.geo = function (g, basis, x, y, z, su, sv) {
  var m = new THREE.Matrix4().copy(basis).setPosition(x, y, z);
  var gg = g.index ? g.clone() : g.clone();
  gg.applyMatrix4(m);
  var pos = gg.attributes.position, nor = gg.attributes.normal, uv = gg.attributes.uv, b = this.count();
  for (var k = 0; k < pos.count; k++) {
    this._v(pos.getX(k), pos.getY(k), pos.getZ(k), nor.getX(k), nor.getY(k), nor.getZ(k),
      uv ? uv.getX(k) * (su || 1) : 0, uv ? uv.getY(k) * (sv || 1) : 0);
  }
  if (gg.index) { var ix = gg.index.array; for (k = 0; k < ix.length; k++) this.i.push(b + ix[k]); }
  else for (k = 0; k < pos.count; k++) this.i.push(b + k);
  gg.dispose();
};
Merger.prototype.build = function () {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
  g.setIndex(this.count() > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
  g.computeBoundingSphere();
  return g;
};

/* ======================================================================== */
/* Mobilier d'après-manifestation (géométries simples, instanciées)          */
function makeProps(THREE, T, GROUND) {
  function merge(parts) { // parts : [géométrie, x, y, z, rotX, rotY, rotZ]
    var mg = new Merger(), b = new THREE.Matrix4(), e = new THREE.Euler();
    parts.forEach(function (p) { e.set(p[4] || 0, p[5] || 0, p[6] || 0); b.makeRotationFromEuler(e); mg.geo(p[0], b, p[1], p[2], p[3]); });
    var g = mg.build(); g.deleteAttribute('color'); return g;
  }
  var B = function (w, h, d) { return new THREE.BoxGeometry(w, h, d); };

  // poubelle de rue (centrée sur son volume pour pouvoir la coucher)
  var wheel = new THREE.CylinderGeometry(10, 10, 6, 10);
  var bin = merge([[B(58, 92, 70), 0, -4, 0], [B(62, 6, 76), 0, 45, -2], [B(56, 6, 8), 0, 40, 36], [wheel, -26, -42, -30, 0, 0, Math.PI / 2], [wheel, 26, -42, -30, 0, 0, Math.PI / 2]]);
  bin.scale(1.25, 1.25, 1.25);                 // 1,15 m de haut : gabarit d'un bac de rue parisien
  // pneu
  var tire = new THREE.TorusGeometry(30, 11, 8, 18); tire.rotateX(Math.PI / 2);
  // barrière de police
  var barParts = [[B(200, 4, 4), 0, 100, 0], [B(200, 4, 4), 0, 18, 0], [B(4, 110, 4), -98, 55, 0], [B(4, 110, 4), 98, 55, 0], [B(60, 4, 6), -98, 1, 0, 0, Math.PI / 2], [B(60, 4, 6), 98, 1, 0, 0, Math.PI / 2]];
  for (var i = 0; i < 15; i++) barParts.push([B(2.2, 82, 2.2), -84 + i * 12, 59, 0]);
  var barrier = merge(barParts);
  barrier.scale(1.375, 1.375, 1.375);          // 2,75 m de long, 1,4 m de haut
  // palette
  var palParts = [];
  for (i = 0; i < 3; i++) palParts.push([B(120, 8, 10), 0, -3, -35 + i * 35]);
  for (i = 0; i < 5; i++) palParts.push([B(14, 3, 80), -50 + i * 25, 2.5, 0]);
  var pallet = merge(palParts);
  pallet.scale(1.33, 1.33, 1.33);              // 1,6 m × 1,06 m, 14,6 cm d'épaisseur ; dessous à y = -9,3
  // voiture incendiée (carcasse)
  var rim = new THREE.CylinderGeometry(30, 30, 18, 12);
  var car = merge([[B(420, 62, 172), 0, 52, 0], [B(230, 58, 150), -20, 112, 0], [B(60, 30, 168), 190, 40, 0], [B(60, 30, 168), -190, 40, 0],
    [rim, 130, 30, 80, Math.PI / 2], [rim, -130, 30, 80, Math.PI / 2], [rim, 130, 30, -80, Math.PI / 2], [rim, -130, 30, -80, Math.PI / 2]]);
  var bag = new THREE.IcosahedronGeometry(26, 1); bag.scale(1.15, 0.75, 1);
  var cobble = B(12, 10, 12);
  var flyer = new THREE.PlaneGeometry(21, 30); flyer.rotateX(-Math.PI / 2);
  var soot = new THREE.PlaneGeometry(1, 1); soot.rotateX(-Math.PI / 2);

  function std(o) { return new THREE.MeshStandardMaterial(o); }
  return {
    bin: { geo: bin, mat: std({ color: '#566158', roughness: 0.55 }), cast: true, tint: true },
    bag: { geo: bag, mat: std({ color: '#1c1d1e', roughness: 0.3, metalness: 0.1 }), cast: true },
    tire: { geo: tire, mat: std({ color: '#161616', roughness: 0.95 }), cast: true, tint: true },
    barrier: { geo: barrier, mat: std({ color: '#a2a5a6', roughness: 0.4, metalness: 0.8 }), cast: true },
    pallet: { geo: pallet, mat: std({ color: '#6b6258', roughness: 0.9 }), cast: true, tint: true },
    car: { geo: car, mat: std({ color: '#3a3836', roughness: 0.85, metalness: 0.35 }), cast: true },
    cobble: { geo: cobble, mat: std({ color: '#7a7b79', roughness: 0.8 }), cast: false, tint: true },
    flyer: { geo: flyer, mat: std({ color: '#f1efe8', roughness: 0.9 }), cast: false, tint: true },
    soot: { geo: soot, mat: std({ color: '#0d0d0d', map: T.soot, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), flat: true }
  };
}

/* Papier collé : le relief de la pierre transparaît (joints à refends, bandeau, assises) */
function pasteMaps(size, bottom, aniso, tilt) {
  // relief des joints de pierre vu à travers le papier ; l'affiche est inclinée de « tilt »,
  // donc on dessine les joints contre-tournés pour qu'ils restent dans l'axe du vrai mur
  var S = 256, hc = cnv(S, S), h = hc.getContext('2d'), ao = cnv(S, S), a = ao.getContext('2d');
  h.fillStyle = g2(0.6); h.fillRect(0, 0, S, S);
  a.fillStyle = '#fff'; a.fillRect(0, 0, S, S);
  var cy = bottom + size / 2;
  [h, a].forEach(function (c) { c.save(); c.translate(S / 2, S / 2); c.rotate(tilt || 0); });
  function line(y, wdt, depth, dark) {
    var v = (y - cy) / size;                    // hauteur par rapport au centre de l'affiche
    if (v < -0.8 || v > 0.8) return;
    var row = -v * S, w = Math.max(1, wdt / size * S);
    var g = h.createLinearGradient(0, row - w * 2, 0, row + w * 2);
    g.addColorStop(0, g2(0.6)); g.addColorStop(0.5, g2(0.6 - depth)); g.addColorStop(1, g2(0.6));
    h.fillStyle = g; h.fillRect(-S, row - w * 2, 2 * S, w * 4);
    a.fillStyle = 'rgba(0,0,0,' + dark + ')'; a.fillRect(-S, row - w * 0.8, 2 * S, w * 1.6);
  }
  for (var y = 0; y < 466; y += 60) line(y, 4.5, 0.4, 0.45);      // refends du rez-de-chaussée
  line(466, 4, 0.3, 0.35); line(496, 4, 0.3, 0.35);                // bandeau
  for (y = 524; y < 1000; y += 44) line(y, 2.2, 0.18, 0.2);        // assises de pierre
  h.restore(); a.restore();
  overlay(h, noiseCanvas(128, 11, 70), 0.35, 'source-over', S, S); // grain du papier, bulles de colle
  var n = tex(normalFromHeight(hc, 2.2), false), o = tex(ao, false);
  n.anisotropy = o.anisotropy = aniso;
  return { normal: n, ao: o };
}

/* ======================================================================== */
/* Environnement : ciel couvert lumineux, sol sombre (reflets sur les pavés mouillés) */
function makeSkyEnvironment(renderer) {
  var envScene = new THREE.Scene();
  var geo = new THREE.SphereGeometry(100, 32, 16);
  var col = [], pos = geo.attributes.position;
  var top = new THREE.Color('#2b3240'), hor = new THREE.Color('#33363b'), bot = new THREE.Color('#2a2018'), c = new THREE.Color();
  for (var i = 0; i < pos.count; i++) {
    var y = pos.getY(i) / 100;
    if (y > 0) c.copy(hor).lerp(top, Math.pow(y, 0.6)); else c.copy(hor).lerp(bot, Math.min(1, -y * 3));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  envScene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  var pm = new THREE.PMREMGenerator(renderer);
  var rt = pm.fromScene(envScene, 0.02);
  pm.dispose(); geo.dispose();
  return rt.texture;
}

/* ======================================================================== */
/* Textures procédurales (générées une fois, en quelques dizaines de ms)      */

function rng(seed) {
  var s = (seed >>> 0) || 1;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function cnv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function g2(v) { v = Math.round(Math.max(0, Math.min(1, v)) * 255); return 'rgb(' + v + ',' + v + ',' + v + ')'; }

function noiseCanvas(size, seed, amp) {
  var c = cnv(size, size), x = c.getContext('2d'), im = x.createImageData(size, size), d = im.data, r = rng(seed);
  for (var i = 0; i < d.length; i += 4) { var v = 128 + (r() - 0.5) * amp; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  x.putImageData(im, 0, 0);
  return c;
}

// Bruit lisse et raccordable (pour les flaques, les salissures)
function smoothNoise(seed, cells) {
  var r = rng(seed), g = [];
  for (var i = 0; i < cells * cells; i++) g.push(r());
  return function (u, v) { // u, v dans [0,1[
    var x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    function at(a, b) { return g[((b % cells + cells) % cells) * cells + ((a % cells + cells) % cells)]; }
    var a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx;
    var b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return a + (b - a) * fy;
  };
}

function normalFromHeight(hc, strength) {
  var w = hc.width, h = hc.height;
  var src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  var out = cnv(w, h), ox = out.getContext('2d'), im = ox.createImageData(w, h), d = im.data;
  var k = strength / 255;
  for (var y = 0; y < h; y++) {
    var r0 = ((y - 1 + h) % h) * w, r1 = y * w, r2 = ((y + 1) % h) * w;
    for (var x = 0; x < w; x++) {
      var xl = (x - 1 + w) % w, xr = (x + 1) % w;
      var nx = -(src[(r1 + xr) * 4] - src[(r1 + xl) * 4]) * k;
      var ny = (src[(r2 + x) * 4] - src[(r0 + x) * 4]) * k;
      var inv = 1 / Math.sqrt(nx * nx + ny * ny + 1), o = (r1 + x) * 4;
      d[o] = (nx * inv * 0.5 + 0.5) * 255; d[o + 1] = (ny * inv * 0.5 + 0.5) * 255; d[o + 2] = (inv * 0.5 + 0.5) * 255; d[o + 3] = 255;
    }
  }
  ox.putImageData(im, 0, 0);
  return out;
}

function tex(c, srgb) {
  var t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Peintre « 3 calques » : couleur, relief (hauteur), rugosité ; coordonnées en unités de la scène, y vers le haut.
function painter(W, H, uw, uh) {
  var C = cnv(W, H), Hc = cnv(W, H), R = cnv(W, H);
  var c = C.getContext('2d'), h = Hc.getContext('2d', { willReadFrequently: true }), r = R.getContext('2d');
  var kx = W / uw, ky = H / uh;
  function box(ctx, x, y, w, hh) { ctx.fillRect(x * kx, H - (y + hh) * ky, w * kx, hh * ky); }
  return {
    C: C, Hc: Hc, R: R, c: c, h: h, r: r, kx: kx, ky: ky, W: W, H: H,
    rect: function (x, y, w, hh, col, ht, ro) {
      if (col) { c.fillStyle = col; box(c, x, y, w, hh); }
      if (ht != null) { h.fillStyle = g2(ht); box(h, x, y, w, hh); }
      if (ro != null) { r.fillStyle = g2(ro); box(r, x, y, w, hh); }
    },
    px: function (x, y) { return [x * kx, H - y * ky]; }
  };
}

function overlay(ctx, pattern, alpha, op, W, H) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = op || 'source-over';
  ctx.fillStyle = ctx.createPattern(pattern, 'repeat'); ctx.fillRect(0, 0, W, H); ctx.restore();
}

function makeTextures(s) {
  var n256 = noiseCanvas(256, 7, 255);
  return {
    // ordinateurs puissants : façade et pavés un peu plus fins (coût : mémoire et ~0,2 s au chargement, 0 au rendu)
    facade: makeFacade(s >= 1 ? 1.25 : s, n256),
    ground: makeCobbles(s >= 1 ? 1.5 : s, n256),
    walk: makeAsphalt(n256),
    rail: makeRail(),
    zinc: makeZinc(),
    soot: radial(128, [[0, 'rgba(255,255,255,0.95)'], [0.45, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']], true)
  };
}

function radial(S, stops, noisy) {
  var c = cnv(S, S), x = c.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return tex(c, true);
}

/* Façade : 2 immeubles haussmanniens (1800 × 2140 unités) */
function makeFacade(s, noise) {
  // 2600 unités = un « module » : l'œuvre est collée au centre (u = 0,5), sur le soubassement à refends
  var FW = 2600, P = painter(2048 * s, Math.round(1686 * s), FW, 2140), r = rng(42);
  var c = P.c, W = P.W, H = P.H;
  // pierre de taille
  P.rect(0, 0, FW, 2140, '#b6b3ab', 0.62, 0.88);
  // assises de pierre (lits + joints décalés)
  for (var y = 480; y < 2140; y += 44) {
    var x = -r() * 160;
    while (x < FW) {
      var len = 120 + r() * 110, tone = (r() - 0.5) * 0.07;
      P.rect(x, y, len, 44, tone > 0 ? 'rgba(255,255,255,' + tone + ')' : 'rgba(40,38,34,' + -tone + ')', null, 0.82 + r() * 0.1);
      P.rect(x, y, 2.2, 44, 'rgba(70,67,60,0.35)', 0.42, 0.95);
      x += len;
    }
    P.rect(0, y, FW, 2.2, 'rgba(70,67,60,0.4)', 0.4, 0.95);
  }
  // rez-de-chaussée à refends (joints profonds tous les 60) + blocs légèrement nuancés
  for (var yr = 0; yr < 480; yr += 60) {
    var xb = -r() * 200;
    while (xb < FW) {
      var lb = 160 + r() * 140, tb = (r() - 0.5) * 0.08;
      P.rect(xb, yr, lb, 60, tb > 0 ? 'rgba(255,255,255,' + tb + ')' : 'rgba(40,38,34,' + -tb + ')', null, 0.8 + r() * 0.12);
      P.rect(xb, yr, 2, 60, 'rgba(60,58,52,0.3)', 0.45, 0.95);
      xb += lb;
    }
    P.rect(0, yr, FW, 4.5, 'rgba(50,48,44,0.55)', 0.22, 0.95);
  }
  // bandeaux moulurés
  P.rect(0, 466, FW, 30, '#c3c0b8', 0.85, 0.8);
  P.rect(0, 2060, FW, 80, '#c0bdb5', 0.9, 0.8);
  // coulures sous la corniche
  for (var i = 0; i < 80; i++) {
    var gx = r() * FW, gw = 20 + r() * 60, gh = 120 + r() * 380;
    var p0 = P.px(gx, 2060), p1 = P.px(gx, 2060 - gh);
    var gr = c.createLinearGradient(0, p0[1], 0, p1[1]);
    gr.addColorStop(0, 'rgba(55,52,47,0.18)'); gr.addColorStop(1, 'rgba(55,52,47,0)');
    c.fillStyle = gr; c.fillRect(p0[0], p0[1], gw * P.kx, gh * P.ky);
  }

  // Étages : [bas de fenêtre, hauteur, balcon filant ?]
  var floors = [[540, 240, false], [830, 290, true], [1215, 225, false], [1525, 205, false], [1800, 215, true]];
  var bays = [[150, 450, 750, 1050, 1350, 1650, 110], [2150, 2400, 104]]; // 2 immeubles
  bays.forEach(function (b, bi) {
    var ww = b[b.length - 1];
    for (var f = 0; f < floors.length; f++) {
      for (var j = 0; j < b.length - 1; j++) {
        // 1er étage du centre : fausses fenêtres (l'œuvre peut monter jusque-là)
        if (f === 0 && b[j] > 600 && b[j] < 1950) blind(b[j], floors[f][0], ww, floors[f][1]);
        else window_(b[j], floors[f][0], ww, floors[f][1], !floors[f][2], bi * 10 + f * 7 + j);
      }
    }
  });
  // descentes d'eau pluviale entre immeubles (loin de l'œuvre)
  [0, 1950, FW].forEach(function (x) {
    P.rect(x - 7, 0, 14, 2060, '#6f7172', 0.95, 0.4);
    P.rect(x + 4, 0, 4, 2060, 'rgba(255,255,255,0.15)', null, null);
  });

  // Rez-de-chaussée : devanture à gauche, grand mur aveugle au centre (l'œuvre), porte cochère et rideau à droite
  (function (d) {
    P.rect(d[0], 20, d[1], 390, '#2a2d2e', 0.7, 0.45);                  // boiserie peinte
    P.rect(d[0] + 10, 340, d[1] - 20, 55, '#1f2223', 0.75, 0.5);        // enseigne
    var gx = d[0] + 22, gw = d[1] - 44;
    shopGlass(gx, 40, gw, 280);
    for (var yy = 180; yy < 320; yy += 7) P.rect(gx, yy, gw, 3.5, '#8f9193', 0.5, 0.55); // rideau mi-baissé
  })([60, 500]);
  var dx = 2010, dw = 230;
  P.rect(dx - 18, 0, dw + 36, 440, '#c7c4bc', 0.85, 0.8);               // encadrement
  P.rect(dx, 0, dw, 420, '#3a3936', 0.3, 0.6);                          // porte bois
  for (var pi = 0; pi < 2; pi++) for (var pj = 0; pj < 3; pj++) {
    P.rect(dx + 15 + pi * 105, 30 + pj * 125, 95, 105, '#45433f', 0.42, 0.6);
  }
  P.rect(dx + dw / 2 - 2, 0, 4, 420, '#232220', 0.2, 0.6);
  P.rect(2300, 30, 270, 360, '#8a8c8e', 0.55, 0.55);                    // rideau de fer fermé, tagué
  for (var ys = 30; ys < 390; ys += 8) P.rect(2300, ys, 270, 3, '#6f7173', 0.4, 0.55);
  // traces d'anciens collages sur le mur aveugle, loin du centre
  for (var k = 0; k < 8; k++) {
    var ox = r() < 0.5 ? 620 + r() * 260 : 1700 + r() * 220, oy = 40 + r() * 420;
    scrap(ox, oy, 30 + r() * 80, 20 + r() * 60);
  }
  // suie : traces de fumée qui lèchent le soubassement
  for (k = 0; k < 5; k++) {
    var sx0 = r() * FW, sp = P.px(sx0, 0), shh = (180 + r() * 380) * P.ky;
    var sg = c.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], shh);
    sg.addColorStop(0, 'rgba(15,15,14,0.45)'); sg.addColorStop(1, 'rgba(15,15,14,0)');
    c.fillStyle = sg; c.fillRect(sp[0] - shh, sp[1] - shh, shh * 2, shh);
  }
  // vieillissement de la pierre : marbrures, épaufrures, coulures de pluie (texture seule, aucun coût au rendu)
  var mott = smoothNoise(17, 40), mc = cnv(200, 165), mx = mc.getContext('2d');
  for (var my = 0; my < 165; my++) for (var mxx = 0; mxx < 200; mxx++) {
    var mv = mott(mxx / 200, my / 165);
    mx.fillStyle = mv > 0.5 ? 'rgba(48,45,40,' + (mv - 0.5) * 0.26 + ')' : 'rgba(250,247,240,' + (0.5 - mv) * 0.12 + ')';
    mx.fillRect(mxx, my, 1, 1);
  }
  c.save(); c.imageSmoothingEnabled = true; c.drawImage(mc, 0, 0, W, H); c.restore();
  for (k = 0; k < 700; k++) {                                              // épaufrures et petits éclats
    var ex = r() * FW, ey = r() * 2060, er = 2 + r() * 7, ep = P.px(ex, ey);
    c.fillStyle = 'rgba(60,57,51,' + (0.08 + r() * 0.14) + ')';
    c.beginPath(); c.ellipse(ep[0], ep[1], er * P.kx * (0.6 + r()), er * P.ky * (0.6 + r()), r() * 3, 0, Math.PI * 2); c.fill();
    P.h.fillStyle = g2(0.5 + r() * 0.15);
    P.h.beginPath(); P.h.ellipse(ep[0], ep[1], er * P.kx * 0.7, er * P.ky * 0.7, 0, 0, Math.PI * 2); P.h.fill();
  }
  var sills = [2060, 466, 2060];
  floors.forEach(function (f) { sills.push(f[0] - 16); });
  for (k = 0; k < 280; k++) {                                              // coulures de pluie
    var sx1 = r() * FW, sy1 = sills[Math.floor(r() * sills.length)], sl = 80 + r() * 620, sw = 3 + r() * 12;
    var q0 = P.px(sx1, sy1), q1 = P.px(sx1, sy1 - sl);
    var sgr = c.createLinearGradient(0, q0[1], 0, q1[1]);
    sgr.addColorStop(0, 'rgba(45,43,39,' + (0.04 + r() * 0.08) + ')'); sgr.addColorStop(1, 'rgba(45,43,39,0)');
    c.fillStyle = sgr; c.fillRect(q0[0], q0[1], sw * P.kx, sl * P.ky);
  }
  // grain + salissures
  overlay(c, noise, 0.10, 'overlay', W, H);
  overlay(P.h, noise, 0.06, 'source-over', W, H);
  var dirt = smoothNoise(5, 12);
  var dc = cnv(128, 128), dx2 = dc.getContext('2d');
  for (var yy2 = 0; yy2 < 128; yy2++) for (var xx = 0; xx < 128; xx++) {
    var v = dirt(xx / 128, yy2 / 128); dx2.fillStyle = 'rgba(40,38,35,' + Math.max(0, v - 0.45) * 0.35 + ')'; dx2.fillRect(xx, yy2, 1, 1);
  }
  c.save(); c.imageSmoothingEnabled = true; c.drawImage(dc, 0, 0, W, H); c.restore();
  // pied de façade plus sale
  var gb = c.createLinearGradient(0, H, 0, H - 260 * P.ky);
  gb.addColorStop(0, 'rgba(35,34,32,0.35)'); gb.addColorStop(1, 'rgba(35,34,32,0)');
  c.fillStyle = gb; c.fillRect(0, H - 260 * P.ky, W, 260 * P.ky);

  return {
    map: tex(P.C, true),
    normal: tex(normalFromHeight(P.Hc, 5 * s), false),
    rough: tex(P.R, false)
  };

  function window_(cx, y, w, h, guard, seed) {
    var rr = rng(seed + 3), x = cx - w / 2;
    P.rect(x - 16, y - 12, w + 32, h + 28, '#c6c3bb', 0.8, 0.8);         // chambranle mouluré
    P.rect(x + w / 2 - 14, y + h + 4, 28, 26, '#cbc8c0', 0.9, 0.8);     // clé
    P.rect(x, y, w, h, '#33373a', 0.12, 0.3);                           // tableau en retrait
    // vitres : dégradé + reflet du ciel
    var a = P.px(x, y + h), b = P.px(x, y);
    var g = c.createLinearGradient(0, a[1], 0, b[1]);
    g.addColorStop(0, '#5b6164'); g.addColorStop(0.55, '#33383b'); g.addColorStop(1, '#25292b');
    c.fillStyle = g; c.fillRect(a[0] + 6 * P.kx, a[1] + 6 * P.ky, (w - 12) * P.kx, (h - 12) * P.ky);
    P.rect(x + 6, y + 6, w - 12, h - 12, null, 0.16, 0.07);
    if (rr() < 0.45) P.rect(x + 8, y + h * (0.35 + rr() * 0.3), w - 16, h * 0.4, 'rgba(205,200,190,0.45)', null, null); // voilage
    if (rr() < 0.25) P.rect(x + 6, y + 6, w - 12, h - 12, 'rgba(15,16,17,0.5)', null, null);                          // pièce sombre
    // menuiseries
    P.rect(x, y, w, 6, '#dcdad4', 0.32, 0.45); P.rect(x, y + h - 6, w, 6, '#dcdad4', 0.32, 0.45);
    P.rect(x, y, 6, h, '#dcdad4', 0.32, 0.45); P.rect(x + w - 6, y, 6, h, '#dcdad4', 0.32, 0.45);
    P.rect(cx - 3, y, 6, h, '#dcdad4', 0.32, 0.45);
    P.rect(x, y + h * 0.72, w, 5, '#dcdad4', 0.32, 0.45);
    P.rect(x - 20, y - 16, w + 40, 10, '#d0cdc5', 0.95, 0.8);            // appui
    // coulure sous l'appui
    var s0 = P.px(x, y - 16), gh = 90 + rr() * 120;
    var gg = c.createLinearGradient(0, s0[1], 0, s0[1] + gh * P.ky);
    gg.addColorStop(0, 'rgba(50,48,44,0.22)'); gg.addColorStop(1, 'rgba(50,48,44,0)');
    c.fillStyle = gg; c.fillRect(s0[0] + w * 0.1 * P.kx, s0[1], w * 0.8 * P.kx, gh * P.ky);
    if (guard) { // garde-corps en fer forgé
      var gy = y + 4, gh2 = h * 0.28;
      P.rect(x + 2, gy + gh2, w - 4, 4, '#1c1d1e', 0.7, 0.55);
      P.rect(x + 2, gy, w - 4, 3, '#1c1d1e', 0.7, 0.55);
      for (var bx = x + 8; bx < x + w - 4; bx += 9) P.rect(bx, gy, 2.2, gh2, '#1c1d1e', 0.68, 0.55);
    }
  }
  function blind(cx, y, w, h) {                                           // fausse fenêtre : chambranle, pierre pleine
    var x = cx - w / 2;
    P.rect(x - 16, y - 12, w + 32, h + 28, '#c6c3bb', 0.8, 0.8);
    P.rect(x, y, w, h, '#aeaba3', 0.55, 0.9);
    P.rect(x - 20, y - 16, w + 40, 10, '#d0cdc5', 0.95, 0.8);
  }
  function tag(x0, y0, w) {                                               // tag au marqueur noir
    c.save(); c.strokeStyle = 'rgba(22,22,22,0.6)'; c.lineWidth = 7 * P.kx; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); var p = P.px(x0, y0 + 60); c.moveTo(p[0], p[1]);
    for (var i = 1; i < 12; i++) { p = P.px(x0 + i * w / 12, y0 + 20 + r() * 120); c.lineTo(p[0], p[1]); }
    c.stroke(); c.restore();
  }
  function scrap(x0, y0, w, h) {
    var pts = [], steps = 14;
    for (var j = 0; j < steps; j++) {
      var an = j / steps * Math.PI * 2, f = 0.6 + r() * 0.5;
      pts.push(P.px(x0 + Math.cos(an) * w / 2 * f, y0 + Math.sin(an) * h / 2 * f));
    }
    var t = 185 + Math.round(r() * 35);
    [c, P.h].forEach(function (ctx, n) {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      pts.forEach(function (q) { ctx.lineTo(q[0], q[1]); });
      ctx.closePath();
      ctx.fillStyle = n ? g2(0.66) : 'rgba(' + t + ',' + t + ',' + (t - 8) + ',0.55)';
      ctx.fill();
    });
  }
  function shopGlass(x, y, w, h) {
    var a = P.px(x, y + h);
    var g = c.createLinearGradient(a[0], a[1], a[0] + w * P.kx, a[1] + h * P.ky);
    g.addColorStop(0, '#4d5356'); g.addColorStop(0.4, '#2b2f31'); g.addColorStop(0.55, '#5a6063'); g.addColorStop(1, '#202325');
    c.fillStyle = g; c.fillRect(a[0], a[1], w * P.kx, h * P.ky);
    P.rect(x, y, w, h, null, 0.4, 0.06);
    P.rect(x + w / 2 - 3, y, 6, h, '#2a2d2e', 0.6, 0.45);
  }
}

/* Pavés parisiens mouillés, flaques (820 × 820 unités) */
function makeCobbles(s, noise) {
  var S = Math.round(1024 * s), U = 820, P = painter(S, S, U, U), r = rng(9), c = P.c;
  P.rect(0, 0, U, U, '#3b3c3b', 0.12, 1);            // joints
  var rowH = 41;
  for (var y = 0, row = 0; y < U; y += rowH, row++) {
    var x = row % 2 ? -rowH * 0.6 : 0;
    while (x < U) {
      var len = 36 + r() * 28, tone = 96 + (r() - 0.5) * 34;
      stone(x, y, Math.min(len, U - x + 40), tone);
      if (x < 0) stone(x + U, y, len, tone);                 // raccord horizontal
      x += len;
    }
  }
  overlay(c, noise, 0.12, 'overlay', S, S);
  overlay(P.h, noise, 0.05, 'source-over', S, S);
  // flaques : rugosité très basse, relief noyé, couleur plus sombre
  var pud = smoothNoise(3, 6), pud2 = smoothNoise(8, 14);
  var ci = c.getImageData(0, 0, S, S), hi = P.h.getImageData(0, 0, S, S), ri = P.r.getImageData(0, 0, S, S);
  for (var yy = 0; yy < S; yy++) for (var xx = 0; xx < S; xx++) {
    var u = xx / S, v = yy / S;
    var m = pud(u, v) * 0.7 + pud2(u, v) * 0.3;
    var wet = Math.max(0, Math.min(1, (m - 0.56) * 9));      // flaque
    var damp = Math.max(0, Math.min(1, (m - 0.3) * 2.5));    // simple humidité
    var o = (yy * S + xx) * 4;
    var dark = 1 - damp * 0.18 - wet * 0.25;
    ci.data[o] *= dark; ci.data[o + 1] *= dark; ci.data[o + 2] *= dark;
    hi.data[o] = hi.data[o + 1] = hi.data[o + 2] = hi.data[o] * (1 - wet) + 150 * wet;
    var rg = ri.data[o] * (1 - damp * 0.35);
    rg = rg * (1 - wet) + 10 * wet;
    ri.data[o] = ri.data[o + 1] = ri.data[o + 2] = rg;
  }
  c.putImageData(ci, 0, 0); P.h.putImageData(hi, 0, 0); P.r.putImageData(ri, 0, 0);
  return { map: tex(P.C, true), normal: tex(normalFromHeight(P.Hc, 3 * s), false), rough: tex(P.R, false) };

  function stone(x, y, len, tone) {
    var gap = 3.2, x0 = x + gap, y0 = y + gap, w = len - gap * 2, h = rowH - gap * 2;
    var p = P.px(x0, y0 + h), pw = w * P.kx, ph = h * P.ky, rad = Math.min(pw, ph) * 0.28;
    var t = Math.round(tone);
    var warm = (r() - 0.5) * 8;                                        // grès un peu chaud ou froid selon le pavé
    c.fillStyle = 'rgb(' + Math.round(t + warm) + ',' + t + ',' + Math.round(t - 2 - warm) + ')';
    rr(c, p[0], p[1], pw, ph, rad); c.fill();
    var eg = c.createRadialGradient(p[0] + pw * 0.45, p[1] + ph * 0.4, 1, p[0] + pw / 2, p[1] + ph / 2, Math.max(pw, ph) * 0.65);
    eg.addColorStop(0, 'rgba(255,255,255,0.06)'); eg.addColorStop(0.65, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(20,20,18,0.28)');
    c.fillStyle = eg; rr(c, p[0], p[1], pw, ph, rad); c.fill();       // arêtes usées, centre poli
    for (var sp = 0; sp < 4; sp++) {                                   // grain de la pierre
      c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
      c.fillRect(p[0] + r() * pw, p[1] + r() * ph, 1 + r() * 2.5, 1 + r() * 2.5);
    }
    if (r() < 0.09) {                                                  // pavé fendu
      var fx = p[0] + pw * (0.3 + r() * 0.4);
      [c, P.h].forEach(function (ctx, n) {
        ctx.beginPath(); ctx.moveTo(fx, p[1]); ctx.lineTo(fx + (r() - 0.5) * pw * 0.3, p[1] + ph * 0.5); ctx.lineTo(fx + (r() - 0.5) * pw * 0.3, p[1] + ph);
        ctx.strokeStyle = n ? g2(0.35) : 'rgba(30,30,28,0.6)'; ctx.lineWidth = Math.max(1, P.kx * 1.2); ctx.stroke();
      });
    }
    var g = P.h.createRadialGradient(p[0] + pw / 2, p[1] + ph / 2, 1, p[0] + pw / 2, p[1] + ph / 2, Math.max(pw, ph) * 0.62);
    g.addColorStop(0, g2(0.9)); g.addColorStop(0.7, g2(0.72)); g.addColorStop(1, g2(0.4));
    P.h.fillStyle = g; rr(P.h, p[0], p[1], pw, ph, rad); P.h.fill();
    P.r.fillStyle = g2(0.62 + r() * 0.2); rr(P.r, p[0], p[1], pw, ph, rad); P.r.fill();
  }
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/* Bitume du trottoir */
function makeAsphalt(noise) {
  var S = 512, c = cnv(S, S), x = c.getContext('2d'), r = rng(31), hc = noiseCanvas(S, 21, 200), hx = hc.getContext('2d');
  x.fillStyle = '#4c4d4c'; x.fillRect(0, 0, S, S);
  overlay(x, noise, 0.35, 'overlay', S, S);
  var i, px, py, rad;
  for (i = 0; i < 14; i++) {                                // taches (huile, eau, café)
    px = r() * S; py = r() * S; rad = 20 + r() * 70;
    var g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, 'rgba(25,25,24,' + (0.12 + r() * 0.15) + ')'); g.addColorStop(1, 'rgba(25,25,24,0)');
    x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  for (i = 0; i < 90; i++) {                                // chewing-gums écrasés
    px = r() * S; py = r() * S; rad = 1.5 + r() * 3.5;
    x.fillStyle = 'rgba(' + (120 + r() * 40 | 0) + ',' + (120 + r() * 38 | 0) + ',' + (115 + r() * 35 | 0) + ',' + (0.35 + r() * 0.4) + ')';
    x.beginPath(); x.ellipse(px, py, rad, rad * (0.7 + r() * 0.3), r() * 3, 0, Math.PI * 2); x.fill();
  }
  x.lineCap = 'round'; hx.lineCap = 'round';
  for (i = 0; i < 7; i++) {                                 // fissures
    px = r() * S; py = r() * S;
    x.beginPath(); hx.beginPath(); x.moveTo(px, py); hx.moveTo(px, py);
    var a = r() * 6.28;
    for (var j = 0; j < 9; j++) { a += (r() - 0.5) * 1.1; px += Math.cos(a) * 14; py += Math.sin(a) * 14; x.lineTo(px, py); hx.lineTo(px, py); }
    x.strokeStyle = 'rgba(22,22,22,0.55)'; x.lineWidth = 1.4; x.stroke();
    hx.strokeStyle = 'rgb(40,40,40)'; hx.lineWidth = 2; hx.stroke();
  }
  // rugosité : trottoir sec, plaques encore humides qui luisent
  var R = cnv(256, 256), rx = R.getContext('2d'), wet = smoothNoise(12, 5), wet2 = smoothNoise(19, 13);
  var ri = rx.createImageData(256, 256);
  for (var yy = 0; yy < 256; yy++) for (var xx = 0; xx < 256; xx++) {
    var m = wet(xx / 256, yy / 256) * 0.7 + wet2(xx / 256, yy / 256) * 0.3, w = Math.max(0, Math.min(1, (m - 0.55) * 6));
    var v = (0.93 - w * 0.5) * 255, o = (yy * 256 + xx) * 4;
    ri.data[o] = ri.data[o + 1] = ri.data[o + 2] = v; ri.data[o + 3] = 255;
  }
  rx.putImageData(ri, 0, 0);
  return { map: tex(c, true), normal: tex(normalFromHeight(hc, 0.8), false), rough: tex(R, false) };
}

/* Garde-corps en fer forgé (transparence) : 300 × 95 unités */
function makeRail() {
  var c = cnv(512, 160), x = c.getContext('2d'), k = 512 / 300;
  x.clearRect(0, 0, 512, 160);
  x.strokeStyle = x.fillStyle = '#1b1c1d';
  x.fillRect(0, 0, 512, 9); x.fillRect(0, 150, 512, 10);   // lisses haute et basse
  x.fillRect(0, 118, 512, 4);
  x.lineWidth = 3.2;
  for (var i = 0; i < 300; i += 12.5) { x.fillRect(i * k, 9, 3.4, 109); }
  for (var j = 0; j < 300; j += 25) {                       // anneaux décoratifs
    x.beginPath(); x.arc((j + 12.5) * k, 135, 10, 0, Math.PI * 2); x.stroke();
  }
  var t = tex(c, true); t.wrapS = THREE.RepeatWrapping;
  return t;
}

/* Zinc des toits (joints debout) */
function makeZinc() {
  var c = cnv(64, 8), x = c.getContext('2d');
  x.fillStyle = '#c9cccd'; x.fillRect(0, 0, 64, 8);
  x.fillStyle = '#e6e8e9'; x.fillRect(0, 0, 3, 8);
  x.fillStyle = '#8e9294'; x.fillRect(3, 0, 2, 8);
  return tex(c, true);
}

/* ======================================================================== */
/* Tube cathodique : la scène est rendue en basse définition (~300 lignes, comme une vieille TV),
   puis affichée à travers une passe unique : courbure de l'écran, lignes de balayage, masque RVB,
   aberration chromatique, bruit, barre de ronflement et petits glitchs espacés (jamais de flash).
   « Réduire les animations » : image fixe, sans bruit animé ni glitch. */
function makeCRT(renderer, invalidate) {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LINES = 540;                                     // assez de lignes pour lire les enseignes
  var rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  var uni = {
    tScene: { value: rt.texture }, rtSize: { value: new THREE.Vector2(4, 4) }, outSize: { value: new THREE.Vector2(4, 4) },
    time: { value: 0 }, glitch: { value: 0 }, gSeed: { value: 0 }, staticAmt: { value: 0 }, bands: { value: 18 }, motion: { value: reduce ? 0 : 1 }
  };
  var mat = new THREE.ShaderMaterial({
    uniforms: uni, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: [
      'uniform sampler2D tScene; uniform vec2 rtSize, outSize; uniform float time, glitch, gSeed, staticAmt, motion, bands;',
      'varying vec2 vUv;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
      'vec3 tone(vec3 c){ c *= 1.15; return c / (1.0 + c * 0.9); }',
      'void main(){',
      '  vec2 c = vUv * 2.0 - 1.0;',
      '  c *= 1.0 + 0.075 * dot(c, c);',                                  // bombé de l'écran
      '  vec2 uv = c * 0.5 + 0.5;',
      '  float edge = smoothstep(0.0, 0.012, uv.x) * smoothstep(1.0, 0.988, uv.x) * smoothstep(0.0, 0.016, uv.y) * smoothstep(1.0, 0.984, uv.y);',
      '  if (edge <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }',
      '  float row = floor(uv.y * rtSize.y);',
      '  uv.x += (hash(vec2(row, floor(time * 24.0))) - 0.5) * 0.0006 * motion;',   // léger tremblement de ligne
      '  float blk = floor(uv.y * bands);',
      '  float hit = step(0.72, hash(vec2(blk, gSeed + 3.0)));',
      '  uv.x += (hash(vec2(blk, gSeed)) - 0.5) * 0.07 * glitch * hit;',               // bandes décalées
      '  float ca = (0.55 + glitch * 7.0) / rtSize.x;',
      '  float px = 0.35 / rtSize.x;',
      '  vec3 col;',
      '  col.r = texture2D(tScene, uv + vec2(ca, 0.0)).r * 0.8 + texture2D(tScene, uv + vec2(ca + px, 0.0)).r * 0.2;',
      '  col.g = texture2D(tScene, uv).g * 0.8 + texture2D(tScene, uv - vec2(px, 0.0)).g * 0.2;',
      '  col.b = texture2D(tScene, uv - vec2(ca, 0.0)).b * 0.8 + texture2D(tScene, uv - vec2(ca - px, 0.0)).b * 0.2;',
      '  col = tone(col);',
      '  col = pow(max(col, 0.0), vec3(1.0 / 2.2));',                         // vers l'écran (sRGB approché)
      '  float l = dot(col, vec3(0.299, 0.587, 0.114));',
      '  col = mix(vec3(l), col, 0.7) * vec3(0.94, 1.0, 1.03);',             // couleurs ternes, froides
      '  col = col * 0.92 + 0.035;',                                           // noirs « lavés » d\'un vieux tube
      '  float sl = sin(uv.y * rtSize.y * 3.14159);',
      '  col *= mix(0.84, 1.03, sl * sl);',                                    // lignes de balayage
      '  float m = mod(gl_FragCoord.x, 3.0);',
      '  col *= (m < 1.0 ? vec3(1.03, 0.96, 0.96) : (m < 2.0 ? vec3(0.96, 1.03, 0.96) : vec3(0.96, 0.96, 1.03)));',
      '  col *= 0.965 + 0.035 * sin(uv.y * 6.2832 * 1.3 - time * 1.1 * motion);',   // barre de ronflement
      '  float n = hash(floor(uv * rtSize) + fract(time * 7.13) * 91.0 * motion);',
      '  col += (n - 0.5) * (0.03 + glitch * 0.08);',
      '  col = mix(col, vec3(n * 0.7), staticAmt);',                           // neige (changement de chaîne)
      '  col *= edge * smoothstep(1.55, 0.45, length(c * vec2(0.9, 1.0)));',  // vignette + coins arrondis
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  var post = new THREE.Scene(); post.add(quad);
  var cam = new THREE.Camera();
  var nextGlitch = performance.now() + 3500, gAmp = 0.55, gJump = 0, gStatic = 0, gEnd = 0, zEnd = 0, lastDraw = 0, held = false;
  return {
    rt: rt,
    resize: function (w, h, q) {
      var lines = Math.min(Math.round(LINES * (q || 1)), Math.round(h)), cols = Math.round(lines * w / h);
      rt.setSize(cols, lines);
      uni.rtSize.value.set(cols, lines);
      uni.outSize.value.set(w, h);
    },
    zap: function () { if (!reduce) { zEnd = performance.now() + 380; uni.gSeed.value = Math.random() * 100; } },
    live: function () { return !reduce; },                // le bruit est animé : la boucle tourne tant que l'écran est visible
    draw: function (now) {
      if (!reduce && now - lastDraw < 30) return;          // ~30 images/s suffisent pour le bruit
      lastDraw = now;
      uni.time.value = now / 1000;
      if (!reduce) {
        // parasites : en moyenne toutes les 4,5 s, chacun différent :
        // durée, force, nombre de bandes, sauts pendant le parasite, parfois un peu de neige, parfois une réplique juste après
        if (now > nextGlitch) {
          gEnd = now + 80 + Math.random() * 300; gAmp = 0.3 + Math.random() * 0.65; gJump = now;
          uni.bands.value = [6, 11, 18, 27, 40][(Math.random() * 5) | 0];
          gStatic = Math.random() < 0.3 ? 0.15 + Math.random() * 0.25 : 0;
          nextGlitch = Math.random() < 0.2 ? gEnd + 120 + Math.random() * 500 : now + 2500 + Math.random() * 4000;
        }
        if (now < gEnd && now >= gJump) { uni.gSeed.value = Math.random() * 100; gJump = now + 35 + Math.random() * 110; }
        uni.glitch.value = now < gEnd ? gAmp * (0.7 + Math.random() * 0.3) : (now < zEnd ? 0.8 : 0);
        uni.staticAmt.value = now < zEnd ? 0.55 * (zEnd - now) / 380 : (now < gEnd ? gStatic : 0);
      }
      renderer.render(post, cam);
    }
  };
}
