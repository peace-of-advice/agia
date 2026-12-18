/* Agia — maquette TV : les 5 lieux de la rue 3D (un par onglet du site).
 * Au lieu d'affiches collées au mur, chaque arrêt de la caméra est un vrai lieu au rez-de-chaussée :
 * une galerie d'art, une salle d'arcade, une cabine téléphonique sur le trottoir, un cinéma, une boîte de nuit.
 *
 * Repère local de chaque lieu : x le long du mur (vers la droite quand on le regarde), y vers le haut
 * (0 = pied de façade), z vers la rue (0 = nu du mur). 1 unité ≈ 1 cm, comme dans rue3d-tv.js.
 * Tout est dessiné au canvas (aucun fichier à télécharger, sauf les œuvres de la vitrine de la galerie
 * et les affiches du cinéma, qui réutilisent assets/oeuvres/).
 */

var STENCIL = '"Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif';
var MONO = '"Space Mono", "Courier New", monospace';
var GROT = '"Space Grotesk", "Helvetica Neue", Arial, sans-serif';
var VT = 'VT323, "Courier New", monospace';
var RED = '#c8201c', PAPIER = '#e8e4da', NOIR = '#0b0b0c';

// Réglages de cadrage par lieu : w = largeur (dégagement des tags, lignes de vue), D = recul de la caméra,
// y = hauteur visée, out = distance du mur (la cabine est posée sur le trottoir), lamp = lumière devant le lieu
export var LIEUX = {
  galerie: { w: 900, D: 1500, y: 260, lamp: '#ffe6c4', li: 0.9 },
  arcade: { w: 900, D: 1500, y: 260, lamp: '#ff5a48', li: 0.8 },
  cabine: { w: 130, D: 700, y: 150, out: 175, turn: 32, lamp: '#dfe8f0', li: 0.25 },
  cinema: { w: 1040, D: 1650, y: 290, lamp: '#ffc77a', li: 1 },
  club: { w: 820, D: 1450, y: 240, lamp: '#ff2a1c', li: 0.75 }
};

if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
  ['900 100px "Big Shoulders Stencil"', '40px VT323', '700 40px "Space Mono"', '700 40px "Space Grotesk"'].forEach(function (f) { document.fonts.load(f); });
}

/* ---------- Fabrique ---------- */
export function makeLieu(THREE, id, opt) {
  // (la version de Three.js embarquée est réduite : pas de Group, on regroupe dans une Scene)
  var g = new THREE.Scene(), redraws = [], aniso = opt.aniso || 1, onUpdate = opt.onUpdate || function () {};
  var imgs = {};
  function img(n) {
    if (imgs[n]) return imgs[n];
    var im = new Image();
    im.onload = function () { redrawAll(); };
    im.src = 'assets/oeuvres/' + n + '.jpg';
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
  // matériau éclairé de l'intérieur (lisible dans la nuit et la brume)
  function lit(t, glow, o) {
    o = o || {};
    return new THREE.MeshStandardMaterial(Object.assign({
      map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: glow,
      roughness: 0.35, metalness: 0, transparent: !!t.userData.alpha, alphaTest: t.userData.alpha ? 0.02 : 0
    }, o));
  }
  function std(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.7, metalness: 0.1 }, o || {})); }
  // boîte : centre en x et z, posée sur y
  function box(w, h, d, x, y, z, mat) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z); g.add(m); return m;
  }
  // panneau vertical tourné vers la rue
  function plane(w, h, x, y, z, mat) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y + h / 2, z); g.add(m); return m;
  }
  function cyl(rt, rb, h, x, y, z, mat, seg) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), mat);
    m.position.set(x, y + h / 2, z); g.add(m); return m;
  }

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

  var B = BUILD[id];
  if (B) B({ THREE: THREE, g: g, ctex: ctex, lit: lit, std: std, box: box, plane: plane, cyl: cyl, img: img, tube: tube, sagPts: sagPts });
  return g;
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

  /* ---------- GALERIE D'ART : vitrine blanche, œuvres encadrées sous des spots ---------- */
  galerie: function (k) {
    var THREE = k.THREE, steel = k.std('#121314', { roughness: 0.4, metalness: 0.6 });
    // cadre acier noir de la devanture
    k.box(900, 470, 16, 0, 0, 8, steel);
    // intérieur vu à travers la vitre (vitrine 620 × 340, porte 200 × 340)
    var works = ['015', '004', '022'];
    var interior = k.ctex(1024, 560, function (x, w, h) {
      // murs blancs éclairés par le haut, sol béton ciré
      var gw = x.createLinearGradient(0, 0, 0, h * 0.8);
      gw.addColorStop(0, '#fbfaf6'); gw.addColorStop(1, '#d9d6cd');
      x.fillStyle = gw; x.fillRect(0, 0, w, h);
      var gf = x.createLinearGradient(0, h * 0.8, 0, h);
      gf.addColorStop(0, '#9e9b94'); gf.addColorStop(1, '#6d6a64');
      x.fillStyle = gf; x.fillRect(0, h * 0.8, w, h * 0.2);
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, h * 0.8, w, 3);
      // rail de spots
      x.fillStyle = '#222'; x.fillRect(0, 14, w, 6);
      var slots = [[110, 150, 230, 250], [420, 120, 250, 300], [740, 160, 200, 230]];
      slots.forEach(function (s, i) {
        var cx = s[0] + s[2] / 2;
        // cône de lumière du spot
        var gl = x.createRadialGradient(cx, s[1] + s[3] * 0.35, 10, cx, s[1] + s[3] * 0.4, s[2] * 0.95);
        gl.addColorStop(0, 'rgba(255,240,205,0.55)'); gl.addColorStop(1, 'rgba(255,240,205,0)');
        x.fillStyle = gl; x.fillRect(s[0] - 120, 0, s[2] + 240, h * 0.8);
        x.fillStyle = '#1a1a1a'; x.fillRect(cx - 9, 18, 18, 22);
        // ombre portée, cadre noir fin, passe-partout, œuvre
        x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(s[0] + 8, s[1] + 10, s[2], s[3]);
        x.fillStyle = '#111'; x.fillRect(s[0], s[1], s[2], s[3]);
        x.fillStyle = '#f6f4ee'; x.fillRect(s[0] + 7, s[1] + 7, s[2] - 14, s[3] - 14);
        cover(x, k.img(works[i]), s[0] + 26, s[1] + 26, s[2] - 52, s[3] - 52, 'contrast(1.1)');
        // cartel
        x.fillStyle = '#fff'; x.fillRect(s[0] + s[2] + 14, s[1] + s[3] - 40, 34, 22);
        x.fillStyle = '#555'; x.fillRect(s[0] + s[2] + 18, s[1] + s[3] - 35, 24, 2); x.fillRect(s[0] + s[2] + 18, s[1] + s[3] - 29, 18, 2);
      });
      // banc au centre
      x.fillStyle = '#2b2a28'; x.fillRect(430, h * 0.74, 200, 18); x.fillRect(440, h * 0.74 + 18, 10, 40); x.fillRect(610, h * 0.74 + 18, 10, 40);
      glassStreak(x, w, h); grime(x, w, h, 7, 0.05);
    });
    var glass = k.lit(interior, 0.95, { roughness: 0.08, metalness: 0.2 });
    var win = new THREE.Mesh(new THREE.PlaneGeometry(620, 350), glass);
    // la porte montre la droite de la salle : même texture, autre cadrage
    var dtex = interior.clone(); dtex.needsUpdate = true; dtex.repeat.set(0.3, 1); dtex.offset.set(0.7, 0);
    var door = new THREE.Mesh(new THREE.PlaneGeometry(200, 350), k.lit(dtex, 0.95, { roughness: 0.08, metalness: 0.2 }));
    win.position.set(-130, 30 + 175, 17); door.position.set(320, 30 + 175, 17);
    k.g.add(win, door);
    // montants, poignée, seuil
    k.box(14, 350, 10, 190 + 15, 30, 20, steel);
    k.box(6, 120, 10, 240, 140, 22, k.std('#c9c6bf', { metalness: 0.9, roughness: 0.25 }));
    k.box(900, 30, 30, 0, 0, 15, k.std('#3b3a37'));
    // enseigne : lettres blanches sur bandeau noir, sobre
    var sign = k.ctex(1024, 112, function (x, w, h) {
      x.fillStyle = '#0c0c0d'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#f4f1ea'; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.font = '900 84px ' + STENCIL; x.letterSpacing = '18px'; x.fillText('GALERIE', 36, h / 2 + 4);
      x.font = '700 24px ' + MONO; x.letterSpacing = '4px'; x.textAlign = 'right'; x.fillText('EVAN ART POINT', w - 36, h / 2 - 14); x.fillText('ARCHIVES · 2025', w - 36, h / 2 + 20);
      x.letterSpacing = '0px';
    });
    k.box(900, 86, 16, 0, 384, 9, k.std('#0c0c0d'));
    k.plane(900, 86, 0, 384, 17.5, k.lit(sign, 1.1));
    // applique au-dessus de l'enseigne
    [-300, 300].forEach(function (xx) {
      k.box(10, 10, 60, xx, 476, 30, steel);
      k.box(30, 14, 30, xx, 466, 60, k.std('#222', { emissive: '#ffe9c0', emissiveIntensity: 1.2 }));
    });
  },

  /* ---------- SALLE D'ARCADE : néon rouge pixel, bornes qui brillent derrière la vitre, rideau à moitié levé ---------- */
  arcade: function (k) {
    var THREE = k.THREE;
    k.box(900, 470, 16, 0, 0, 8, k.std('#141016', { roughness: 0.6 }));
    var room = k.ctex(1024, 512, function (x, w, h) {
      x.fillStyle = '#07060a'; x.fillRect(0, 0, w, h);
      // moquette d'arcade
      var r = rng(5);
      x.fillStyle = '#120c18'; x.fillRect(0, h * 0.78, w, h * 0.22);
      for (var i = 0; i < 260; i++) { x.fillStyle = ['#3a1030', '#103038', '#38300c'][i % 3]; x.fillRect(r() * w, h * 0.78 + r() * h * 0.22, 6, 3); }
      // bornes vues de trois quarts : caisse, écran qui brille, pupitre
      var cols = ['#c8201c', '#2bd0c8', '#e8e4da', '#ffb000', '#c8201c'];
      for (var b = 0; b < 5; b++) {
        var bx = 40 + b * 196, by = 90;
        x.fillStyle = '#2a2230'; x.fillRect(bx, by, 150, 330);
        x.fillStyle = '#0e0b10'; x.fillRect(bx + 150, by + 10, 18, 320);
        // fronton lumineux
        x.save(); x.shadowColor = cols[b]; x.shadowBlur = 20; x.fillStyle = cols[b]; x.fillRect(bx + 10, by + 10, 130, 30); x.restore();
        // écran
        var sx = bx + 18, sy = by + 60;
        x.save(); x.shadowColor = cols[(b + 1) % 5]; x.shadowBlur = 40;
        x.fillStyle = '#05080a'; x.fillRect(sx, sy, 114, 92); x.restore();
        for (var p = 0; p < 26; p++) { x.fillStyle = cols[(p + b) % 5]; x.fillRect(sx + 6 + r() * 100, sy + 6 + r() * 80, 6, 6); }
        x.fillStyle = 'rgba(255,255,255,0.08)'; for (var l = 0; l < 92; l += 3) x.fillRect(sx, sy + l, 114, 1);
        // pupitre + boutons
        x.fillStyle = '#26202b'; x.fillRect(bx - 6, by + 170, 162, 34);
        x.fillStyle = '#c8201c'; x.beginPath(); x.arc(bx + 40, by + 186, 7, 0, 7); x.fill();
        x.fillStyle = '#e8e4da'; x.beginPath(); x.arc(bx + 70, by + 186, 6, 0, 7); x.fill(); x.beginPath(); x.arc(bx + 90, by + 186, 6, 0, 7); x.fill();
      }
      // reflets colorés au sol
      for (b = 0; b < 5; b++) { var gg = x.createRadialGradient(118 + b * 196, h * 0.84, 4, 118 + b * 196, h * 0.84, 120); gg.addColorStop(0, 'rgba(200,32,28,0.25)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(0, h * 0.7, w, h * 0.3); }
      glassStreak(x, w, h); grime(x, w, h, 13, 0.07);
    });
    var win = k.plane(600, 310, -140, 30, 17, k.lit(room, 1.5, { roughness: 0.1 }));
    // rideau métallique à moitié levé, tagué
    var shutter = k.ctex(512, 256, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, 0, 16);
      for (var y = 0; y < h; y += 16) { var gr = x.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#6b6e70'); gr.addColorStop(0.5, '#8b8e8f'); gr.addColorStop(1, '#3d4042'); x.fillStyle = gr; x.fillRect(0, y, w, 16); }
      x.save(); x.translate(w * 0.32, h * 0.62); x.rotate(-0.08);
      x.font = '900 120px ' + STENCIL; x.fillStyle = 'rgba(200,32,28,0.85)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('AGIA', 0, 0);
      x.restore();
      x.font = '700 34px ' + MONO; x.fillStyle = 'rgba(15,15,15,0.8)'; x.fillText('ACAB', w * 0.68, h * 0.35);
      grime(x, w, h, 21, 0.25);
      x.fillStyle = '#2a2c2d'; x.fillRect(0, h - 14, w, 14);
    });
    k.plane(616, 92, -140, 258, 21, new THREE.MeshStandardMaterial({ map: shutter, roughness: 0.5, metalness: 0.5 }));
    k.box(630, 34, 40, -140, 345, 22, k.std('#2a2c2e', { metalness: 0.6, roughness: 0.4 })); // coffre du rideau
    // néon rouge autour de la vitrine
    var neonMat = k.std('#ff3a2c', { emissive: '#ff2a1c', emissiveIntensity: 3, roughness: 0.3 });
    k.box(612, 4, 4, -140, 22, 26, neonMat); k.box(4, 320, 4, -446, 22, 26, neonMat); k.box(4, 320, 4, 166, 22, 26, neonMat);
    // porte vitrée : « OUVERT » en pixels, autocollants
    var door = k.ctex(256, 512, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a0c18'); g.addColorStop(1, '#0a0609');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = '#26101f'; x.fillRect(30, 260, 196, 200);
      pixelText(x, 'OUVERT', w / 2, 120, 200, 56, '#ff3a2c', 18);
      pixelText(x, 'INSERT COIN', w / 2, 190, 200, 24, '#e8e4da', 8);
      [['EAP', PAPIER, '#111', 40, 330], ['ACAB', RED, PAPIER, 150, 390], ['25¢', '#ffb000', '#111', 70, 430]].forEach(function (s) {
        x.save(); x.translate(s[3], s[4]); x.rotate((s[3] % 7 - 3) * 0.05); x.fillStyle = s[1]; x.fillRect(0, 0, 70, 30);
        x.fillStyle = s[2]; x.font = '700 18px ' + MONO; x.textAlign = 'center'; x.fillText(s[0], 35, 21); x.restore();
      });
      glassStreak(x, w, h);
    });
    k.plane(220, 340, 320, 30, 17, k.lit(door, 0.9, { roughness: 0.1 }));
    k.box(12, 350, 10, 200, 30, 20, k.std('#1b161d', { metalness: 0.5 }));
    // enseigne : ARCADE en néon pixel
    var sign = k.ctex(1024, 128, function (x, w, h) {
      x.fillStyle = '#060507'; x.fillRect(0, 0, w, h);
      pixelText(x, 'ARCADE', 330, h / 2, 560, 104, '#ff3a2c', 26);
      pixelText(x, '★ PREMIERE LIGNE ★', 810, h / 2 - 16, 330, 34, '#e8e4da', 10);
      pixelText(x, '1 CREDIT = 25¢', 810, h / 2 + 22, 260, 28, '#ffb000', 10);
    });
    k.box(900, 100, 22, 0, 370, 11, k.std('#060507'));
    k.plane(900, 100, 0, 370, 22.5, k.lit(sign, 1.4));
  },

  /* ---------- CABINE TÉLÉPHONIQUE : posée sur le trottoir, allumée de l'intérieur ---------- */
  cabine: function (k) {
    var THREE = k.THREE, y0 = 17;                       // sur le trottoir
    var frame = k.std('#3c4046', { metalness: 0.7, roughness: 0.35 });
    k.box(118, 10, 118, 0, y0, 0, k.std('#2a2c30', { metalness: 0.5 }));
    [[-55, -55], [55, -55], [-55, 55], [55, 55]].forEach(function (p) { k.box(11, 228, 11, p[0], y0 + 10, p[1], frame); });
    // traverse basse (soubassement plein, comme les cabines parisiennes)
    [[0, 55, 110, 6], [0, -55, 110, 6], [55, 0, 6, 110], [-55, 0, 6, 110]].forEach(function (p) { k.box(p[2], 34, p[3], p[0], y0 + 10, p[1], frame); });
    // toit lumineux : TÉLÉPHONE sur les quatre faces
    var roofT = k.ctex(512, 170, function (x, w, h) {
      x.fillStyle = '#e9edf0'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#1b2a6b'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10);
      x.fillStyle = '#16191d'; x.textAlign = 'center'; x.textBaseline = 'middle';
      fit(x, 'TÉLÉPHONE', '900 #px ' + STENCIL, w - 40, 130); x.fillText('TÉLÉPHONE', w / 2, h / 2 + 6);
    });
    var roofSide = k.lit(roofT, 1.3), roofTop = k.std('#2f3237', { metalness: 0.6 });
    var roof = new THREE.Mesh(new THREE.BoxGeometry(132, 44, 132), [roofSide, roofSide, roofTop, roofTop, roofSide, roofSide]);
    roof.position.set(0, y0 + 238 + 22, 0); k.g.add(roof);
    k.box(138, 6, 138, 0, y0 + 282, 0, roofTop);
    // vitres (verre fumé, légèrement sali), autocollants et tags sur la vitre de face
    var glassT = k.ctex(256, 512, function (x, w, h) {
      x.fillStyle = 'rgba(150,170,185,0.16)'; x.fillRect(0, 0, w, h);
      grime(x, w, h, 3, 0.18);
      x.save(); x.translate(60, 360); x.rotate(-0.2); x.font = '900 70px ' + STENCIL; x.fillStyle = 'rgba(200,32,28,0.75)'; x.fillText('AGIA', 0, 0); x.restore();
      x.fillStyle = PAPIER; x.fillRect(150, 130, 70, 34); x.fillStyle = '#111'; x.font = '700 18px ' + MONO; x.fillText('EAP', 166, 154);
      x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(30, 0, 6, h); x.fillRect(46, 0, 2, h);
    }, true);
    var glass = new THREE.MeshStandardMaterial({ map: glassT, transparent: true, depthWrite: false, roughness: 0.05, metalness: 0.3, side: THREE.DoubleSide, emissive: '#cfdde8', emissiveIntensity: 0.05 });
    [[0, 55, 0], [0, -55, Math.PI], [55, 0, Math.PI / 2], [-55, 0, -Math.PI / 2]].forEach(function (p) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(104, 218), glass);
      m.position.set(p[0], y0 + 14 + 109, p[1]); m.rotation.y = p[2]; m.renderOrder = 2; k.g.add(m);
    });
    // poignée de la porte (face rue)
    k.box(4, 70, 4, 40, y0 + 100, 60, k.std('#b9bcc0', { metalness: 0.9, roughness: 0.2 }));
    // plafonnier
    k.box(80, 4, 80, 0, y0 + 230, 0, k.std('#fff', { emissive: '#eaf3ff', emissiveIntensity: 3 }));
    // le téléphone, sur la paroi du fond
    var phoneT = k.ctex(256, 320, function (x, w, h) {
      x.fillStyle = '#5a5f66'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#8fa58a'; x.fillRect(40, 30, 176, 46);
      x.fillStyle = '#17210f'; x.font = '30px ' + VT; x.fillText('COMPOSEZ', 62, 64);
      for (var i = 0; i < 12; i++) { var cx = 70 + (i % 3) * 58, cy = 110 + Math.floor(i / 3) * 44; x.fillStyle = '#2c2f34'; x.fillRect(cx - 20, cy - 16, 40, 32); x.fillStyle = PAPIER; x.font = '700 20px ' + MONO; x.textAlign = 'center'; x.fillText('123456789*0#'[i], cx, cy + 7); }
      x.fillStyle = '#121316'; x.fillRect(60, 290, 136, 14);
    });
    k.box(46, 60, 14, 0, y0 + 120, -46, k.std('#4a4e55', { metalness: 0.5 }));
    k.plane(46, 60, 0, y0 + 120, -38.9, k.lit(phoneT, 0.5));
    // combiné noir à gauche du boîtier + fil
    k.box(8, 34, 8, -30, y0 + 136, -42, k.std('#0d0d0e', { roughness: 0.4 }));
    k.tube([[-30, y0 + 136, -42], [-34, y0 + 112, -36], [-28, y0 + 100, -35], [-20, y0 + 104, -37], [-14, y0 + 122, -40]], 1.2, k.std('#0d0d0e'));
    // tablette + annuaire
    k.box(80, 4, 26, 0, y0 + 100, -40, frame);
    k.box(40, 8, 20, 18, y0 + 104, -42, k.std('#c9b43a'));
  },

  /* ---------- CINÉMA : marquise lumineuse à ampoules, lettres CINÉMA, affiches éclairées, hall ---------- */
  cinema: function (k) {
    var THREE = k.THREE;
    var wall = k.std('#3a0d0c', { roughness: 0.55, metalness: 0.15 }), gold = k.std('#b08a45', { metalness: 0.85, roughness: 0.3 });
    k.box(1040, 470, 18, 0, 0, 9, wall);
    // pilastres dorés
    [-510, -230, 230, 510].forEach(function (xx) { k.box(20, 340, 24, xx, 0, 12, gold); });
    // hall vu à travers les portes vitrées
    var hall = k.ctex(512, 384, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5a2214'); g.addColorStop(1, '#2a0c08');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      // moquette à motifs
      x.fillStyle = '#4a0f0c'; x.fillRect(0, h * 0.72, w, h * 0.28);
      for (var i = 0; i < 40; i++) { x.fillStyle = 'rgba(230,194,122,0.25)'; x.beginPath(); x.arc((i * 61) % w, h * 0.75 + (i * 37) % (h * 0.24), 5, 0, 7); x.fill(); }
      // lustre
      var gl = x.createRadialGradient(w / 2, 40, 4, w / 2, 40, 220); gl.addColorStop(0, 'rgba(255,220,160,0.9)'); gl.addColorStop(1, 'rgba(255,220,160,0)');
      x.fillStyle = gl; x.fillRect(0, 0, w, h);
      // caisse
      x.fillStyle = '#1a0806'; x.fillRect(150, 150, 212, 130); x.fillStyle = '#e6c27a'; x.fillRect(150, 150, 212, 8);
      x.fillStyle = '#e6c27a'; x.font = '700 26px ' + MONO; x.textAlign = 'center'; x.fillText('CAISSE', w / 2, 205);
      x.fillStyle = 'rgba(255,230,180,0.5)'; x.fillRect(175, 220, 162, 40);
      glassStreak(x, w, h);
      // montant central des portes battantes
      x.fillStyle = '#b08a45'; x.fillRect(w / 2 - 5, 0, 10, h); x.fillRect(0, 0, 8, h); x.fillRect(w - 8, 0, 8, h);
      x.fillRect(w * 0.25 - 30, h * 0.5, 60, 8); x.fillRect(w * 0.75 - 30, h * 0.5, 60, 8);
    });
    k.plane(420, 320, 0, 20, 19, k.lit(hall, 0.95, { roughness: 0.1 }));
    // vitrines à affiches, à gauche et à droite
    [['002', 'CONFUSION', -370], ['011', 'LE VLOG', 370]].forEach(function (a, i) {
      var post = k.ctex(256, 384, function (x, w, h) {
        x.fillStyle = '#0d0c0b'; x.fillRect(0, 0, w, h);
        cover(x, k.img(a[0]), 14, 14, w - 28, h * 0.66, 'grayscale(0.4) contrast(1.2)');
        x.fillStyle = RED; x.fillRect(14, h * 0.7, w - 28, 6);
        x.fillStyle = PAPIER; x.textAlign = 'center'; fit(x, a[1], '900 #px ' + STENCIL, w - 40, 64); x.fillText(a[1], w / 2, h * 0.84);
        x.font = '700 15px ' + MONO; x.fillStyle = '#e6c27a'; x.fillText(i ? 'CE SOIR · 21H' : 'ARCHIVES · 2025', w / 2, h * 0.94);
        glassStreak(x, w, h);
      });
      k.box(200, 300, 14, a[2], 40, 18, gold);
      k.plane(176, 264, a[2], 58, 25.5, k.lit(post, 1.05, { roughness: 0.1 }));
    });
    // marquise : boîte en saillie, face avant lumineuse, ampoules en dessous
    var marq = k.ctex(1024, 128, function (x, w, h) {
      x.fillStyle = '#f3ecd8'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#121010'; x.textAlign = 'center'; x.textBaseline = 'middle';
      fit(x, 'SÉANCE UNIQUE  ·  LE VLOG  ·  CE SOIR', '900 #px ' + STENCIL, w - 120, 70); x.fillText('SÉANCE UNIQUE  ·  LE VLOG  ·  CE SOIR', w / 2, h / 2 + 3);
      x.fillStyle = '#121010'; x.fillRect(0, 0, w, 6); x.fillRect(0, h - 6, w, 6);
    });
    var marqFront = k.lit(marq, 1.1), marqBody = k.std('#2a0907', { metalness: 0.3, roughness: 0.4 });
    var mq = new THREE.Mesh(new THREE.BoxGeometry(1080, 100, 190), [marqBody, marqBody, marqBody, marqBody, marqFront, marqBody]);
    mq.position.set(0, 370 + 50, 18 + 95); k.g.add(mq);
    // ampoules : sous la marquise et en bordure de la face avant
    var bulbG = new THREE.SphereGeometry(4.5, 8, 6), bulbM = k.std('#fff', { emissive: '#ffd08a', emissiveIntensity: 3 });
    var nB = 0, pos = [];
    for (var xx = -520; xx <= 520; xx += 40) { pos.push([xx, 366, 30], [xx, 366, 112], [xx, 366, 200], [xx, 474, 209]); }
    var bulbs = new THREE.InstancedMesh(bulbG, bulbM, pos.length), m4 = new THREE.Matrix4();
    pos.forEach(function (p, i) { m4.makeTranslation(p[0], p[1], p[2]); bulbs.setMatrixAt(i, m4); });
    bulbs.instanceMatrix.needsUpdate = true; k.g.add(bulbs);
    // lettres CINÉMA dressées sur la marquise
    var letters = k.ctex(1024, 192, function (x, w, h) {
      neon(x, 'CINÉMA', w / 2, h / 2 + 8, '900 170px ' + STENCIL, '#ff3a2c', 26);
    }, true);
    k.box(720, 8, 30, 0, 470, 120, gold);
    k.plane(760, 142, 0, 478, 124, k.lit(letters, 2.2, { side: THREE.DoubleSide, depthWrite: false }));
  },

  /* ---------- BOÎTE DE NUIT : façade noire, porte rouge, néon, cordon de velours, flyers ---------- */
  club: function (k) {
    var THREE = k.THREE;
    var paint = k.ctex(512, 300, function (x, w, h) {
      x.fillStyle = '#0d0c0d'; x.fillRect(0, 0, w, h);
      grime(x, w, h, 31, 0.18);
      // tags au marqueur
      x.save(); x.strokeStyle = 'rgba(232,228,218,0.35)'; x.lineWidth = 3;
      x.font = '700 40px ' + MONO; x.fillStyle = 'rgba(232,228,218,0.22)'; x.fillText('SOUS-SOL', w - 230, h - 40);
      x.restore();
    });
    k.box(820, 470, 16, 0, 0, 8, k.std('#0d0c0d', { map: paint, roughness: 0.9 }));
    // porte rouge laquée, encadrement, judas grillagé
    var doorT = k.ctex(256, 512, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#5a0d0b'); g.addColorStop(0.5, '#9a1814'); g.addColorStop(1, '#4a0a09');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 6; x.strokeRect(24, 24, w - 48, h * 0.42); x.strokeRect(24, h * 0.5, w - 48, h * 0.45);
      x.fillStyle = '#111'; x.fillRect(w / 2 - 40, 80, 80, 50);
      x.strokeStyle = '#6d6a64'; x.lineWidth = 3; for (var i = 0; i < 5; i++) { x.beginPath(); x.moveTo(w / 2 - 40 + i * 20, 80); x.lineTo(w / 2 - 40 + i * 20, 130); x.stroke(); }
      x.fillStyle = '#c9a65a'; x.beginPath(); x.arc(w - 50, h * 0.55, 10, 0, 7); x.fill();
    });
    k.box(200, 280, 20, 0, 0, 10, k.std('#050505'));
    k.plane(170, 260, 0, 10, 20.5, k.lit(doorT, 0.55, { roughness: 0.25 }));
    // lampe rouge au-dessus de la porte
    k.box(60, 22, 24, 0, 292, 24, k.std('#300', { emissive: '#ff1a10', emissiveIntensity: 3 }));
    // néon LA BOÎTE
    var sign = k.ctex(1024, 220, function (x, w, h) {
      neon(x, 'LA BOÎTE', w / 2, h * 0.44, '900 150px ' + STENCIL, '#ff2a1c', 30);
      x.font = '700 30px ' + MONO; x.fillStyle = '#e8e4da'; x.textAlign = 'center'; x.shadowColor = '#fff'; x.shadowBlur = 8;
      x.fillText('23H — 6H  ·  RADIO SOUS-SOL', w / 2, h * 0.88);
    }, true);
    k.plane(620, 134, 0, 324, 30, k.lit(sign, 2.4, { depthWrite: false }));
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
    k.plane(300, 234, -260, 30, 17, k.lit(fly, 0.35, { roughness: 0.9 }));
    // interphone + plaque
    k.box(26, 40, 6, 150, 130, 19, k.std('#8a8d90', { metalness: 0.8, roughness: 0.3 }));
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
