/* Agia — maquette TV : accueil (vitrine brisée, télévision, zapping entre les onglets) */
(function () {
  'use strict';
  var O = window.AGIA_ONGLETS, REDUCE = window.AGIA_REDUCE;
  function $(id) { return document.getElementById(id); }

  /* ---------- Affiches-enseignes collées dans la rue (une par onglet), dessinées au canvas ---------- */
  var STENCIL = '"Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif';
  var MONO = '"Space Mono", "Courier New", monospace';
  var RED = '#c8201c';
  var imgs = {};
  ['015', '022'].forEach(function (n) { var im = new Image(); im.src = 'assets/oeuvres/' + n + '.jpg'; imgs[n] = im; });
  if (document.fonts && document.fonts.load) {
    document.fonts.load('900 100px "Big Shoulders Stencil"');
    document.fonts.load('40px VT323');
  }

  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function fit(x, txt, font, maxW, size) { // taille de police qui tient dans la largeur
    do { x.font = font.replace('#', size); size -= 4; } while (x.measureText(txt).width > maxW && size > 20);
  }
  function grain(x, seed, dark) { // trame photocopie : bruit, traînées verticales, bords salis
    var r = rng(seed), im = x.getImageData(0, 0, 512, 512), d = im.data;
    for (var i = 0; i < d.length; i += 4) {
      var n = (r() - 0.5) * (dark ? 34 : 46);
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    x.putImageData(im, 0, 0);
    x.globalAlpha = dark ? 0.07 : 0.1;
    for (var k = 0; k < 7; k++) { x.fillStyle = dark ? '#fff' : '#000'; x.fillRect(r() * 512, 0, 1 + r() * 3, 512); }
    x.globalAlpha = 1;
    var g = x.createRadialGradient(256, 256, 180, 256, 256, 380);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, dark ? 'rgba(0,0,0,0.5)' : 'rgba(60,50,30,0.35)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  }
  function corner(x, o, light) {
    x.font = '700 22px ' + MONO;
    x.fillStyle = light ? '#ece8df' : '#111';
    x.textAlign = 'left'; x.fillText('CH.' + o.ch, 26, 44);
    x.textAlign = 'right'; x.fillText('→ ENTRER', 486, 488);
  }
  function drawImg(x, im, dx, dy, dw, dh) {
    if (!im || !im.complete || !im.naturalWidth) { x.fillStyle = '#333'; x.fillRect(dx, dy, dw, dh); return; }
    var s = Math.max(dw / im.naturalWidth, dh / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
    x.save(); x.beginPath(); x.rect(dx, dy, dw, dh); x.clip();
    x.filter = 'grayscale(1) contrast(1.25)';
    x.drawImage(im, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h);
    x.restore();
  }
  var DRAW = {
    galerie: function (x, o) {
      x.fillStyle = '#e8e4da'; x.fillRect(0, 0, 512, 512);
      drawImg(x, imgs['015'], 40, 70, 432, 200);
      x.fillStyle = '#111'; x.textAlign = 'center';
      fit(x, 'GALERIE', '900 #px ' + STENCIL, 440, 170); x.fillText('GALERIE', 256, 418);
      x.fillStyle = RED; x.fillRect(40, 280, 300, 34);
      x.fillStyle = '#e8e4da'; x.font = '700 20px ' + MONO; x.textAlign = 'left'; x.fillText('ARCHIVES · EXPLICIT', 52, 304);
      corner(x, o);
    },
    arcade: function (x, o) {
      x.fillStyle = '#0d0d0f'; x.fillRect(0, 0, 512, 512);
      // texte pixelisé : écrit en tout petit puis agrandi sans lissage
      var t = document.createElement('canvas'); t.width = 96; t.height = 40;
      var tx = t.getContext('2d'); tx.fillStyle = RED; tx.font = '30px VT323, monospace'; tx.textAlign = 'center'; tx.fillText('ARCADE', 48, 30);
      x.imageSmoothingEnabled = false; x.drawImage(t, 16, 110, 480, 200); x.imageSmoothingEnabled = true;
      x.fillStyle = '#ece8df'; x.font = '700 30px ' + MONO; x.textAlign = 'center'; x.fillText('INSERT COIN', 256, 360);
      x.fillStyle = '#6d6a64'; x.font = '18px ' + MONO; x.fillText('MANIFESTANT  VS  CRS', 256, 400);
      for (var i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ece8df' : RED; x.fillRect(40 + i * 54, 72, 30, 12); }
      corner(x, o, true);
    },
    cabine: function (x, o) {
      x.fillStyle = '#d9d6cf'; x.fillRect(0, 0, 512, 512);
      x.fillStyle = '#111'; x.fillRect(40, 70, 432, 230);
      x.fillStyle = '#d9d6cf'; x.font = '150px "Segoe UI Symbol", "DejaVu Sans", sans-serif'; x.textAlign = 'center'; x.fillText('☎', 256, 245);
      x.fillStyle = '#111'; fit(x, 'CABINE', '900 #px ' + STENCIL, 440, 170); x.fillText('CABINE', 256, 430);
      x.fillStyle = RED; x.font = '700 19px ' + MONO; x.fillText('APPEL GRATUIT · RÉSEAUX', 256, 462);
      corner(x, o);
    },
    cinema: function (x, o) {
      x.fillStyle = '#0c0b0b'; x.fillRect(0, 0, 512, 512);
      drawImg(x, imgs['022'], 70, 250, 372, 160);
      x.strokeStyle = '#ece8df'; x.lineWidth = 3; x.strokeRect(34, 70, 444, 160);
      for (var i = 0; i < 22; i++) { x.fillStyle = i % 3 ? '#e6c27a' : '#5a5040'; x.beginPath(); x.arc(46 + i * 20.4, 82, 4, 0, 7); x.fill(); x.beginPath(); x.arc(46 + i * 20.4, 218, 4, 0, 7); x.fill(); }
      x.fillStyle = '#ece8df'; x.textAlign = 'center'; fit(x, 'CINÉMA', '900 #px ' + STENCIL, 400, 130); x.fillText('CINÉMA', 256, 200);
      x.fillStyle = RED; x.font = '700 22px ' + MONO; x.fillText('DÉFILÉ RÉSONNANCE', 256, 450);
      corner(x, o, true);
    },
    club: function (x, o) {
      x.fillStyle = '#6f1210'; x.fillRect(0, 0, 512, 512);
      x.strokeStyle = 'rgba(0,0,0,0.55)';
      for (var r = 30; r < 170; r += 9) { x.lineWidth = r % 2 ? 2 : 4; x.beginPath(); x.arc(256, 190, r, 0, 7); x.stroke(); }
      x.fillStyle = '#0c0b0b'; x.beginPath(); x.arc(256, 190, 26, 0, 7); x.fill();
      x.fillStyle = '#0c0b0b'; x.textAlign = 'center'; fit(x, 'BOÎTE DE NUIT', '900 #px ' + STENCIL, 440, 140); x.fillText('BOÎTE DE NUIT', 256, 430);
      x.fillStyle = '#ece8df'; x.font = '700 19px ' + MONO; x.fillText('RADIO SOUS-SOL · 23H—6H', 256, 462);
      corner(x, o, true);
    }
  };
  function poster(o, k) {
    var c = document.createElement('canvas'); c.width = c.height = 512;
    var x = c.getContext('2d');
    DRAW[o.id](x, o);
    grain(x, 31 + k * 7, o.id !== 'galerie' && o.id !== 'cabine');
    return c.toDataURL('image/jpeg', 0.85);
  }

  /* ---------- Arrivée ----------
   * retour depuis un lieu : pas de zoom depuis la rue, la caméra ressort du bâtiment.
   * sinon le zoom d'arrivée part tout de suite, télé éteinte, et la télé s'allume quand la rue est prête */
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches, sortie = null;
  // on revient d'un lieu si la page précédente est l'un d'eux (lien « Retour à la rue » ou bouton précédent) ;
  // un rechargement ou une arrivée directe rejouent toujours le zoom
  try {
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    var ref = document.referrer ? new URL(document.referrer) : null;
    if (ref && ref.origin === location.origin && !(nav && nav.type === 'reload')) {
      O.forEach(function (o) { if (ref.pathname.split('/').pop() === o.href) sortie = o.id; });
    }
  } catch (er) {}
  if (sortie) document.documentElement.classList.add('retour');
  var estPret = false;
  // la télé s'allume (classe « pret ») quand la rue est dessinée ET que les polices sont chargées
  // (elles redessinent les enseignes), plus deux images de marge ; le zoom, lui, part dès l'ouverture
  function pret() {
    if (estPret) return; estPret = true;
    var go = function () { requestAnimationFrame(function () { requestAnimationFrame(function () { document.documentElement.classList.add('pret'); }); }); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go, go); else go();
  }
  // filet de sécurité : si la 3D n'a toujours rien affiché au bout de 8 s, on montre la version de secours
  setTimeout(function () { if (!document.body.classList.contains('has-3d')) document.body.classList.add('no-3d'); pret(); }, 8000);

  /* ---------- Zapping ---------- */
  var cur = 0;
  var h = (location.hash || '').slice(1);
  O.forEach(function (o, k) { if (o.id === h) cur = k; });
  var engine = null;
  var works = O.map(function (o, k) {
    var cache = null;
    return { id: o.id, n: o.ch, title: o.nom, get src() { return cache || (cache = poster(o, k)); } };
  });

  function osd(k) {
    $('osdCh').textContent = 'CH ' + O[k].ch;
    $('osdNom').textContent = O[k].nom;
    $('chGo').href = O[k].href;
    $('chGo').setAttribute('aria-label', 'Entrer : ' + O[k].label);
    var items = document.querySelectorAll('#listeChaines a');
    items.forEach(function (a, i) { if (i === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  function goTo(k) {
    if (enCours) return;                          // pendant l'entrée dans un lieu, on ne zappe plus
    k = (k + O.length) % O.length;
    if (k === cur && engine) return;
    cur = k;
    osd(k);
    $('osdEntrer') && $('osdEntrer').classList.remove('is-on');
    if (history.replaceState) history.replaceState(null, '', '#' + O[k].id);
    if (engine) engine.goTo(k);
  }

  window.AgiaArchives = {
    works: works,
    current: function () { return cur; },
    attach: function (e) {
      engine = e; document.body.classList.add('has-3d'); e.goTo(cur, true);
      if (sortie === O[cur].id && e.enter && !reduit) e.enter(cur, null, { sortie: true, delai: 250 });   // on ressort du lieu
      $('osdEntrer') && $('osdEntrer').classList.add('is-on');
    },
    detach: function () { engine = null; document.body.classList.remove('has-3d'); },
    ready: pret,
    arrived: function (k) { if (k === cur) $('osdEntrer') && $('osdEntrer').classList.add('is-on'); }
  };

  // liste des chaînes (menu accessible, sert aussi sans WebGL)
  var ol = $('listeChaines');
  O.forEach(function (o, k) {
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = o.href;
    a.innerHTML = '<span class="chaines__ch">' + o.ch + '</span><span class="chaines__nom">' + o.label + '</span>';
    a.addEventListener('mouseenter', function () { goTo(k); });
    a.addEventListener('focus', function () { goTo(k); });
    li.appendChild(a); ol.appendChild(li);
  });
  osd(cur);

  $('chPrev').addEventListener('click', function () { goTo(cur - 1); });
  $('chNext').addEventListener('click', function () { goTo(cur + 1); });
  // entrer : la caméra franchit la porte du lieu, puis la page s'ouvre (directement si les animations sont réduites)
  var enCours = false;
  function entrer() {
    var href = O[cur].href;
    if (!engine || !engine.enter || reduit) { location.href = href; return; }
    if (enCours) return;
    enCours = true;
    document.body.classList.add('is-entering');
    var pf = document.createElement('link'); pf.rel = 'prefetch'; pf.href = href; document.head.appendChild(pf);   // la page du lieu se charge pendant le trajet
    engine.enter(cur, function () {
      location.href = href;
      // filet de sécurité : si la page du lieu ne s'ouvre pas (navigation bloquée, cadre restreint…), on rend la main
      setTimeout(function () {
        if (!enCours || document.visibilityState !== 'visible') return;
        enCours = false; document.body.classList.remove('is-entering');
        if (engine) engine.goTo(cur, true);
      }, 4000);
    });
  }
  // retour arrière (page restaurée depuis le cache) : on ressort dans la rue
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    enCours = false; document.body.classList.remove('is-entering');
    if (engine && engine.enter && !reduit) engine.enter(cur, null, { sortie: true }); else if (engine) engine.goTo(cur, true);
  });
  $('chGo').addEventListener('click', function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;   // ouvrir dans un nouvel onglet : sans animation
    e.preventDefault(); entrer();
  });
  $('street').addEventListener('click', entrer);
  document.addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight') { goTo(cur + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { goTo(cur - 1); e.preventDefault(); }
    else if (e.key === 'Enter' && !(e.target.closest && e.target.closest('a, button'))) entrer();
  });

  /* ---------- Verre brisé : impact, rayons droits qui s'estompent, anneaux en zigzag, facettes qui réfractent ----------
   * dessin différent à chaque visite ; un seul SVG statique (rien n'est animé) */
  (function () {
    var svg = $('verre'), r = rng((Math.random() * 1e9) | 0);
    var cx = 80 + r() * 90, cy = 440 + r() * 80,   // en bas à gauche : l'impact ne masque pas le nom de la chaîne
    out = [], under = [];
    function f(v) { return v.toFixed(1); }
    function seg(x1, y1, x2, y2, op, w) {   // tranche sombre + arête claire, opacité variable le long de la fissure
      under.push('<line x1="' + f(x1 + 0.5) + '" y1="' + f(y1 + 0.7) + '" x2="' + f(x2 + 0.5) + '" y2="' + f(y2 + 0.7) + '" stroke-opacity="' + (op * 0.8).toFixed(2) + '" class="o"/>');
      out.push('<line x1="' + f(x1) + '" y1="' + f(y1) + '" x2="' + f(x2) + '" y2="' + f(y2) + '" stroke-opacity="' + op.toFixed(2) + '"' + (w ? ' stroke-width="' + w + '"' : '') + ' class="f"/>');
    }
    // rayons : presque droits, quelques longs jusqu'aux bords, la plupart courts ; ils s'estompent et « accrochent » la lumière par endroits
    var n = 17 + Math.floor(r() * 6), rays = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 + (r() - 0.5) * (Math.PI * 2 / n) * 0.7;
      var len = r() < 0.35 ? 700 + r() * 500 : 110 + r() * 380, pts = [[cx, cy, 0]], x = cx, y = cy, d = 0;
      var fq = 0.012 + r() * 0.02, ph = r() * 6.3, base = 0.6 + r() * 0.4;
      while (d < len) {
        var st = 14 + r() * 26; a += (r() - 0.5) * 0.07; d += st;
        var nx = x + Math.cos(a) * st, ny = y + Math.sin(a) * st, t = d / len;
        var op = Math.pow(1 - t, 0.8) * base * (0.78 + 0.22 * Math.sin(d * fq + ph));   // varie doucement : la fissure accroche la lumière par endroits
        if (d > 12) seg(x, y, nx, ny, op, t < 0.15 ? 1.1 : 0);
        // fourche à angle fermé
        if (d > 40 && r() < 0.07) {
          var ba = a + (r() < 0.5 ? 1 : -1) * (0.25 + r() * 0.35), bx = nx, by = ny, bl = (len - d) * (0.2 + r() * 0.4);
          for (var bd = 0; bd < bl; ) { var bs = 12 + r() * 20; bd += bs; ba += (r() - 0.5) * 0.08; var ex = bx + Math.cos(ba) * bs, ey = by + Math.sin(ba) * bs; seg(bx, by, ex, ey, op * Math.pow(1 - bd / bl, 0.8) * 0.8); bx = ex; by = ey; }
        }
        x = nx; y = ny; pts.push([x, y, d]);
      }
      rays.push(pts);
    }
    function at(P, dist) {                  // point du rayon P à la distance dist du centre (ou null)
      for (var k = 1; k < P.length; k++) if (P[k][2] >= dist) { var p = P[k - 1], q = P[k], u = (dist - p[2]) / (q[2] - p[2] || 1); return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; }
      return null;
    }
    // anneaux : segments entre rayons voisins, légèrement bombés, de plus en plus rares en s'éloignant
    var rings = [16, 27, 41, 60, 86, 122, 170, 235];
    var facets = [];
    rings.forEach(function (R0, ri) {
      for (var j = 0; j < n; j++) {
        if (r() < 0.08 + ri * 0.1) continue;
        var R1 = R0 * (0.85 + r() * 0.3), R2 = R0 * (0.85 + r() * 0.3);
        var A = at(rays[j], R1), B = at(rays[(j + 1) % n], R2);
        if (!A || !B) continue;
        var mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, bow = (r() - 0.35) * 0.18;
        var qx = mx + (mx - cx) * bow, qy = my + (my - cy) * bow;
        var op = (0.75 - ri * 0.07) * (0.5 + r() * 0.5);
        seg(A[0], A[1], qx, qy, op); seg(qx, qy, B[0], B[1], op * (0.6 + r() * 0.4));
        if (ri < 5 && r() < 0.55) facets.push([j, ri, R1, R2]);
      }
    });
    // facettes : chaque éclat dévie la lumière un peu différemment (léger voile clair ou sombre)
    var fac = facets.map(function (F) {
      var R0 = rings[F[1]], Rn = rings[F[1] + 1];
      var P = [at(rays[F[0]], F[2]), at(rays[F[0]], Rn), at(rays[(F[0] + 1) % n], Rn), at(rays[(F[0] + 1) % n], F[3])];
      if (P.some(function (p) { return !p; })) return '';
      var light = r() < 0.6, o = (0.03 + r() * 0.09) * (1 - F[1] * 0.15);
      return '<polygon points="' + P.map(function (p) { return f(p[0]) + ',' + f(p[1]); }).join(' ') + '" fill="' + (light ? '#e6eef6' : '#000') + '" fill-opacity="' + o.toFixed(3) + '"/>';
    }).join('');
    // zone écrasée au point d'impact : petit trou irrégulier, verre pilé blanchi, micro-fêlures serrées
    var hole = [];
    for (i = 0; i < 13; i++) { var ha = i / 13 * Math.PI * 2, hr = 5 + r() * 7; hole.push(f(cx + Math.cos(ha) * hr) + ',' + f(cy + Math.sin(ha) * hr)); }
    for (i = 0; i < 40; i++) {
      var ma = r() * Math.PI * 2, m0 = 5 + r() * 8, m1 = m0 + 4 + r() * 16;
      seg(cx + Math.cos(ma) * m0, cy + Math.sin(ma) * m0, cx + Math.cos(ma + (r() - 0.5) * 0.3) * m1, cy + Math.sin(ma + (r() - 0.5) * 0.3) * m1, 0.35 + r() * 0.4, 0.6);
    }
    var defs = '<defs><radialGradient id="givreG"><stop offset="0" stop-color="#eef3f8" stop-opacity="0.55"/><stop offset="0.35" stop-color="#eef3f8" stop-opacity="0.16"/><stop offset="1" stop-color="#eef3f8" stop-opacity="0"/></radialGradient></defs>';
    svg.innerHTML = defs + fac + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="34" fill="url(#givreG)"/>' + under.join('') + out.join('') +
      '<polygon points="' + hole.join(' ') + '" class="trou"/>';
  })();
})();
