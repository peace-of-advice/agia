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
      x.fillStyle = RED; x.font = '700 22px ' + MONO; x.fillText('SÉANCE UNIQUE : LE VLOG', 256, 450);
      corner(x, o, true);
    },
    club: function (x, o) {
      x.fillStyle = '#6f1210'; x.fillRect(0, 0, 512, 512);
      x.strokeStyle = 'rgba(0,0,0,0.55)';
      for (var r = 30; r < 170; r += 9) { x.lineWidth = r % 2 ? 2 : 4; x.beginPath(); x.arc(256, 190, r, 0, 7); x.stroke(); }
      x.fillStyle = '#0c0b0b'; x.beginPath(); x.arc(256, 190, 26, 0, 7); x.fill();
      x.fillStyle = '#0c0b0b'; x.textAlign = 'center'; fit(x, 'LA BOÎTE', '900 #px ' + STENCIL, 440, 140); x.fillText('LA BOÎTE', 256, 430);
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
   * sinon le zoom d'arrivée ne démarre qu'une fois la première image 3D prête (rien de lourd pendant l'animation) */
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches, sortie = null;
  try { sortie = sessionStorage.getItem('agia-sortie'); sessionStorage.removeItem('agia-sortie'); } catch (er) {}
  if (sortie) document.documentElement.classList.add('retour');
  var estPret = false;
  function pret() { if (estPret) return; estPret = true; requestAnimationFrame(function () { document.documentElement.classList.add('pret'); }); }
  setTimeout(pret, 2500);                         // sans WebGL, ou machine très lente : on n'attend pas plus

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
    a.innerHTML = '<span class="chaines__ch">' + o.ch + '</span><span class="chaines__nom">' + o.label + '</span><span class="chaines__desc">' + o.desc + '</span>';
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
    try { sessionStorage.setItem('agia-sortie', O[cur].id); } catch (er) {}
    var pf = document.createElement('link'); pf.rel = 'prefetch'; pf.href = href; document.head.appendChild(pf);   // la page du lieu se charge pendant le trajet
    engine.enter(cur, function () { location.href = href; });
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

  /* ---------- Verre brisé : impact, rayons, cercles irréguliers, éclats (dessin différent à chaque visite) ---------- */
  (function () {
    var svg = $('verre'), r = rng((Math.random() * 1e9) | 0), NS = 'http://www.w3.org/2000/svg';
    var cx = 130 + r() * 70, cy = 120 + r() * 80, out = '';
    var rays = [], n = 15;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 + (r() - 0.5) * 0.35, pts = [], d = 0, x = cx, y = cy;
      var len = 260 + r() * 600;
      while (d < len) { var st = 18 + r() * 40; d += st; a += (r() - 0.5) * 0.22; x += Math.cos(a) * st; y += Math.sin(a) * st * 0.95; pts.push([x, y]); }
      rays.push(pts);
      var line = cx + ',' + cy + ' ' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      // tranche sombre légèrement décalée, puis arête claire
      out += '<polyline points="' + line + '" class="o" transform="translate(0.6,0.8)"/><polyline points="' + line + '" class="f"/>';
      // petites fissures secondaires qui partent du rayon
      for (var b = 2; b < pts.length - 1; b += 2 + Math.floor(r() * 3)) {
        if (r() < 0.45) continue;
        var ba = a + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.7), bx = pts[b][0], by = pts[b][1], bp = [bx.toFixed(1) + ',' + by.toFixed(1)];
        for (var s2 = 0, bl = 20 + r() * 60; s2 < bl; s2 += 10) { ba += (r() - 0.5) * 0.4; bx += Math.cos(ba) * 10; by += Math.sin(ba) * 10; bp.push(bx.toFixed(1) + ',' + by.toFixed(1)); }
        out += '<polyline points="' + bp.join(' ') + '" class="f f--b"/>';
      }
    }
    // cercles concentriques brisés entre rayons voisins
    [22, 48, 85, 140].forEach(function (rad, ri) {
      for (var j = 0; j < n; j++) {
        if (r() < 0.25 + ri * 0.12) continue;
        var A = rays[j], B = rays[(j + 1) % n];
        var ia = Math.min(A.length - 1, Math.floor(rad / 30)), ib = Math.min(B.length - 1, Math.floor(rad / 30 + (r() - 0.5)));
        if (ib < 0) ib = 0;
        out += '<line x1="' + A[ia][0].toFixed(1) + '" y1="' + A[ia][1].toFixed(1) + '" x2="' + B[ib][0].toFixed(1) + '" y2="' + B[ib][1].toFixed(1) + '" class="f f--c"/>';
      }
    });
    // trou au point d'impact + éclats plus clairs
    var hole = [];
    for (i = 0; i < 11; i++) { var aa = i / 11 * Math.PI * 2, rr = 14 + r() * 22; hole.push((cx + Math.cos(aa) * rr).toFixed(1) + ',' + (cy + Math.sin(aa) * rr).toFixed(1)); }
    // verre pilé autour de l'impact (blanchi), puis le trou
    out = '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="62" class="givre"/>' + out + '<polygon points="' + hole.join(' ') + '" class="trou"/>';
    // micro-fêlures serrées autour du trou
    for (i = 0; i < 26; i++) {
      var ma = r() * Math.PI * 2, m0 = 16 + r() * 14, m1 = m0 + 8 + r() * 26;
      out += '<line x1="' + (cx + Math.cos(ma) * m0).toFixed(1) + '" y1="' + (cy + Math.sin(ma) * m0).toFixed(1) + '" x2="' + (cx + Math.cos(ma + 0.1) * m1).toFixed(1) + '" y2="' + (cy + Math.sin(ma + 0.1) * m1).toFixed(1) + '" class="f f--b"/>';
    }
    for (i = 0; i < 6; i++) {
      var j2 = Math.floor(r() * n), P = rays[j2], Q = rays[(j2 + 1) % n], k2 = 1 + Math.floor(r() * 3);
      if (!P[k2 + 1] || !Q[k2 + 1]) continue;
      out = '<polygon class="eclat" points="' + [P[k2], P[k2 + 1], Q[k2 + 1], Q[k2]].map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>' + out;
    }
    var defs = '<defs><radialGradient id="givreG"><stop offset="0" stop-color="#e8eef4" stop-opacity="0.32"/><stop offset="0.45" stop-color="#e8eef4" stop-opacity="0.1"/><stop offset="1" stop-color="#e8eef4" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="eclatG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dfe8f2" stop-opacity="0.16"/><stop offset="0.6" stop-color="#dfe8f2" stop-opacity="0.03"/><stop offset="1" stop-color="#dfe8f2" stop-opacity="0.1"/></linearGradient></defs>';
    svg.innerHTML = defs + out;
  })();
})();
