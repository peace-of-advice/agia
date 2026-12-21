/* Agia — maquette TV : les 5 lieux de la rue 3D (un par onglet du site).
 * Au lieu d'affiches collées au mur, chaque arrêt de la caméra est un vrai lieu au rez-de-chaussée :
 * une galerie d'art, une salle d'arcade, une cabine téléphonique sur le trottoir, un cinéma, une boîte de nuit.
 * Les façades sont découpées (rue3d-tv.js, « hole ») : derrière chaque vitrine il y a une vraie salle en volume,
 * éclairée par sa propre lampe, et la devanture a du relief (piliers, soubassement, bandeau, corniche).
 *
 * Repère local de chaque lieu : x le long du mur (vers la droite quand on le regarde), y vers le haut
 * (0 = pied de façade), z vers la rue (0 = nu du mur, négatif = dans la salle). 1 unité ≈ 1 cm.
 * Tout est dessiné au canvas, sauf les œuvres et les affiches, qui réutilisent assets/oeuvres/.
 */

var STENCIL = '"Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif';
var MONO = '"Space Mono", "Courier New", monospace';
var GROT = '"Space Grotesk", "Helvetica Neue", Arial, sans-serif';
var VT = 'VT323, "Courier New", monospace';
var RED = '#c8201c', PAPIER = '#e8e4da', NOIR = '#0b0b0c';

// Cadrage par lieu : w = largeur (dégagement des tags, lignes de vue), D = recul de la caméra, y = hauteur visée,
// out = distance du mur (la cabine est sur le trottoir), lamp = lumière devant le lieu,
// hole = ouverture découpée dans la façade [x début, x fin, hauteur], door = [x de la porte, profondeur où la caméra s'arrête en entrant]
export var LIEUX = {
  galerie: { w: 980, D: 1500, y: 250, lamp: '#ffe6c4', li: 0.7, hole: [-420, 420, 400], door: [309, 200] },
  arcade: { w: 980, D: 1500, y: 250, lamp: '#ff5a48', li: 0.6, hole: [-420, 420, 380], door: [309, 340] },
  cabine: { w: 130, D: 700, y: 150, out: 175, turn: 32, lamp: '#c9c2bd', li: 0.16, door: [0, -10] },
  cinema: { w: 1040, D: 1650, y: 290, lamp: '#ffc77a', li: 0.85, hole: [-200, 200, 330], door: [0, 360] },
  club: { w: 820, D: 1450, y: 230, lamp: '#ff2a1c', li: 0.45, hole: [-95, 95, 280], door: [0, 300] }
};

if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
  ['900 100px "Big Shoulders Stencil"', '40px VT323', '700 40px "Space Mono"', '700 40px "Space Grotesk"'].forEach(function (f) { document.fonts.load(f); });
}

/* ---------- Fabrique ---------- */
export function makeLieu(THREE, id, opt) {
  // (la version de Three.js embarquée est réduite : pas de Group, on regroupe dans des Scene)
  var g = new THREE.Scene(), redraws = [], aniso = opt.aniso || 1, onUpdate = opt.onUpdate || function () {};
  var LAMP = opt.lampI || 1.4e6, imgs = {};
  function img(n) {
    if (imgs[n]) return imgs[n];
    var im = new Image();
    im.onload = function () { redrawAll(); };
    im.src = n.indexOf('/') >= 0 ? n : 'assets/oeuvres/' + n + '.jpg';   // une œuvre (« 015 ») ou un fichier du site
    return (imgs[n] = im);
  }
  function redrawAll() { redraws.forEach(function (f) { f(); }); onUpdate(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(redrawAll);

  // texture dessinée au canvas, redessinée quand les polices ou les images arrivent
  function ctex(w, h, draw, alpha) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'), t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
    function paint() { x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; }
    paint(); redraws.push(paint);
    t.userData = { alpha: !!alpha };
    return t;
  }
  // matériau éclairé de l'intérieur (enseignes, écrans)
  function lit(t, glow, o) {
    o = o || {};
    return new THREE.MeshStandardMaterial(Object.assign({
      map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: glow,
      roughness: 0.35, metalness: 0, transparent: !!t.userData.alpha, alphaTest: t.userData.alpha ? 0.02 : 0
    }, o));
  }
  function std(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.7, metalness: 0.1 }, o || {})); }
  function glow(color, i) { return new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: i || 2, roughness: 0.4 }); }
  // boîte : centre en x et z, posée sur y ; p = conteneur (par défaut le lieu)
  function box(w, h, d, x, y, z, mat, p) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z); (p || g).add(m); return m;
  }
  // panneau vertical tourné vers +z
  function plane(w, h, x, y, z, mat, p) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y + h / 2, z); (p || g).add(m); return m;
  }
  function cyl(rt, rb, h, x, y, z, mat, seg, p) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), mat);
    m.position.set(x, y + h / 2, z); (p || g).add(m); return m;
  }
  // sous-ensemble posé en (x, y, z), tourné de ry autour de la verticale
  function node(x, y, z, ry) { var s = new THREE.Scene(); s.position.set(x, y, z); s.rotation.y = ry || 0; g.add(s); return s; }
  // salle derrière l'ouverture : sol, plafond, fond et murs latéraux tournés vers l'intérieur
  function shell(x0, x1, y0, y1, d, m) {
    var w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, P;
    P = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m.back); P.position.set(cx, cy, -d); g.add(P);
    P = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m.floor); P.rotation.x = -Math.PI / 2; P.position.set(cx, y0, -d / 2); g.add(P);
    P = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m.ceil); P.rotation.x = Math.PI / 2; P.position.set(cx, y1, -d / 2); g.add(P);
    P = new THREE.Mesh(new THREE.PlaneGeometry(d, h), m.side || m.back); P.rotation.y = Math.PI / 2; P.position.set(x0, cy, -d / 2); g.add(P);
    P = new THREE.Mesh(new THREE.PlaneGeometry(d, h), m.side || m.back); P.rotation.y = -Math.PI / 2; P.position.set(x1, cy, -d / 2); g.add(P);
  }
  // lampe de la salle : portée limitée, pour ne pas éclairer toute la rue
  function light(col, f, x, y, z, dist) { var L = new THREE.PointLight(col, LAMP * f, dist || 0, 2); L.position.set(x, y, z); g.add(L); return L; }
  // vitre : verre légèrement teinté, reflet en biais et saleté (texture propre à chaque vitre si on veut y écrire)
  function glassTex(seed, extra) {
    return ctex(512, 512, function (x, w, h) {
      x.fillStyle = 'rgba(140,165,185,0.10)'; x.fillRect(0, 0, w, h);
      glassStreak(x, w, h); grime(x, w, h, seed, 0.1);
      if (extra) extra(x, w, h);
    }, true);
  }
  var gDefault = null;
  function glass(w, h, x, y, z, t, p) {
    t = t || gDefault || (gDefault = glassTex(3));
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({
      map: t, transparent: true, depthWrite: false, roughness: 0.05, metalness: 0.4, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25
    }));
    m.position.set(x, y + h / 2, z); m.renderOrder = 2; (p || g).add(m); return m;
  }
  // tableau encadré (cadre en relief, passe-partout, image), face à +z
  function frame(n, w, h, x, y, z, p, filter) {
    box(w, h, 5, x, y, z + 2.5, std('#111', { roughness: 0.5 }), p);
    plane(w - 10, h - 10, x, y + 5, z + 5.1, std('#f3f1ea', { roughness: 0.9 }), p);
    var t = ctex(256, Math.round(256 * (h - 50) / (w - 50)), function (x2, cw, ch) { cover(x2, img(n), 0, 0, cw, ch, filter || 'contrast(1.05)'); });
    plane(w - 50, h - 50, x, y + 25, z + 5.2, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.12 }), p);
  }

  var B = BUILD[id];
  if (B) B({ THREE: THREE, g: g, ctex: ctex, lit: lit, std: std, glow: glow, box: box, plane: plane, cyl: cyl, node: node, shell: shell,
    light: light, glass: glass, glassTex: glassTex, frame: frame, img: img, tube: tube, sagPts: sagPts });
  return g;

  // tube le long d'une suite de points (cordon, fil du combiné) : petits cylindres bout à bout
  function tube(pts, r, mat) {
    var up = new THREE.Vector3(0, 1, 0);
    for (var i = 0; i < pts.length - 1; i++) {
      var a = new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]), b = new THREE.Vector3(pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
      var d = b.clone().sub(a), len = d.length();
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len + r, 8), mat);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(up, d.normalize());
      g.add(m);
    }
  }
  // courbe en chaînette entre deux points (n segments, flèche « sag »)
  function sagPts(a, b, sag, n) {
    var out = [];
    for (var i = 0; i <= n; i++) { var t = i / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    return out;
  }
}

/* ---------- Outils de dessin ---------- */
function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function fit(x, txt, font, maxW, size) {
  do { x.font = font.replace('#', size); size -= 2; } while (x.measureText(txt).width > maxW && size > 8);
}
function cover(x, im, dx, dy, dw, dh, filter) {
  if (!im || !im.complete || !im.naturalWidth) { x.fillStyle = '#2a2a2a'; x.fillRect(dx, dy, dw, dh); return; }
  var s = Math.max(dw / im.naturalWidth, dh / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
  x.save(); x.beginPath(); x.rect(dx, dy, dw, dh); x.clip();
  if (filter) x.filter = filter;
  x.drawImage(im, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h);
  x.restore();
}
function neon(x, txt, cx, cy, font, color, blur) {
  x.save(); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = color; x.lineJoin = 'round';
  [blur * 1.6, blur * 0.8].forEach(function (b) { x.shadowBlur = b; x.fillStyle = color; x.fillText(txt, cx, cy); });
  x.shadowBlur = blur * 0.3; x.fillStyle = '#fff2ee'; x.globalAlpha = 0.85; x.fillText(txt, cx, cy);
  x.restore();
}
function grime(x, w, h, seed, a) { // poussière et traînées sur une vitre ou un panneau
  var r = rng(seed); x.save();
  for (var i = 0; i < 40; i++) { x.globalAlpha = a * r(); x.fillStyle = r() < 0.5 ? '#000' : '#fff'; x.fillRect(r() * w, r() * h, 1 + r() * 3, 2 + r() * 30); }
  x.restore();
}
function glassStreak(x, w, h) { // reflet en biais sur une vitrine
  x.save(); x.globalCompositeOperation = 'screen';
  var g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0.0, 'rgba(255,255,255,0)'); g.addColorStop(0.32, 'rgba(255,255,255,0)'); g.addColorStop(0.36, 'rgba(190,205,220,0.16)');
  g.addColorStop(0.42, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(0.57, 'rgba(190,205,220,0.1)'); g.addColorStop(0.6, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h); x.restore();
}
function pixelText(x, txt, cx, cy, w, h, color, glow) { // texte écrit en tout petit puis agrandi sans lissage
  var t = document.createElement('canvas'); t.width = Math.max(8, txt.length * 9); t.height = 14;
  var tx = t.getContext('2d'); tx.fillStyle = color; tx.font = '14px ' + VT; tx.textAlign = 'center'; tx.textBaseline = 'middle'; tx.fillText(txt, t.width / 2, 8);
  x.save(); x.imageSmoothingEnabled = false;
  if (glow) { x.shadowColor = color; x.shadowBlur = glow; }
  x.drawImage(t, cx - w / 2, cy - h / 2, w, h); x.restore();
}

/* ======================================================================
 * Les lieux
 * ==================================================================== */
var BUILD = {

  /* ---------- GALERIE D'ART : devanture acier noir, vitrine sur une salle blanche aux murs accrochés ---------- */
  galerie: function (k) {
    var THREE = k.THREE, T = 400, D = 560;
    var steel = k.std('#141516', { roughness: 0.35, metalness: 0.7 });
    // --- la salle
    var wallT = k.ctex(512, 256, function (x, w, h) {
      var gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f7f5ef'); gr.addColorStop(1, '#e3e0d7');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.fillStyle = '#d6d2c8'; x.fillRect(0, h - 6, w, 6);                     // plinthe
    });
    var floorT = k.ctex(512, 512, function (x, w, h) {                         // béton ciré
      x.fillStyle = '#8f8c86'; x.fillRect(0, 0, w, h);
      var r = rng(4); for (var i = 0; i < 900; i++) { x.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + r() * 0.06 + ')'; x.fillRect(r() * w, r() * h, 2 + r() * 14, 2 + r() * 14); }
      x.strokeStyle = 'rgba(0,0,0,0.12)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, h * 0.5); x.lineTo(w, h * 0.5); x.moveTo(w * 0.5, 0); x.lineTo(w * 0.5, h); x.stroke();
    });
    var wall = new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.95 });
    k.shell(-420, 420, 0, T, D, { back: wall, side: wall, floor: new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.3, metalness: 0.1 }), ceil: k.std('#efede7', { roughness: 1 }) });
    // rails de spots au plafond
    var dark = k.std('#161616', { roughness: 0.5, metalness: 0.5 });
    [-170, -400].forEach(function (z) {
      k.box(780, 4, 5, 0, T - 6, z, dark);
      [-260, 0, 260].forEach(function (xx) {
        var sp = k.cyl(7, 9, 20, xx, T - 30, z + 8, dark, 10); sp.rotation.x = 0.6;
        k.cyl(6, 6, 1, xx, T - 34, z + 18, k.glow('#fff4dc', 3), 10).rotation.x = 0.6;
      });
    });
    // œuvres : trois au fond, une sur chaque mur latéral
    k.frame('015', 170, 220, -250, 150, -D, null);
    k.frame('004', 230, 290, 0, 120, -D, null);
    k.frame('022', 170, 220, 250, 150, -D, null);
    k.frame('020', 160, 200, 0, 140, 0, k.node(-420, 0, -330, Math.PI / 2));
    k.frame('009', 160, 200, 0, 140, 0, k.node(420, 0, -330, -Math.PI / 2));
    // cartels
    [-150, 135].forEach(function (cx) { k.box(16, 10, 1, cx, 160, -D + 1, k.std('#fff')); });
    // socle blanc et sculpture, banc en bois
    var white = k.std('#eeece6', { roughness: 0.9 });
    k.box(70, 100, 70, -150, 0, -250, white);
    var sc = new THREE.Mesh(new THREE.TorusGeometry(22, 8, 10, 24), k.std('#1a1a1a', { roughness: 0.25, metalness: 0.6 }));
    sc.position.set(-150, 132, -250); sc.rotation.y = 0.6; k.g.add(sc);
    var wood = k.std('#6b4a30', { roughness: 0.6 });
    k.box(190, 8, 46, 140, 42, -230, wood); k.box(8, 42, 40, 60, 0, -230, dark); k.box(8, 42, 40, 220, 0, -230, dark);
    k.light('#fff0d8', 0.16, 0, T - 50, -280, 1500);
    // --- la devanture
    k.box(840, 46, 26, 0, 0, -7, steel);                                         // soubassement
    k.box(840, 4, 30, 0, 46, -5, k.std('#2a2b2d', { metalness: 0.8, roughness: 0.3 }));
    [-415, 415].forEach(function (xx) { k.box(10, T, 22, xx, 0, -12, steel); }); // dormants
    k.box(840, 12, 22, 0, 330, -12, steel);                                     // imposte
    k.box(840, 10, 22, 0, T - 10, -12, steel);
    k.box(14, 330, 22, 200, 0, -12, steel);                                     // meneau entre vitrine et porte
    var winT = k.glassTex(11, function (x, w, h) {                               // lettrage vinyle sur la vitre
      x.fillStyle = 'rgba(245,242,235,0.9)'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      x.font = '700 22px ' + MONO; x.letterSpacing = '5px'; x.fillText('EVAN ART POINT', 30, h - 64);
      x.font = '400 15px ' + MONO; x.fillText('EXPOSITION EN COURS', 30, h - 36); x.letterSpacing = '0px';
    });
    k.glass(605, 280, -107, 50, -14, winT);
    k.glass(830, 58, 0, 342, -14);
    // porte en retrait (on entre en reculant d'un pas sous l'imposte)
    k.box(8, 330, 50, 207, 0, -39, steel); k.box(8, 330, 50, 411, 0, -39, steel);
    k.glass(196, 320, 309, 4, -62);
    k.box(204, 10, 8, 309, 324, -62, steel); k.box(6, 320, 8, 210, 4, -62, steel); k.box(6, 320, 8, 408, 4, -62, steel);
    k.box(5, 110, 5, 390, 105, -56, k.std('#cfccc4', { metalness: 0.95, roughness: 0.2 }));
    // piliers en saillie, bandeau d'enseigne, corniche
    [-445, 445].forEach(function (xx) {
      k.box(50, T + 4, 28, xx, 0, 8, steel);
      k.box(58, 14, 34, xx, 0, 8, k.std('#0b0b0b'));
    });
    // bandeau d'enseigne : le tampon EVAN ART POINT en caisson lumineux au centre, texte discret de part et d'autre
    var band = k.ctex(1024, 144, function (x, w, h) {
      x.fillStyle = '#0c0c0d'; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(244,241,234,0.85)'; x.textBaseline = 'middle'; x.font = '700 22px ' + MONO; x.letterSpacing = '6px';
      x.textAlign = 'left'; x.fillText('ARCHIVES · 2025', 40, h / 2);
      x.textAlign = 'right'; x.fillText('ENTRÉE LIBRE', w - 40, h / 2); x.letterSpacing = '0px';
    });
    k.box(980, 140, 34, 0, T + 4, 14, k.std('#0c0c0d', { roughness: 0.5 }));
    k.plane(960, 136, 0, T + 6, 31.2, k.lit(band, 0.9));
    var stamp = k.ctex(1200, 704, function (x, w, h) {
      var im = k.img('assets/marque/Tampon_EAP_Archives.svg');
      if (im.complete && im.naturalWidth) x.drawImage(im, 0, 0, w, h); else { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
    });
    // caisson en saillie (cadre acier), face lumineuse : le blanc du tampon s'éclaire, les bandes noires restent sombres
    k.box(246, 156, 22, 0, T - 4, 42, steel);
    k.plane(230, 135, 0, T + 6, 53.2, k.lit(stamp, 1.15, { roughness: 0.3 }));
    k.box(1010, 10, 48, 0, T + 144, 18, steel); k.box(990, 8, 40, 0, T + 154, 14, steel);
    // appliques au-dessus de l'enseigne, tournées vers le caisson
    [-320, 320].forEach(function (xx) {
      k.box(8, 8, 56, xx, T + 164, 40, steel);
      k.box(30, 14, 26, xx, T + 156, 66, k.glow('#ffe9c0', 1.4));
    });
  },

  /* ---------- SALLE D'ARCADE : bornes en volume sous des néons, rideau à moitié baissé ---------- */
  arcade: function (k) {
    var THREE = k.THREE, T = 380, D = 640;
    // --- la salle
    var wallT = k.ctex(512, 256, function (x, w, h) {
      x.fillStyle = '#0d0a12'; x.fillRect(0, 0, w, h);
      var r = rng(8); for (var i = 0; i < 120; i++) { x.fillStyle = ['rgba(200,32,28,0.25)', 'rgba(43,208,200,0.2)', 'rgba(255,176,0,0.18)'][i % 3]; x.fillRect(r() * w, r() * h, 2, 2); }
      x.fillStyle = 'rgba(200,32,28,0.5)'; x.fillRect(0, h * 0.62, w, 4); x.fillStyle = 'rgba(43,208,200,0.4)'; x.fillRect(0, h * 0.62 + 8, w, 2);
    });
    var carpet = k.ctex(512, 512, function (x, w, h) {                         // moquette « cosmique »
      x.fillStyle = '#120b1a'; x.fillRect(0, 0, w, h);
      var r = rng(5), cols = ['#5a1440', '#14505a', '#5a4a10', '#3a1a6a'];
      for (var i = 0; i < 420; i++) {
        x.fillStyle = cols[i % 4]; var px = r() * w, py = r() * h;
        if (i % 5 === 0) { x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill(); } else x.fillRect(px, py, 10, 4);
      }
    });
    var wall = new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.8 });
    k.shell(-420, 420, 0, T, D, { back: wall, side: wall, floor: new THREE.MeshStandardMaterial({ map: carpet, roughness: 1 }), ceil: k.std('#060508', { roughness: 1 }) });
    // néons au plafond
    k.box(780, 3, 4, 0, T - 14, -120, k.glow('#ff3a2c', 3)); k.box(780, 3, 4, 0, T - 14, -420, k.glow('#2bd0c8', 2.5));
    // écrans de jeu (trois motifs)
    var cols = ['#c8201c', '#2bd0c8', '#e8e4da', '#ffb000'];
    var screens = [0, 1, 2].map(function (s) {
      return k.ctex(128, 96, function (x, w, h) {
        var r = rng(30 + s); x.fillStyle = '#04070a'; x.fillRect(0, 0, w, h);
        for (var p = 0; p < 40; p++) { x.fillStyle = cols[(p + s) % 4]; x.fillRect(Math.floor(r() * 30) * 4, Math.floor(r() * 22) * 4, 4, 4); }
        x.fillStyle = cols[s]; x.fillRect(8, h - 12, 30, 4); x.font = '12px ' + VT; x.fillStyle = PAPIER; x.fillText('1UP  00' + (s + 3) + '850', 8, 12);
        x.fillStyle = 'rgba(255,255,255,0.08)'; for (var l = 0; l < h; l += 2) x.fillRect(0, l, w, 1);
      });
    });
    var marquee = cols.map(function (c) { return k.glow(c, 2.2); });
    var bodyM = [k.std('#1a1420', { roughness: 0.5 }), k.std('#2a0d10', { roughness: 0.5 }), k.std('#0f1c20', { roughness: 0.5 })];
    var black = k.std('#0a0a0c', { roughness: 0.4 }), btnR = k.glow('#ff3a2c', 1.5), btnW = k.glow('#e8e4da', 1);
    function cabinet(x, z, ry, i) {
      var p = k.node(x, 0, z, ry);
      k.box(74, 175, 78, 0, 0, 0, bodyM[i % 3], p);                              // caisse
      k.box(78, 30, 6, 0, 175, 38, marquee[i % 4], p);                           // fronton lumineux
      k.box(74, 30, 82, 0, 175, 0, black, p);
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(60, 46), k.lit(screens[i % 3], 1.8));
      scr.position.set(0, 138, 40.5); scr.rotation.x = -0.18; p.add(scr);
      var pan = k.box(80, 8, 36, 0, 98, 50, black, p); pan.rotation.x = 0.25;      // pupitre
      k.cyl(2, 2, 14, -18, 104, 52, black, 6, p);                                  // manette
      [6, 18, 30].forEach(function (bx, j) { k.cyl(3.5, 3.5, 3, bx, 104, 50, j ? btnW : btnR, 8, p); });
      k.box(22, 14, 1, 0, 45, 39.6, k.glow('#ff3a2c', 1.2), p);                    // monnayeur
    }
    [-300, -150, 0, 150, 300].forEach(function (x, i) { cabinet(x, -D + 46, 0, i); });
    cabinet(-372, -220, Math.PI / 2, 5); cabinet(-372, -340, Math.PI / 2, 6);
    cabinet(372, -260, -Math.PI / 2, 7);
    k.light('#ff6a7a', 0.3, 0, T - 60, -300, 1300);
    k.light('#3ad8ff', 0.12, 0, 150, -D + 160, 700);
    // --- la devanture
    var paint = k.std('#141016', { roughness: 0.6 });
    k.box(840, 26, 24, 0, 0, -6, paint);                                        // soubassement
    [-415, 415].forEach(function (xx) { k.box(10, T, 20, xx, 0, -12, paint); });
    k.box(14, 290, 20, 200, 0, -12, paint);
    k.glass(605, 264, -107, 26, -14);
    // néon rouge autour de la vitrine
    var neonMat = k.glow('#ff2a1c', 3);
    k.box(612, 4, 4, -107, 24, 2, neonMat); k.box(4, 268, 4, -410, 24, 2, neonMat); k.box(4, 268, 4, 196, 24, 2, neonMat);
    // porte vitrée en retrait : « OUVERT » en pixels, autocollants
    var doorT = k.glassTex(19, function (x, w, h) {
      pixelText(x, 'OUVERT', w / 2, 120, 380, 100, '#ff3a2c', 18);
      pixelText(x, 'INSERT COIN', w / 2, 210, 360, 40, '#e8e4da', 8);
      [['EAP', PAPIER, '#111', 60, 330], ['ACAB', RED, PAPIER, 290, 380], ['25¢', '#ffb000', '#111', 120, 430]].forEach(function (s) {
        x.save(); x.translate(s[3], s[4]); x.rotate((s[3] % 7 - 3) * 0.05); x.fillStyle = s[1]; x.fillRect(0, 0, 110, 46);
        x.fillStyle = s[2]; x.font = '700 28px ' + MONO; x.textAlign = 'center'; x.fillText(s[0], 55, 32); x.restore();
      });
    });
    k.box(8, 290, 46, 207, 0, -37, paint); k.box(8, 290, 46, 411, 0, -37, paint);
    k.glass(196, 286, 309, 0, -58, doorT);
    k.box(204, 8, 8, 309, 286, -58, paint);
    // rideau métallique à moitié baissé, tagué (vraies lames en relief)
    var shutter = k.ctex(512, 256, function (x, w, h) {
      for (var y = 0; y < h; y += 16) { var gr = x.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#5b5e60'); gr.addColorStop(0.5, '#8b8e8f'); gr.addColorStop(1, '#2d3032'); x.fillStyle = gr; x.fillRect(0, y, w, 16); }
      x.save(); x.translate(w * 0.32, h * 0.55); x.rotate(-0.08);
      x.font = '900 150px ' + STENCIL; x.fillStyle = 'rgba(200,32,28,0.85)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('AGIA', 0, 0);
      x.restore();
      x.font = '700 40px ' + MONO; x.fillStyle = 'rgba(15,15,15,0.8)'; x.fillText('ACAB', w * 0.68, h * 0.4);
      grime(x, w, h, 21, 0.25);
      x.fillStyle = '#1e2021'; x.fillRect(0, h - 12, w, 12);
    });
    var sm = new THREE.MeshStandardMaterial({ map: shutter, roughness: 0.45, metalness: 0.55 });
    k.box(836, 92, 5, 0, T - 92, -3, sm);
    for (var yy = T - 88; yy < T; yy += 9) k.box(836, 2, 2, 0, yy, 0, sm);   // nervures du rideau
    k.box(860, 40, 46, 0, T, 6, k.std('#2a2c2e', { metalness: 0.6, roughness: 0.4 }));   // coffre du rideau
    // piliers et bandeau d'enseigne : ARCADE en néon pixel
    [-445, 445].forEach(function (xx) { k.box(50, T + 40, 26, xx, 0, 8, paint); k.box(4, T + 30, 4, xx + (xx < 0 ? 27 : -27), 0, 22, k.glow('#2bd0c8', 2)); });
    var sign = k.ctex(1024, 128, function (x, w, h) {
      x.fillStyle = '#060507'; x.fillRect(0, 0, w, h);
      pixelText(x, 'ARCADE', 330, h / 2, 560, 104, '#ff3a2c', 26);
      pixelText(x, '★ PREMIERE LIGNE ★', 810, h / 2 - 16, 330, 34, '#e8e4da', 10);
      pixelText(x, '1 CREDIT = 25¢', 810, h / 2 + 22, 260, 28, '#ffb000', 10);
    });
    k.box(980, 104, 32, 0, T + 40, 14, k.std('#060507'));
    k.plane(940, 100, 0, T + 42, 30.2, k.lit(sign, 1.4));
    k.box(1000, 8, 40, 0, T + 144, 14, paint);
  },

  /* ---------- CABINE TÉLÉPHONIQUE : modèle des rues de Paris (années 90), aux couleurs d'Agia ----------
   * montants en acier sombre, vitres sur les quatre faces coupées par une traverse, soubassement plein,
   * bandeau noir sur le toit avec « TÉLÉPHONE » en néon rouge qui grésille et clignote, publiphone à carte au fond */
  cabine: function (k) {
    var THREE = k.THREE, y0 = 17, H = 236;                // sur le trottoir
    var acier = k.std('#3b3e42', { metalness: 0.75, roughness: 0.38 });
    var sombre = k.std('#24272a', { metalness: 0.5, roughness: 0.55 });
    var NEON = '#ff2a1f';
    k.box(126, 8, 126, 0, y0, 0, k.std('#2a2c2f', { metalness: 0.4, roughness: 0.6 }));
    [[-56, -56], [56, -56], [-56, 56], [56, 56]].forEach(function (p) { k.box(9, H, 9, p[0], y0 + 8, p[1], acier); });
    // soubassement plein sur trois faces (la porte, côté rue, est vitrée jusqu'en bas)
    k.box(104, 44, 3, 0, y0 + 8, -55, sombre); k.box(3, 44, 104, -55, y0 + 8, 0, sombre); k.box(3, 44, 104, 55, y0 + 8, 0, sombre);
    [y0 + 52, y0 + 150, y0 + H + 4].forEach(function (yy) {
      k.box(104, 5, 5, 0, yy - 5, -56, acier); k.box(104, 5, 5, 0, yy - 5, 56, acier);
      k.box(5, 5, 104, -56, yy - 5, 0, acier); k.box(5, 5, 104, 56, yy - 5, 0, acier);
    });
    // vitres salies, un autocollant EAP discret sur la porte
    var glassT = k.ctex(256, 512, function (x, w, h) {
      x.fillStyle = 'rgba(150,150,155,0.13)'; x.fillRect(0, 0, w, h);
      grime(x, w, h, 3, 0.2);
      x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(30, 0, 5, h); x.fillRect(44, 0, 2, h);
    }, true);
    var doorT = k.ctex(256, 512, function (x, w, h) {
      x.fillStyle = 'rgba(150,150,155,0.13)'; x.fillRect(0, 0, w, h);
      grime(x, w, h, 5, 0.22);
      x.fillStyle = PAPIER; x.fillRect(150, 300, 70, 34); x.fillStyle = '#111'; x.font = '700 18px ' + MONO; x.textAlign = 'left'; x.fillText('EAP', 166, 324);
      x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(30, 0, 5, h);
    }, true);
    function pane(t, w, h, x, y, z, ry) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.05, metalness: 0.3, side: THREE.DoubleSide }));
      m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.renderOrder = 2; k.g.add(m);
    }
    pane(glassT, 104, H - 52, 0, y0 + 52, -55, Math.PI); pane(glassT, 104, H - 52, -55, y0 + 52, 0, -Math.PI / 2); pane(glassT, 104, H - 52, 55, y0 + 52, 0, Math.PI / 2);
    pane(doorT, 104, H - 4, 0, y0 + 8, 55, 0);
    k.box(4, 80, 4, 40, y0 + 90, 61, acier); k.box(4, 4, 6, 40, y0 + 92, 58, acier); k.box(4, 4, 6, 40, y0 + 166, 58, acier);
    // bandeau du toit : caisson noir, lettres en tube néon rouge (texture émissive : le noir reste éteint)
    var roofT = k.ctex(512, 140, function (x, w, h) {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '500 64px ' + GROT; x.letterSpacing = '6px';
      x.shadowColor = NEON; x.shadowBlur = 18; x.strokeStyle = NEON; x.lineWidth = 5; x.lineJoin = 'round';
      x.strokeText('TÉLÉPHONE', w / 2, h / 2 + 2);
      x.shadowBlur = 0; x.strokeStyle = '#ffd2cc'; x.lineWidth = 1.6; x.strokeText('TÉLÉPHONE', w / 2, h / 2 + 2);
      x.letterSpacing = '0px';
    });
    var neon = new THREE.MeshStandardMaterial({ color: '#0b0b0c', emissive: '#ffffff', emissiveMap: roofT, emissiveIntensity: 3, roughness: 0.5 });
    var roofTop = k.std('#2e3134', { metalness: 0.7, roughness: 0.45 });
    var roof = new THREE.Mesh(new THREE.BoxGeometry(124, 34, 124), [neon, neon, roofTop, roofTop, neon, neon]);
    roof.position.set(0, y0 + H + 4 + 17, 0); k.g.add(roof);
    k.box(134, 5, 134, 0, y0 + H + 38, 0, roofTop);
    // plafonnier faible, un peu rosé
    var plaf = k.std('#000', { emissive: '#ffb8ae', emissiveIntensity: 1.2 });
    k.box(70, 3, 70, 0, y0 + H - 4, 0, plaf);
    // publiphone à carte, gris anthracite, filet rouge
    var phoneT = k.ctex(256, 384, function (x, w, h) {
      x.fillStyle = '#3a3d41'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#1c1d1f'; x.fillRect(0, 0, w, 40); x.fillStyle = '#c8302a'; x.fillRect(0, 38, w, 3);
      x.fillStyle = '#d9d6cf'; x.font = '700 22px ' + GROT; x.textAlign = 'center'; x.fillText('TÉLÉCARTE', w / 2, 28);
      x.fillStyle = '#7e8c78'; x.fillRect(36, 60, 184, 54);
      x.fillStyle = '#1d2a18'; x.font = '24px ' + VT; x.fillText('INSÉREZ', w / 2, 84); x.fillText('VOTRE CARTE', w / 2, 106);
      for (var i = 0; i < 12; i++) {
        var cx = 78 + (i % 3) * 50, cy = 150 + Math.floor(i / 3) * 40;
        x.fillStyle = '#9a9ea3'; x.fillRect(cx - 18, cy - 14, 36, 28);
        x.fillStyle = '#16181b'; x.font = '700 18px ' + MONO; x.fillText('123456789*0#'[i], cx, cy + 6);
      }
      x.fillStyle = '#16191d'; x.fillRect(64, 318, 128, 8);
    });
    k.box(44, 70, 16, 4, y0 + 104, -46, sombre);
    k.plane(44, 70, 4, y0 + 104, -37.9, k.lit(phoneT, 0.35, { roughness: 0.4 }));
    k.box(8, 6, 10, -24, y0 + 162, -44, sombre);
    k.box(9, 40, 9, -24, y0 + 126, -42, k.std('#101113', { roughness: 0.35 }));
    k.tube([[-24, y0 + 128, -42], [-30, y0 + 108, -38], [-22, y0 + 98, -37], [-10, y0 + 104, -39], [-2, y0 + 118, -40]], 1.6, acier);
    k.box(84, 4, 26, 4, y0 + 96, -40, acier);
    k.box(36, 7, 22, 26, y0 + 100, -42, k.std('#5a1f1b'));
    // néon : allumé la plupart du temps, grésille par moments, s'éteint parfois une demi-seconde
    var etat = 1, prochain = 0, rafale = 0;
    k.g.userData.tick = function (now) {
      if (now < prochain) return false;
      var avant = etat;
      if (rafale > 0) { rafale--; etat = etat ? 0 : 1; prochain = now + 40 + Math.random() * 90; }
      else if (!etat) { etat = 1; prochain = now + 1200 + Math.random() * 3500; }
      else if (Math.random() < 0.35) { etat = 0; prochain = now + 350 + Math.random() * 400; }
      else { rafale = 3 + ((Math.random() * 4) | 0); prochain = now; }
      neon.emissiveIntensity = etat ? 3 : 0.1;
      plaf.emissiveIntensity = etat ? 1.2 : 0.6;
      return etat !== avant;
    };
  },

  /* ---------- CINÉMA : marquise à ampoules, vitrines d'affiches en relief, portes vitrées sur le hall ---------- */
  cinema: function (k) {
    var THREE = k.THREE, T = 330, D = 650;
    var wallM = k.std('#3a0d0c', { roughness: 0.55, metalness: 0.15 }), gold = k.std('#b08a45', { metalness: 0.85, roughness: 0.3 });
    // --- le hall
    var hallW = k.ctex(512, 256, function (x, w, h) {
      var gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5a1a14'); gr.addColorStop(1, '#3a0d0a');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(230,194,122,0.35)'; x.lineWidth = 2;                   // motif art déco
      for (var i = 0; i < w; i += 64) { x.beginPath(); x.moveTo(i, h * 0.55); x.lineTo(i + 32, h * 0.25); x.lineTo(i + 64, h * 0.55); x.stroke(); }
      x.fillStyle = '#b08a45'; x.fillRect(0, h * 0.6, w, 5); x.fillRect(0, h * 0.18, w, 3);
      x.fillStyle = '#240806'; x.fillRect(0, h * 0.62, w, h * 0.38);
    });
    var carpet = k.ctex(512, 512, function (x, w, h) {
      x.fillStyle = '#5a0f0c'; x.fillRect(0, 0, w, h);
      for (var i = 0; i < 64; i++) {
        var cx = (i % 8) * 64 + 32, cy = Math.floor(i / 8) * 64 + 32;
        x.strokeStyle = 'rgba(230,194,122,0.35)'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 18, 0, 7); x.stroke();
        x.fillStyle = 'rgba(20,4,3,0.5)'; x.fillRect(cx - 4, cy - 4, 8, 8);
      }
    });
    var hw = new THREE.MeshStandardMaterial({ map: hallW, roughness: 0.7 });
    k.shell(-200, 200, 0, T, D, { back: hw, side: hw, floor: new THREE.MeshStandardMaterial({ map: carpet, roughness: 1 }), ceil: k.std('#2a0907', { roughness: 0.9 }) });
    // caisse : comptoir en bois sombre, plateau doré, guichet éclairé
    var woodD = k.std('#2a120c', { roughness: 0.5 });
    k.box(220, 105, 64, -40, 0, -500, woodD);
    k.box(228, 6, 72, -40, 105, -500, gold);
    var caisse = k.ctex(256, 64, function (x, w, h) {
      x.fillStyle = '#1a0806'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#e6c27a'; x.font = '700 34px ' + MONO; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CAISSE', w / 2, h / 2 + 2);
    });
    k.box(160, 40, 10, -40, 230, -560, woodD); k.plane(150, 34, -40, 233, -554.8, k.lit(caisse, 1.4));
    k.plane(220, 90, -40, 112, -532, k.std('#ffe6b0', { transparent: true, opacity: 0.18, roughness: 0.05 }));   // vitre du guichet
    // machine à pop-corn
    k.box(56, 80, 46, 135, 0, -520, k.std('#7a0d0b', { roughness: 0.4 }));
    k.box(56, 60, 46, 135, 80, -520, k.std('#ffcf6a', { transparent: true, opacity: 0.55, emissive: '#ffb84a', emissiveIntensity: 1.2 }));
    k.box(60, 14, 50, 135, 140, -520, k.std('#7a0d0b'));
    // affiches encadrées sur les murs du hall
    k.frame('006', 110, 160, 0, 110, 0, k.node(-200, 0, -230, Math.PI / 2), 'grayscale(0.3) contrast(1.2)');
    k.frame('017', 110, 160, 0, 110, 0, k.node(200, 0, -300, -Math.PI / 2), 'grayscale(0.3) contrast(1.2)');
    // lustre
    var ch = k.glow('#ffd9a0', 2.4);
    k.cyl(1, 1, 40, 0, T - 40, -300, gold, 6);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(34, 2, 6, 24), gold); ring.rotation.x = Math.PI / 2; ring.position.set(0, T - 46, -300); k.g.add(ring);
    for (var a = 0; a < 8; a++) { var bl = new THREE.Mesh(new THREE.SphereGeometry(5, 8, 6), ch); bl.position.set(Math.cos(a * 0.785) * 34, T - 40, -300 + Math.sin(a * 0.785) * 34); k.g.add(bl); }
    k.light('#ffc98a', 0.4, 0, T - 70, -300, 1100);
    // --- la façade : parement bordeaux autour de l'entrée, pilastres dorés
    k.box(320, 470, 18, -360, 0, 9, wallM); k.box(320, 470, 18, 360, 0, 9, wallM); k.box(400, 140, 18, 0, T, 9, wallM);
    [-510, -214, 214, 510].forEach(function (xx) { k.box(26, 360, 30, xx, 0, 15, gold); k.box(34, 14, 36, xx, 0, 15, gold); k.box(34, 14, 36, xx, 346, 15, gold); });
    // portes battantes vitrées, en retrait sous le bandeau
    [-150, -52, 52, 150].forEach(function (xx, i) {
      k.glass(90, 262, xx, 4, -40);
      k.box(98, 8, 8, xx, 262, -40, gold); k.box(98, 6, 8, xx, 2, -40, gold);
      k.box(5, 266, 8, xx - 47, 2, -40, gold); k.box(5, 266, 8, xx + 47, 2, -40, gold);
      k.box(60, 5, 6, xx, 120, -34, gold);                                       // barre de poussée
    });
    var ent = k.glassTex(27, function (x, w, h) {
      x.fillStyle = 'rgba(230,194,122,0.95)'; x.font = '900 150px ' + STENCIL; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ENTRÉE', w / 2, h / 2 + 6);
    });
    k.glass(390, 58, 0, 270, -40, ent);
    k.box(400, 8, 12, 0, T - 4, -40, gold);
    // vitrines à affiches en relief : caisson doré, affiche en retrait, vitre devant, réglette lumineuse
    [['002', 'CONFUSION', -370], ['011', 'RÉSONNANCE', 370]].forEach(function (a, i) {
      var post = k.ctex(256, 384, function (x, w, h) {
        x.fillStyle = '#0d0c0b'; x.fillRect(0, 0, w, h);
        cover(x, k.img(a[0]), 14, 14, w - 28, h * 0.66, 'grayscale(0.4) contrast(1.2)');
        x.fillStyle = RED; x.fillRect(14, h * 0.7, w - 28, 6);
        x.fillStyle = PAPIER; x.textAlign = 'center'; fit(x, a[1], '900 #px ' + STENCIL, w - 40, 64); x.fillText(a[1], w / 2, h * 0.84);
        x.font = '700 15px ' + MONO; x.fillStyle = '#e6c27a'; x.fillText(i ? 'DÉFILÉ · CE SOIR' : 'ARCHIVES · 2025', w / 2, h * 0.94);
      });
      k.box(210, 310, 8, a[2], 35, 22, k.std('#140605'));                         // fond du caisson
      k.plane(176, 264, a[2], 58, 26.2, k.lit(post, 0.9, { roughness: 0.6 }));
      k.box(210, 14, 22, a[2], 35, 35, gold); k.box(210, 14, 22, a[2], 331, 35, gold);
      k.box(14, 310, 22, a[2] - 98, 35, 35, gold); k.box(14, 310, 22, a[2] + 98, 35, 35, gold);
      k.box(180, 3, 3, a[2], 326, 40, k.glow('#fff1d0', 2.5));
      k.glass(182, 282, a[2], 49, 45);
    });
    // marquise : boîte en saillie, face avant lumineuse, ampoules en dessous
    var marq = k.ctex(1024, 128, function (x, w, h) {
      x.fillStyle = '#f3ecd8'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#121010'; x.textAlign = 'center'; x.textBaseline = 'middle';
      fit(x, 'SÉANCE UNIQUE  ·  DÉFILÉ RÉSONNANCE  ·  CE SOIR', '900 #px ' + STENCIL, w - 120, 70); x.fillText('SÉANCE UNIQUE  ·  DÉFILÉ RÉSONNANCE  ·  CE SOIR', w / 2, h / 2 + 3);
      x.fillStyle = '#121010'; x.fillRect(0, 0, w, 6); x.fillRect(0, h - 6, w, 6);
    });
    var marqFront = k.lit(marq, 0.7), marqBody = k.std('#2a0907', { metalness: 0.3, roughness: 0.4 });
    var mq = new THREE.Mesh(new THREE.BoxGeometry(1080, 100, 190), [marqBody, marqBody, marqBody, marqBody, marqFront, marqBody]);
    mq.position.set(0, 370 + 50, 18 + 95); k.g.add(mq);
    k.box(1090, 8, 200, 0, 470, 113, gold); k.box(1090, 8, 200, 0, 362, 113, gold);
    // tirants de la marquise
    [-420, 420].forEach(function (xx) { k.tube([[xx, 470, 200], [xx, 640, 18]], 2, gold); });
    var bulbG = new THREE.SphereGeometry(4.5, 8, 6), bulbM = k.glow('#ffd08a', 3);
    var pos = [];
    for (var xx = -520; xx <= 520; xx += 40) { pos.push([xx, 358, 40], [xx, 358, 112], [xx, 358, 200], [xx, 474, 209]); }
    var bulbs = new THREE.InstancedMesh(bulbG, bulbM, pos.length), m4 = new THREE.Matrix4();
    pos.forEach(function (p, i) { m4.makeTranslation(p[0], p[1], p[2]); bulbs.setMatrixAt(i, m4); });
    bulbs.instanceMatrix.needsUpdate = true; k.g.add(bulbs);
    // lettres CINÉMA dressées sur la marquise
    var letters = k.ctex(1024, 192, function (x, w, h) {
      neon(x, 'CINÉMA', w / 2, h / 2 + 8, '900 170px ' + STENCIL, '#ff3a2c', 26);
    }, true);
    k.box(720, 8, 30, 0, 478, 120, gold);
    k.plane(760, 142, 0, 486, 124, k.lit(letters, 1.6, { side: THREE.DoubleSide, depthWrite: false }));
  },

  /* ---------- BOÎTE DE NUIT : porte rouge ouverte sur un couloir rouge, néon, cordon de velours ---------- */
  club: function (k) {
    var THREE = k.THREE, T = 280, D = 460;
    // --- le couloir
    var velvet = k.ctex(256, 256, function (x, w, h) {                         // rideau de velours (plis)
      for (var i = 0; i < w; i++) { var v = 0.5 + 0.5 * Math.sin(i / w * Math.PI * 14) * Math.sin(i / w * Math.PI * 3 + 1); x.fillStyle = 'rgb(' + Math.round(70 + v * 90) + ',' + Math.round(6 + v * 8) + ',' + Math.round(10 + v * 8) + ')'; x.fillRect(i, 0, 1, h); }
      var gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
    });
    var corW = k.ctex(256, 256, function (x, w, h) {
      x.fillStyle = '#1a0405'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#2a0809'; for (var i = 0; i < w; i += 32) x.fillRect(i, 0, 16, h);   // tenture à bandes
      x.fillStyle = '#0a0202'; x.fillRect(0, h * 0.8, w, h * 0.2);
    });
    var tiles = k.ctex(256, 256, function (x, w, h) {
      for (var i = 0; i < 8; i++) for (var j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#0c0c0c' : '#8a8580'; x.fillRect(i * 32, j * 32, 32, 32); }
    });
    var cw = new THREE.MeshStandardMaterial({ map: corW, roughness: 0.9 });
    k.shell(-95, 95, 0, T, D, { back: new THREE.MeshStandardMaterial({ map: velvet, roughness: 1, emissive: '#ff2030', emissiveMap: velvet, emissiveIntensity: 0.7 }), side: cw,
      floor: new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.25, metalness: 0.2 }), ceil: k.std('#080202') });
    k.box(4, 3, D - 20, -90, T - 10, -D / 2, k.glow('#ff2a1c', 3)); k.box(4, 3, D - 20, 90, T - 10, -D / 2, k.glow('#ff2a1c', 3));
    // flèche néon « SOUS-SOL » sur le mur de droite, près du rideau
    var arrow = k.ctex(512, 128, function (x, w, h) { neon(x, 'SOUS-SOL ↓', w / 2, h / 2, '900 86px ' + STENCIL, '#ff3a2c', 18); }, true);
    var ar = new THREE.Mesh(new THREE.PlaneGeometry(140, 35), k.lit(arrow, 2, { depthWrite: false })); ar.rotation.y = -Math.PI / 2; ar.position.set(93, 190, -330); k.g.add(ar);
    k.light('#ff3a4a', 0.45, 0, T - 40, -300, 800);
    // --- la façade : parement noir peint autour du porche
    var paint = k.ctex(512, 300, function (x, w, h) {
      x.fillStyle = '#0d0c0d'; x.fillRect(0, 0, w, h);
      grime(x, w, h, 31, 0.18);
      x.font = '700 40px ' + MONO; x.fillStyle = 'rgba(232,228,218,0.22)'; x.fillText('SOUS-SOL', w - 230, h - 40);
    });
    var pm = k.std('#0d0c0d', { map: paint, roughness: 0.9 });
    k.box(315, 470, 16, -252.5, 0, 8, pm); k.box(315, 470, 16, 252.5, 0, 8, pm); k.box(190, 190, 16, 0, T, 8, pm);
    // encadrement en acier, marche
    var steel = k.std('#1a1a1c', { metalness: 0.7, roughness: 0.35 });
    k.box(16, T + 14, 30, -103, 0, 12, steel); k.box(16, T + 14, 30, 103, 0, 12, steel); k.box(222, 14, 30, 0, T, 12, steel);
    k.box(190, 12, 30, 0, 0, 10, k.std('#2a2a2a', { roughness: 0.8 }));
    // la porte rouge laquée, ouverte vers l'intérieur
    var doorT = k.ctex(256, 512, function (x, w, h) {
      var gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#5a0d0b'); gr.addColorStop(0.5, '#9a1814'); gr.addColorStop(1, '#4a0a09');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 6; x.strokeRect(24, 24, w - 48, h * 0.42); x.strokeRect(24, h * 0.5, w - 48, h * 0.45);
      x.fillStyle = '#111'; x.fillRect(w / 2 - 40, 80, 80, 50);
      x.strokeStyle = '#6d6a64'; x.lineWidth = 3; for (var i = 0; i < 5; i++) { x.beginPath(); x.moveTo(w / 2 - 40 + i * 20, 80); x.lineTo(w / 2 - 40 + i * 20, 130); x.stroke(); }
      x.fillStyle = '#c9a65a'; x.beginPath(); x.arc(w - 50, h * 0.55, 10, 0, 7); x.fill();
    });
    var hinge = k.node(92, 0, -8, -(Math.PI / 2 - 0.22));      // gonds à droite : la porte est rabattue contre le mur
    k.box(176, 268, 6, -88, 2, 0, new THREE.MeshStandardMaterial({ map: doorT, roughness: 0.25, metalness: 0.1 }), hinge);
    // lampe rouge au-dessus de la porte
    k.box(60, 22, 24, 0, T + 20, 24, k.glow('#ff1a10', 3));
    // néon LA BOÎTE
    var sign = k.ctex(1024, 220, function (x, w, h) {
      neon(x, 'LA BOÎTE', w / 2, h * 0.44, '900 150px ' + STENCIL, '#ff2a1c', 30);
      x.font = '700 30px ' + MONO; x.fillStyle = '#e8e4da'; x.textAlign = 'center'; x.shadowColor = '#fff'; x.shadowBlur = 8;
      x.fillText('23H — 6H  ·  RADIO SOUS-SOL', w / 2, h * 0.88);
    }, true);
    k.box(640, 150, 6, 0, T + 50, 18, k.std('#050505'));                         // plaque derrière le néon
    k.plane(620, 134, 0, T + 58, 30, k.lit(sign, 2.4, { depthWrite: false }));
    // flyers collés à gauche de la porte
    var fly = k.ctex(512, 400, function (x, w, h) {
      var r = rng(17), list = [['EXCLU 01', RED], ['EXCLU 02', PAPIER], ['LA BOÎTE', '#d9c94a'], ['EXCLU 03', PAPIER], ['88.6 FM', RED], ['EXCLU 04', '#d9c94a']];
      list.forEach(function (f, i) {
        var fx = (i % 3) * 165 + 10 + r() * 10, fy = Math.floor(i / 3) * 195 + 10 + r() * 10;
        x.save(); x.translate(fx + 75, fy + 90); x.rotate((r() - 0.5) * 0.12);
        x.fillStyle = f[1]; x.fillRect(-75, -90, 150, 180);
        x.fillStyle = f[1] === RED ? PAPIER : '#111'; x.textAlign = 'center';
        fit(x, f[0], '900 #px ' + STENCIL, 130, 48); x.fillText(f[0], 0, 20);
        x.font = '700 12px ' + MONO; x.fillText('BIENTÔT', 0, 60);
        x.fillStyle = 'rgba(0,0,0,0.18)'; for (var l = -90; l < 90; l += 4) x.fillRect(-75, l, 150, 1);
        x.restore();
      });
      grime(x, w, h, 9, 0.2);
    }, true);
    k.plane(300, 234, -265, 30, 16.5, k.lit(fly, 0.35, { roughness: 0.9 }));
    // interphone
    k.box(26, 40, 8, 150, 130, 20, k.std('#8a8d90', { metalness: 0.8, roughness: 0.3 }));
    // cordon de velours entre deux poteaux laiton
    var brass = k.std('#c9a65a', { metalness: 0.9, roughness: 0.25 });
    [-150, 150].forEach(function (xx) {
      k.cyl(22, 22, 4, xx, 17, 120, brass, 16);
      k.cyl(3.5, 3.5, 96, xx, 21, 120, brass, 10);
      var ball = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8), brass); ball.position.set(xx, 121, 120); k.g.add(ball);
    });
    k.tube(k.sagPts([-150, 112, 120], [150, 112, 120], 30, 12), 3, k.std('#8a0d0b', { roughness: 0.9, emissive: '#3a0504', emissiveIntensity: 1 }));
  }
};
