/* Agia — maquette TV : borne d'arcade « PREMIÈRE LIGNE » (premier jet)
 *
 * 2D, rendu en 384×216 agrandi sans lissage (look 32 bits / borne). Tout est dessiné par le code (aucune image).
 * Fait : déplacements (gauche/droite, saut, accroupi, annulation de saut), couvercle-bouclier (2 impacts),
 *        ramasser / relancer lacrymo et désencerclement, adrénaline (esquives enchaînées), barre de repli,
 *        cri « ACAB », « Rassemblement », 4 types de CRS (matraque, bouclier, flashball, grenadier),
 *        3 niveaux + 3 boss, code de réduction (démo), mode survie + classement local.
 * Les réglages de difficulté sont dans NIVEAUX (plus bas).
 */
(function () {
  'use strict';
  var W = 384, H = 216, SOL = 186, G = 640;
  var cv = document.getElementById('jeu'), ctx = cv.getContext('2d');
  cv.width = W; cv.height = H;
  ctx.imageSmoothingEnabled = false;
  // la police pixel n'a pas de capitales accentuées lisibles : on retire les accents à l'écran
  var ft = ctx.fillText;
  ctx.fillText = function (t, x, y) { return ft.call(this, String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, ''), x, y); };
  var PIX = '"Press Start 2P", monospace';
  var REDUCE = window.AGIA_REDUCE;

  /* ---------------- Commandes (codes physiques : ZQSD en AZERTY = WASD en QWERTY) ---------------- */
  var ACT = {
    gauche: ['ArrowLeft', 'KeyA'], droite: ['ArrowRight', 'KeyD'], saut: ['ArrowUp', 'KeyW', 'Space'], bas: ['ArrowDown', 'KeyS'],
    bouclier: ['KeyK', 'ShiftLeft', 'ShiftRight'], prendre: ['KeyE'], desarmer: ['KeyF'], cri: ['KeyJ'], rass: ['KeyL'],
    pause: ['KeyP', 'Escape'], ok: ['Enter', 'NumpadEnter']
  };
  var down = {}, hit = {};
  function on(a) { return ACT[a].some(function (c) { return down[c]; }); }
  function tap(a) { return ACT[a].some(function (c) { return hit[c]; }); }
  var jeuActif = false;
  window.addEventListener('keydown', function (e) {
    if (!jeuActif || (e.target.closest && e.target.closest('input'))) return;
    if (!down[e.code]) hit[e.code] = true;
    down[e.code] = true;
    if (/Arrow|Space/.test(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { down[e.code] = false; });
  window.addEventListener('blur', function () { down = {}; if (etat === 'jeu') etat = 'pause'; });
  cv.addEventListener('click', function () { jeuActif = true; cv.focus(); document.body.classList.add('en-jeu'); });
  cv.addEventListener('focus', function () { jeuActif = true; });
  cv.addEventListener('blur', function () { jeuActif = false; });

  /* ---------------- Niveaux ---------------- */
  var NIVEAUX = [
    { n: 1, spawn: 2.7, max: 5, mix: { matraque: 0.35, bouclier: 0.25, flashball: 0.2, grenadier: 0.2 }, vit: 1, baton: 0, boss: 'arracheur', nomBoss: "L'ARRACHEUR DE MAINS" },
    { n: 2, spawn: 2.2, max: 6, mix: { matraque: 0.3, bouclier: 0.3, flashball: 0.2, grenadier: 0.2 }, vit: 1.15, baton: 0.45, boss: 'edenteur', nomBoss: "L'ÉDENTEUR" },
    { n: 3, spawn: 1.8, max: 7, mix: { matraque: 0.25, bouclier: 0.25, flashball: 0.3, grenadier: 0.2 }, vit: 1.3, baton: 0.5, boss: 'eborgneur', nomBoss: "L'ÉBORGNEUR" }
  ];
  var SURVIE = { n: 'S', spawn: 2.0, max: 6, mix: { matraque: 0.28, bouclier: 0.28, flashball: 0.24, grenadier: 0.2 }, vit: 1.15, baton: 0.5 };

  /* ---------------- État ---------------- */
  var etat = 'titre', niv = null, iNiv = 0, phase = 'ligne', tPhase = 0, msg = null, temps = 0, survieT = 0, score = 0, code = null;
  var P = null, ennemis = [], tirs = [], grenades = [], nuages = [], fx = [], couvercles = [], allies = [], boss = null, repli = 0, adr = 0, combo = 0, tSpawn = 0, tCouv = 0, secousse = 0;
  var params = new URLSearchParams(location.search);

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(mix) { var r = Math.random(), s = 0; for (var k in mix) { s += mix[k]; if (r < s) return k; } return 'matraque'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function nouveauNiveau(i) {
    iNiv = i; niv = i < 3 ? NIVEAUX[i] : SURVIE;
    P = { x: 60, y: SOL, vx: 0, vy: 0, sol: true, bas: false, face: 1, pv: 100, inv: 0, couv: 0, garde: false, tient: null, anim: 0, recul: 0 };
    ennemis = []; tirs = []; grenades = []; nuages = []; fx = []; couvercles = []; allies = []; boss = null;
    repli = 0; adr = 0; combo = 0; tSpawn = 1.2; tCouv = 6; secousse = 0; phase = 'ligne'; tPhase = 0; survieT = 0;
    if (i >= 3) { score = 0; }
    etat = 'jeu';
    annonce(i < 3 ? 'NIVEAU ' + niv.n : 'MODE SURVIE', i < 3 ? 'FAIS-LES REPLIER' : 'TIENS LE PLUS LONGTEMPS POSSIBLE', 2.2);
  }
  function annonce(a, b, d) { msg = { a: a, b: b || '', t: d || 2 }; }
  function texte(x, y, s, c) { fx.push({ k: 'txt', x: x, y: y, s: s, c: c || '#fff', t: 0.9 }); }

  /* ---------------- Actions défensives / dégâts ---------------- */
  function esquive(label) {
    combo++;
    adr = Math.min(100, adr + 5 + combo * 1.5);
    if (phase === 'ligne') repli = Math.min(100, repli + 1.6 + Math.min(combo, 8) * 0.45);
    score += 10 * combo;
    texte(P.x, P.y - 34, (label || 'ESQUIVE') + (combo > 1 ? ' x' + combo : ''), '#e8e4da');
  }
  function blesse(d, depuis, kb) {
    if (P.inv > 0 || etat !== 'jeu') return 'rien';
    var devant = (depuis - P.x) * P.face > 0;
    if (P.garde && P.couv > 0 && devant) {
      P.couv--;
      fx.push({ k: 'eclat', x: P.x + P.face * 8, y: P.y - 16, t: 0.3 });
      if (P.couv === 0) texte(P.x, P.y - 40, 'COUVERCLE DÉTRUIT', '#c8201c');
      esquive('BLOQUÉ');
      return 'bloque';
    }
    P.pv -= d; P.inv = 0.9; combo = 0; adr = Math.max(0, adr - 18);
    P.vx = (P.x < depuis ? -1 : 1) * (kb || 120); P.recul = 0.25;
    secousse = 0.2;
    fx.push({ k: 'flash', t: 0.12 });
    if (P.pv <= 0) { P.pv = 0; finPartie(); }
    return 'touche';
  }
  function boitePerso() { var h = P.bas ? 15 : 26; return { x: P.x - 5, y: P.y - h, w: 10, h: h }; }
  function dans(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }

  /* ---------------- Apparition des CRS ---------------- */
  function apparait(type) {
    var e = { type: type, x: W + 12 + rnd(0, 20), y: SOL, dir: -1, t: 0, etat: 'arrive', cd: rnd(0.5, 1.5), stun: 0, gel: 0, bouclier: type === 'bouclier', baton: type === 'matraque', h: 26 };
    if (type === 'flashball') e.poste = rnd(282, 318);
    if (type === 'grenadier') e.poste = rnd(330, 362);
    if (type === 'bouclier') { e.poste = null; e.aBaton = Math.random() < niv.baton; }
    ennemis.push(e);
  }

  /* ---------------- Grenades ---------------- */
  function lance(x, y, tx, type, ami, nonRenvoyable, T) {
    T = T || 1.05;
    grenades.push({ x: x, y: y, vx: (tx - x) / T, vy: (SOL - 2 - y - 0.5 * G * T * T) / T, type: type, ami: ami, nr: nonRenvoyable, posee: false, t: 0, rebond: 0 });
  }
  function explose(g) {
    if (g.type === 'lacry') {
      nuages.push({ x: g.x, y: SOL - 10, r: g.ami ? 40 : 26, t: 3.2, ami: g.ami });
    } else {
      fx.push({ k: 'boum', x: g.x, y: SOL - 8, t: 0.35 });
      secousse = Math.max(secousse, 0.15);
      var R = g.ami ? 44 : 30;
      if (g.ami) {
        var n = 0;
        ennemis.forEach(function (e) {
          if (Math.abs(e.x - g.x) < R) {
            n++; e.stun = Math.max(e.stun, 2);
            if (e.bouclier) { e.bouclier = false; fx.push({ k: 'vole', x: e.x, y: e.y - 18, vx: rnd(-40, 40), vy: -160, t: 1.2 }); }
          }
        });
        if (boss && Math.abs(boss.x - g.x) < R + 10) boss.stun = 1.2;
        if (phase === 'ligne') repli = Math.min(100, repli + 10 + n * 3);
        score += 50 + n * 20;
        texte(g.x, SOL - 40, 'LIGNES DÉSORGANISÉES', '#e8c25a');
      } else if (Math.abs(P.x - g.x) < R && P.y > SOL - 34) blesse(g.nr ? 16 : 18, g.x, 160);
    }
  }

  /* ---------------- Attaques spéciales ---------------- */
  function cri() {
    if (adr < 50) { texte(P.x, P.y - 34, 'ADRÉNALINE < 50', '#777'); return; }
    adr -= 50;
    tirs.length = 0;
    grenades = grenades.filter(function (g) { return g.ami; });
    nuages = nuages.filter(function (n) { return n.ami; });
    ennemis.forEach(function (e) { e.stun = Math.max(e.stun, 3); e.etat = e.etat === 'charge' ? 'recup' : e.etat; });
    if (boss) boss.stun = Math.max(boss.stun, 2);
    if (phase === 'ligne') repli = Math.min(100, repli + 14);
    score += 150;
    fx.push({ k: 'cri', x: P.x, y: P.y - 16, t: 1.1 });
    secousse = 0.35;
  }
  function rassemblement() {
    if (adr < 100) { texte(P.x, P.y - 34, 'ADRÉNALINE PLEINE REQUISE', '#777'); return; }
    if (allies.length) return;
    adr = 0;
    var front = ennemis.reduce(function (m, e) { return Math.min(m, e.x); }, boss ? boss.x : W - 40);
    var cible = clamp(front - 16, P.x + 20, W - 30);
    for (var i = 0; i < 4; i++) allies.push({ x: -10 - i * 14, y: SOL, cible: cible - i * 7, etat: 'court', t: 0, col: ['#2d2d33', '#5a2a24', '#2b3b2e', '#3a3a52'][i] });
    texte(P.x, P.y - 40, 'RASSEMBLEMENT !', '#c8201c');
    score += 200;
  }

  /* ---------------- Boss ---------------- */
  function entreBoss() {
    phase = 'boss';
    var b = { type: niv.boss, x: W + 20, y: SOL, dir: -1, etat: 'arrive', t: 0, stun: 0, h: 34 };
    if (b.type === 'arracheur') { b.mun = 24; b.max = 24; }
    if (b.type === 'edenteur') { b.end = 100; b.max = 100; }
    if (b.type === 'eborgneur') { b.mun = 30; b.max = 30; b.rafale = 0; }
    boss = b;
    annonce('BOSS', niv.nomBoss, 2.4);
  }
  function majBoss(dt) {
    var b = boss;
    b.t += dt;
    if (b.stun > 0) { b.stun -= dt; return; }
    if (b.etat === 'arrive') { b.x -= 50 * dt; if (b.x <= (b.type === 'edenteur' ? 320 : 336)) { b.etat = 'attente'; b.t = 0; } return; }
    if (b.etat === 'part') { b.x += 60 * dt; if (b.x > W + 30) { boss = null; finNiveau(); } return; }
    if (b.etat === 'epuise') { if (b.t > 2) { boss = null; finNiveau(); } return; }
    if (allies.length && allies[0].etat === 'melee') return;
    if (b.type === 'arracheur') {
      if (b.mun <= 0) { if (!grenades.length) { b.etat = 'part'; texte(b.x, SOL - 50, 'PLUS DE MUNITIONS', '#e8c25a'); } return; }
      if (b.t > 2.1) {
        b.t = 0;
        var n = Math.min(3, b.mun);
        for (var i = 0; i < n; i++) lance(b.x - 6, SOL - 30, clamp(P.x + rnd(-46, 46), 10, 300), Math.random() < 0.75 ? 'desenc' : 'lacry', false, true, rnd(0.85, 1.25));
        b.mun -= n;
      }
    } else if (b.type === 'edenteur') {
      if (b.etat === 'attente') { b.dir = P.x < b.x ? -1 : 1; if (b.t > 0.9) { b.etat = 'course'; b.t = 0; b.touche = false; b.passe = false; } }
      else if (b.etat === 'course') {
        var v = 250 + (100 - b.end) * 0.8;
        b.x += b.dir * v * dt;
        var pb = boitePerso();
        if (!b.touche && Math.abs(b.x - P.x) < 12) {
          if (P.y - (P.bas ? 15 : 26) < SOL - 30 && !P.sol && P.y < SOL - b.h + 6) { if (!b.passe) { b.passe = true; esquive('ESQUIVE'); } }
          else { b.touche = true; blesse(32, b.x - b.dir * 10, 220); }
        }
        if ((b.dir < 0 && b.x < 14) || (b.dir > 0 && b.x > W - 14)) {
          b.x = clamp(b.x, 14, W - 14); b.end -= 14; b.etat = 'attente'; b.t = 0;
          if (b.end <= 0) { b.end = 0; b.etat = 'epuise'; b.t = 0; annonce('ÉPUISÉ', "L'ÉDENTEUR N'EN PEUT PLUS", 1.8); }
        }
      }
    } else if (b.type === 'eborgneur') {
      if (b.mun <= 0) { if (!tirs.length) { b.etat = 'part'; texte(b.x, SOL - 50, 'CHARGEUR VIDE', '#e8c25a'); } return; }
      if (b.rafale > 0) {
        if (b.t > 0.2) { b.t = 0; b.rafale--; b.mun--; tireVers(b.x - 10, true); }
      } else if (b.t > 1.7) { b.t = 0; b.rafale = 3; }
    }
  }
  // l'éborgneur vise là où sera le joueur (y compris en plein saut)
  function tireVers(x0, predit) {
    var v = 270, dist = Math.abs(x0 - P.x), t = dist / v, y;
    if (!P.sol && predit) { y = Math.min(SOL - 8, P.y + P.vy * t + 0.5 * G * t * t) - 14; }
    else y = Math.random() < 0.5 ? SOL - 21 : SOL - 5;
    tirs.push({ x: x0, y: y, vx: -v, passe: false });
  }

  /* ---------------- Fin de niveau / partie ---------------- */
  function finNiveau() {
    if (iNiv < 2) { etat = 'inter'; annonce('NIVEAU ' + niv.n + ' TERMINÉ', 'ENTRÉE : NIVEAU SUIVANT', 99); }
    else { etat = 'victoire'; code = genCode(); afficheCode(code); }
  }
  function finPartie() {
    if (iNiv >= 3) { etat = 'fin-survie'; demandeNom(); }
    else etat = 'perdu';
  }
  function genCode() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = new Uint8Array(8), s = '';
    (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < 8; i++) s += A[b[i] % A.length];
    return 'AGIA-' + s.slice(0, 4) + '-' + s.slice(4);
  }

  /* ---------------- Mise à jour ---------------- */
  function maj(dt) {
    temps += dt;
    if (tap('pause') && (etat === 'jeu' || etat === 'pause')) etat = etat === 'jeu' ? 'pause' : 'jeu';
    if (etat === 'titre' && tap('ok')) nouveauNiveau(clamp((parseInt(params.get('niveau'), 10) || 1) - 1, 0, 3));
    else if (etat === 'perdu' && tap('ok')) nouveauNiveau(iNiv);
    else if (etat === 'inter' && tap('ok')) nouveauNiveau(iNiv + 1);
    else if (etat === 'victoire' && tap('ok')) nouveauNiveau(3);
    else if (etat === 'fin-survie' && tap('ok') && !document.activeElement.closest('form')) nouveauNiveau(3);
    if (msg) { msg.t -= dt; if (msg.t <= 0 && etat === 'jeu') msg = null; }
    fx = fx.filter(function (f) { f.t -= dt; if (f.k === 'vole') { f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; } if (f.k === 'txt') f.y -= 14 * dt; return f.t > 0; });
    if (secousse > 0) secousse -= dt;
    if (etat !== 'jeu') { hit = {}; return; }

    /* --- joueur --- */
    var p = P;
    p.inv = Math.max(0, p.inv - dt); p.recul = Math.max(0, p.recul - dt);
    p.garde = on('bouclier') && p.couv > 0;
    var vmax = p.garde ? 50 : (p.bas && p.sol ? 0 : 92);
    var dirx = (on('droite') ? 1 : 0) - (on('gauche') ? 1 : 0);
    if (p.recul <= 0) { p.vx = dirx * vmax; if (dirx && !p.garde) p.face = dirx; }
    if (tap('saut') && p.sol && !p.bas) { p.vy = -238; p.sol = false; }
    p.bas = on('bas');
    if (!p.sol && p.bas && p.vy < 340) p.vy = Math.max(p.vy, 0) + 900 * dt + 30; // annuler le saut : on retombe vite
    p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y >= SOL) { p.y = SOL; p.vy = 0; p.sol = true; } else p.sol = false;
    p.x = clamp(p.x, 8, W - 60);
    p.anim += Math.abs(p.vx) * dt;

    // ramasser / relancer
    if (tap('prendre')) {
      if (p.tient) {
        var cibleX = clamp(p.x + 150, p.x + 60, W - 20);
        var proche = ennemis.filter(function (e) { return e.x > p.x; }).sort(function (a, b) { return a.x - b.x; })[1] || ennemis[0];
        if (proche) cibleX = clamp(proche.x + 6, p.x + 40, W - 10);
        if (boss) cibleX = boss.x;
        lance(p.x + 6, p.y - 20, cibleX, p.tient, true, false, 0.9);
        p.tient = null;
      } else {
        var g = grenades.find(function (g) { return g.posee && !g.ami && !g.nr && Math.abs(g.x - p.x) < 16 && g.t < 1.1; });
        if (g) { p.tient = g.type; grenades.splice(grenades.indexOf(g), 1); esquive('RAMASSÉE'); }
        else {
          var c = couvercles.find(function (c) { return Math.abs(c.x - p.x) < 14; });
          if (c && p.couv === 0) { p.couv = 2; couvercles.splice(couvercles.indexOf(c), 1); texte(p.x, p.y - 34, 'COUVERCLE (2 IMPACTS)', '#e8e4da'); }
        }
      }
    }
    if (tap('cri')) cri();
    if (tap('rass')) rassemblement();
    if (tap('desarmer')) {
      var cib = ennemis.find(function (e) { return e.bouclier && Math.abs(e.x - p.x) < 26; });
      if (!cib) texte(p.x, p.y - 34, 'PERSONNE À DÉSARMER', '#777');
      else if (adr < 30) texte(p.x, p.y - 34, 'ADRÉNALINE < 30', '#777');
      else {
        adr -= 30; cib.bouclier = false; cib.stun = 1.2;
        fx.push({ k: 'vole', x: cib.x, y: cib.y - 18, vx: 60, vy: -170, t: 1.2 });
        if (phase === 'ligne') repli = Math.min(100, repli + 7);
        texte(cib.x, SOL - 40, 'DÉSARMÉ', '#e8c25a');
      }
    }

    /* --- apparitions --- */
    if (phase === 'ligne') {
      tSpawn -= dt;
      var maxE = niv.max + (iNiv >= 3 ? Math.floor(survieT / 25) : 0);
      if (tSpawn <= 0 && ennemis.length < maxE) {
        apparait(pick(niv.mix));
        tSpawn = niv.spawn / (iNiv >= 3 ? 1 + survieT / 90 : 1) * rnd(0.8, 1.2);
      }
      if (repli >= 100) {
        phase = 'repli'; tPhase = 0;
        ennemis.forEach(function (e) { e.etat = 'fuite'; e.stun = 0; });
        tirs.length = 0; grenades = grenades.filter(function (g) { return g.ami; });
        if (iNiv >= 3) { score += 500; annonce('VAGUE REPOUSSÉE', '+500', 2); } else annonce('LES CRS SE REPLIENT !', 'ILS SE RÉORGANISENT…', 2.4);
      }
    } else if (phase === 'repli') {
      tPhase += dt;
      if (tPhase > 2.6 && !ennemis.length) {
        if (iNiv >= 3) { phase = 'ligne'; repli = 0; }
        else entreBoss();
      }
    }
    if (iNiv >= 3) { survieT += dt; score += dt * 10; }
    tCouv -= dt;
    if (tCouv <= 0) { tCouv = 13; if (!couvercles.length && p.couv === 0) couvercles.push({ x: rnd(24, 200) }); }

    /* --- CRS --- */
    var vit = niv.vit * (iNiv >= 3 ? 1 + survieT / 240 : 1), gele = allies.some(function (a) { return a.etat === 'melee'; });
    ennemis.forEach(function (e) {
      e.t += dt;
      if (e.etat === 'fuite') { e.dir = 1; e.x += 120 * dt; return; }
      if (e.stun > 0) { e.stun -= dt; return; }
      if (gele && e.x > allies[0].x - 20) return;
      var dx = p.x - e.x, adx = Math.abs(dx);
      if (e.etat === 'arrive') { e.x -= 55 * vit * dt; if (e.x < W - 14) e.etat = 'actif'; return; }
      e.dir = dx < 0 ? -1 : 1;
      if (!e.bouclier && e.type === 'bouclier' && !e.baton) { // bouclier perdu sans matraque : il se replie
        if (e.aBaton) { e.baton = true; } else { e.etat = 'fuite'; if (phase === 'ligne') repli = Math.min(100, repli + 4); return; }
      }
      if (e.type === 'matraque' || (e.type === 'bouclier' && !e.bouclier) || e.mode === 'baton') majMatraque(e, dx, adx, dt, vit);
      else if (e.type === 'bouclier') majBouclier(e, dx, adx, dt, vit);
      else if (e.type === 'flashball') {
        if (e.x > e.poste) e.x -= 40 * dt; else {
          e.cd -= dt * vit;
          if (e.cd <= 0 && e.etat !== 'vise') { e.etat = 'vise'; e.t = 0; e.haut = Math.random() < 0.5; }
          if (e.etat === 'vise' && e.t > 0.55) { e.etat = 'actif'; e.cd = rnd(2.0, 2.8); tirs.push({ x: e.x - 10, y: e.haut ? SOL - 21 : SOL - 5, vx: -215 * vit, passe: false }); }
        }
      } else if (e.type === 'grenadier') {
        if (e.x > e.poste) e.x -= 40 * dt; else {
          e.cd -= dt * vit;
          if (e.cd <= 0) { e.cd = rnd(2.8, 3.8); e.lance = 0.3; lance(e.x - 4, SOL - 30, clamp(p.x + rnd(-24, 24), 10, 300), Math.random() < 0.5 ? 'lacry' : 'desenc', false, false, rnd(0.95, 1.25)); }
          if (e.lance) e.lance = Math.max(0, e.lance - dt);
        }
      }
    });
    ennemis = ennemis.filter(function (e) { return e.x < W + 30; });
    if (boss) majBoss(dt);

    /* --- tirs de flashball --- */
    var pb = boitePerso();
    tirs = tirs.filter(function (s) {
      s.x += s.vx * dt;
      if (s.x > pb.x - 2 && s.x < pb.x + pb.w + 2 && s.y > pb.y && s.y < pb.y + pb.h) { blesse(13, s.x + 20, 110); return false; }
      if (!s.passe && s.x < p.x - 8) { s.passe = true; if (Math.abs(s.y - (p.y - 13)) < 26) esquive(); }
      return s.x > -10;
    });

    /* --- grenades --- */
    grenades = grenades.filter(function (g) {
      if (!g.posee) {
        g.vy += G * dt; g.x += g.vx * dt; g.y += g.vy * dt;
        if (g.y >= SOL - 2) {
          g.y = SOL - 2;
          if (g.rebond < 1 && !g.ami) { g.rebond++; g.vy *= -0.3; g.vx *= 0.4; }
          else { g.posee = true; g.t = 0; }
        }
        return true;
      }
      g.t += dt;
      var delai = g.ami ? 0.45 : (g.type === 'lacry' ? 1.2 : 1.5);
      if (g.t > delai) {
        explose(g);
        if (!g.ami && Math.abs(P.x - g.x) > 30) esquive();
        return false;
      }
      return true;
    });
    /* --- nuages lacrymogènes --- */
    nuages = nuages.filter(function (n) {
      n.t -= dt;
      if (n.ami) {
        ennemis.forEach(function (e) {
          if (e.etat !== 'fuite' && Math.abs(e.x - n.x) < n.r) {
            e.etat = 'fuite'; if (phase === 'ligne') repli = Math.min(100, repli + 6); score += 30;
            texte(e.x, SOL - 36, 'REPLI', '#9fd0a0');
          }
        });
      } else if (Math.abs(P.x - n.x) < n.r && P.inv <= 0) { P.pv -= 9 * dt; combo = 0; if (P.pv <= 0) { P.pv = 0; finPartie(); } }
      return n.t > 0;
    });
    /* --- rassemblement --- */
    allies = allies.filter(function (a) {
      a.t += dt;
      if (a.etat === 'court') { a.x += 210 * dt; if (a.x >= a.cible) { a.x = a.cible; if (allies.every(function (b) { return b.etat !== 'court' || b.x >= b.cible; })) allies.forEach(function (b) { b.etat = 'melee'; b.t = 0; }); } }
      else if (a.etat === 'melee') { if (phase === 'ligne') repli = Math.min(100, repli + 5 * dt / allies.length * 1); if (a.t > 5) { a.etat = 'coups'; a.t = 0; } }
      else if (a.etat === 'coups') { if (a.t > 0.8) { a.etat = 'fuite'; a.t = 0; } }
      else if (a.etat === 'fuite') { a.x -= 170 * dt; }
      return a.x > -30;
    });
    if (allies.length && allies[0].etat === 'melee' && allies[0].t < dt * 1.5 && phase === 'ligne') { repli = Math.min(100, repli + 8); }
    hit = {};
  }

  function majMatraque(e, dx, adx, dt, vit) {
    if (e.etat === 'arme') {
      if (e.t > 0.38) {
        e.etat = 'recup'; e.t = 0;
        var pb = boitePerso();
        if (Math.abs(P.x - e.x) < 19 && P.y > SOL - 22) blesse(14, e.x, 140);
        else if (Math.abs(P.x - e.x) < 46) esquive();
      }
      return;
    }
    if (e.etat === 'recup') { if (e.t > 1.1) { e.etat = 'actif'; } return; }
    if (adx > 15) e.x += e.dir * 58 * vit * dt;
    else if (P.y > SOL - 22) { e.etat = 'arme'; e.t = 0; }
    // saut par-dessus
    if (e.cote && e.cote !== Math.sign(dx) && !P.sol) esquive('PAR-DESSUS');
    e.cote = Math.sign(dx);
  }
  function majBouclier(e, dx, adx, dt, vit) {
    if (e.aBaton && !e.mode && adx < 30 && P.sol && Math.random() < 0.004) { e.mode = 'baton'; e.baton = true; texte(e.x, SOL - 40, 'MATRAQUE', '#c8201c'); return; }
    if (e.etat === 'actif') {
      if (adx > 64) e.x += e.dir * 36 * vit * dt;
      else { e.etat = 'prepare'; e.t = 0; }
    } else if (e.etat === 'prepare') {
      if (e.t > 0.5) { e.etat = 'charge'; e.t = 0; e.aTouche = false; e.cote = Math.sign(dx); }
    } else if (e.etat === 'charge') {
      e.x += e.dir * 175 * vit * dt;
      if (!e.aTouche && Math.abs(P.x - e.x) < 11) {
        if (P.y < SOL - 22) {
          if (Math.random() < 0.3 + 0.12 * Math.min(iNiv, 2)) { // bouclier incliné vers le haut : renvoyé
            e.aTouche = true; P.vy = -160; P.vx = -e.dir * -1 * 0 + (P.x < e.x ? -150 : 150); P.recul = 0.35; blesse(6, e.x, 150);
            texte(e.x, SOL - 44, 'BOUCLIER LEVÉ', '#c8201c');
          }
        } else { e.aTouche = true; blesse(10, e.x, 230); }
      }
      if (e.t > 0.6) { if (!e.aTouche) esquive(); e.etat = 'recup'; e.t = 0; }
    } else if (e.etat === 'recup') {
      e.x -= e.dir * 25 * dt;
      if (e.t > 1.3) e.etat = 'actif';
    }
  }

  /* ---------------- Dessin ---------------- */
  var fond = document.createElement('canvas'); fond.width = W; fond.height = H;
  (function dessineFond() {
    var x = fond.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, SOL);
    g.addColorStop(0, '#07080c'); g.addColorStop(0.7, '#171a22'); g.addColorStop(1, '#2a2220');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var seed = 7; function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    // immeubles haussmanniens au loin
    for (var bx = -10; bx < W; bx += 58 + Math.floor(r() * 16)) {
      var bh = 92 + Math.floor(r() * 30), bw = 56 + Math.floor(r() * 12), top = SOL - 16 - bh;
      x.fillStyle = '#1c1e24'; x.fillRect(bx, top, bw, bh + 16);
      x.fillStyle = '#23262e'; x.fillRect(bx, top - 8, bw, 8); // toit zinc
      x.fillStyle = '#14161b'; x.fillRect(bx, top + 30, bw, 2); x.fillRect(bx, top + 62, bw, 2); // balcons
      for (var wy = top + 8; wy < SOL - 34; wy += 16) for (var wx = bx + 6; wx < bx + bw - 6; wx += 12) {
        var lit = r() < 0.18;
        x.fillStyle = lit ? (r() < 0.5 ? '#c79a55' : '#8a6a3d') : '#0d0e12';
        x.fillRect(wx, wy, 6, 10);
      }
      // affiches collées en bas des façades
      if (r() < 0.6) { x.fillStyle = r() < 0.3 ? '#8f1a17' : '#b9b4a8'; x.fillRect(bx + 8 + Math.floor(r() * 20), SOL - 40, 14, 18); }
    }
    // réverbères
    [70, 230, 350].forEach(function (lx) {
      x.fillStyle = '#0c0c0e'; x.fillRect(lx, SOL - 70, 2, 70);
      x.fillStyle = '#e6b06a'; x.fillRect(lx - 3, SOL - 74, 8, 5);
      var rg = x.createRadialGradient(lx + 1, SOL - 70, 2, lx + 1, SOL - 40, 60);
      rg.addColorStop(0, 'rgba(230,170,100,0.28)'); rg.addColorStop(1, 'rgba(230,170,100,0)');
      x.fillStyle = rg; x.fillRect(lx - 60, SOL - 120, 120, 120);
    });
    // chaussée pavée
    x.fillStyle = '#26252a'; x.fillRect(0, SOL, W, H - SOL);
    x.fillStyle = '#1b1a1f';
    for (var py = SOL + 3; py < H; py += 5) for (var px = (py % 10 ? 0 : 4); px < W; px += 8) x.fillRect(px, py, 1, 4);
    for (py = SOL + 2; py < H; py += 5) x.fillRect(0, py, W, 1);
    x.fillStyle = '#3a3a40'; x.fillRect(0, SOL, W, 1);
  })();

  function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
  function perso(x, y, o) {
    // o : { h, haut, bas, tete, casque, visiere, bandana, face, accroupi, pas }
    var h = o.accroupi ? 16 : (o.h || 26), f = o.face, s = h / 26;
    var jamb = o.accroupi ? 4 : Math.round(10 * s), pas = Math.sin(o.pas || 0) * 2;
    rect(x - 4, y - jamb, 3, jamb + (o.accroupi ? 0 : pas * 0.5), o.bas); rect(x + 1, y - jamb, 3, jamb - (o.accroupi ? 0 : pas * 0.5), o.bas);
    rect(x - 5, y - 1, 4, 1, o.pied || '#111'); rect(x + 1, y - 1, 4, 1, o.pied || '#111');
    var tronc = o.accroupi ? 7 : Math.round(10 * s), ty = y - jamb - tronc;
    rect(x - 5, ty, 10, tronc, o.haut);
    rect(x - 5, ty, 10, 1, o.hautClair || o.haut);
    var tete = o.accroupi ? 5 : Math.round(6 * s), hy = ty - tete;
    rect(x - 3, hy, 6, tete, o.peau || '#b08a6a');
    if (o.casque) { rect(x - 4, hy - 2, 8, 4, o.casque); rect(x - 4 + (f > 0 ? 3 : 0), hy + 1, 5, 2, o.visiere || '#6f8fae'); }
    if (o.capuche) { rect(x - 4, hy - 1, 8, 3, o.haut); rect(x - 4, hy, 2, tete, o.haut); }
    if (o.bandana) rect(x - 3, hy + 3, 6, 2, '#c8201c');
    return { ty: ty, hy: hy };
  }
  var CRS = { haut: '#1d2738', hautClair: '#2e3b52', bas: '#161d2a', casque: '#2c3648', visiere: '#7d9cbc', peau: '#a7826a' };

  function dessine() {
    var sx = 0, sy = 0;
    if (secousse > 0 && !REDUCE) { sx = rnd(-2, 2); sy = rnd(-1.5, 1.5); }
    ctx.setTransform(1, 0, 0, 1, Math.round(sx), Math.round(sy));
    ctx.drawImage(fond, 0, 0);
    if (etat === 'titre') { titre(); ctx.setTransform(1, 0, 0, 1, 0, 0); return; }

    // nuages de gaz (derrière)
    nuages.forEach(function (n) {
      var a = Math.min(1, n.t) * (n.ami ? 0.32 : 0.4);
      for (var i = 0; i < 7; i++) {
        var ox = Math.sin(temps * 1.3 + i * 2) * n.r * 0.6, oy = Math.cos(temps + i) * 4;
        ctx.fillStyle = 'rgba(' + (n.ami ? '170,200,170' : '200,205,190') + ',' + a + ')';
        ctx.beginPath(); ctx.arc(n.x + ox, n.y - 6 + oy - i, n.r * 0.45, 0, 7); ctx.fill();
      }
    });
    couvercles.forEach(function (c) { rect(c.x - 6, SOL - 3, 12, 3, '#6c7078'); rect(c.x - 2, SOL - 5, 4, 2, '#4a4d54'); if (Math.sin(temps * 6) > 0) rect(c.x - 1, SOL - 9, 2, 2, '#e8e4da'); });

    // CRS
    ennemis.forEach(function (e) { dessineCRS(e); });
    if (boss) dessineBoss(boss);

    // joueur
    if (etat !== 'perdu' || Math.sin(temps * 10) > 0) {
      if (!(P.inv > 0 && Math.sin(temps * 40) > 0)) {
        var r = perso(P.x, P.y, { haut: '#1b1b1e', hautClair: '#303036', bas: '#3c4a63', pied: '#ddd', capuche: true, bandana: true, face: P.face, accroupi: P.bas && P.sol, pas: P.anim * 0.25 });
        if (P.couv > 0) {
          if (P.garde) { rect(P.x + P.face * 7 - 1, r.ty - 6, 3, 18, '#7a7e86'); rect(P.x + P.face * 7 - 1 + (P.face > 0 ? 2 : 0), r.ty - 6, 1, 18, '#a8acb4'); }
          else rect(P.x - P.face * 7 - 1, r.ty + 1, 2, 10, '#6c7078');
        }
        if (P.tient) rect(P.x + P.face * 5, r.ty - 3, 3, 4, P.tient === 'lacry' ? '#8fb28c' : '#3d3f45');
      }
    }
    // alliés (mêlée façon rugby)
    allies.forEach(function (a, i) {
      var pousse = a.etat === 'melee' ? Math.sin(temps * 8 + i) : 0;
      perso(a.x + pousse, a.y, { haut: a.col, bas: '#2b3140', capuche: true, face: 1, accroupi: a.etat === 'melee' || a.etat === 'coups', pas: a.x * 0.3 });
    });
    // grenades
    grenades.forEach(function (g) {
      var c = g.type === 'lacry' ? '#8fb28c' : '#3d3f45';
      rect(g.x - 2, g.y - 3, 4, 4, c);
      if (g.nr) { ctx.strokeStyle = '#c8201c'; ctx.strokeRect(Math.round(g.x) - 2.5, Math.round(g.y) - 3.5, 5, 5); }
      if (g.posee && !g.ami && !g.nr && Math.sin(temps * 14) > 0) rect(g.x - 1, g.y - 7, 2, 2, '#e8e4da');
      if (g.type === 'lacry' && !g.ami) rect(g.x - 1 + Math.sin(temps * 9) * 2, g.y - 6, 2, 2, 'rgba(220,220,210,0.6)');
    });
    tirs.forEach(function (s) { rect(s.x - 3, s.y - 1, 5, 3, '#e8e4da'); rect(s.x + 2, s.y, 6, 1, 'rgba(232,228,218,0.35)'); });

    // effets
    fx.forEach(function (f) {
      if (f.k === 'txt') { ctx.font = '6px ' + PIX; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(f.s, f.x + 1, f.y + 1); ctx.fillStyle = f.c; ctx.fillText(f.s, f.x, f.y); }
      else if (f.k === 'boum') { ctx.fillStyle = 'rgba(255,220,160,' + f.t * 2 + ')'; ctx.beginPath(); ctx.arc(f.x, f.y, 30 * (1 - f.t * 2) + 6, 0, 7); ctx.fill(); }
      else if (f.k === 'eclat') { rect(f.x - 2, f.y - 6, 1, 3, '#fff'); rect(f.x + 2, f.y + 2, 1, 3, '#fff'); }
      else if (f.k === 'vole') { rect(f.x - 3, f.y - 8, 6, 16, 'rgba(150,170,190,0.7)'); }
      else if (f.k === 'flash' && !REDUCE) { ctx.fillStyle = 'rgba(200,32,28,0.18)'; ctx.fillRect(0, 0, W, H); }
      else if (f.k === 'cri') {
        var k = 1 - f.t / 1.1;
        ctx.strokeStyle = 'rgba(232,228,218,' + (1 - k) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(f.x, f.y, 10 + k * 260, 0, 7); ctx.stroke(); ctx.lineWidth = 1;
        ctx.font = (16 + Math.round(k * 8)) + 'px ' + PIX; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(200,32,28,' + (1 - k) + ')'; ctx.fillText('ACAB', W / 2 + 2, 92);
        ctx.fillStyle = 'rgba(232,228,218,' + (1 - k) + ')'; ctx.fillText('ACAB', W / 2, 90);
      }
    });
    hud();
    if (msg) bandeau(msg.a, msg.b);
    if (etat === 'pause') bandeau('PAUSE', 'P OU ÉCHAP POUR REPRENDRE');
    if (etat === 'perdu') bandeau('INTERPELLÉ', 'ENTRÉE : REJOUER LE NIVEAU ' + niv.n);
    if (etat === 'victoire') bandeau('LES 3 NIVEAUX SONT PASSÉS', 'TON CODE : ' + code, 'ENTRÉE : MODE SURVIE');
    if (etat === 'fin-survie') bandeau('FIN · ' + Math.floor(score) + ' PTS', 'NOTE TON NOM À DROITE', 'ENTRÉE : REJOUER');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function dessineCRS(e) {
    var o = Object.assign({ face: e.dir, pas: e.x * 0.25 }, CRS);
    if (e.stun > 0) o.accroupi = false;
    var r = perso(e.x, e.y, o);
    var f = e.dir;
    if (e.bouclier && e.mode !== 'baton') {
      var leve = e.etat === 'charge' && P.y < SOL - 20;
      rect(e.x + f * 7 - 1, r.ty - (leve ? 12 : 6), 3, 22, 'rgba(160,180,200,0.55)');
      rect(e.x + f * 7, r.ty - (leve ? 12 : 6), 1, 22, 'rgba(220,230,240,0.7)');
      if (e.etat === 'prepare' && Math.sin(temps * 30) > 0) rect(e.x + f * 7 - 1, r.ty - 8, 3, 2, '#c8201c');
    }
    if (e.mode === 'baton' && e.bouclier) rect(e.x - f * 6, r.ty, 2, 12, 'rgba(160,180,200,0.5)');
    if (e.baton || e.mode === 'baton') {
      if (e.etat === 'arme') rect(e.x + f * 2, r.ty - 9, 2, 10, '#0a0a0a'); else rect(e.x + f * 6, r.ty + 3, 8 * (f > 0 ? 1 : -1) > 0 ? 8 : 8, 2, '#0a0a0a');
    }
    if (e.type === 'flashball') {
      rect(e.x + (f > 0 ? 4 : -12), r.ty + 3, 8, 3, '#0e0e10');
      if (e.etat === 'vise' && Math.sin(temps * 30) > 0) rect(e.x + (f > 0 ? 12 : -14), r.ty + 4, 2, 1, '#ff3b2f');
    }
    if (e.type === 'grenadier') {
      rect(e.x - 6, r.ty + 2, 2, 6, '#3b2f20');
      if (e.lance) rect(e.x + f * 3, r.ty - 8, 2, 8, CRS.haut);
    }
    if (e.stun > 0) etoiles(e.x, r.hy - 4);
  }
  function dessineBoss(b) {
    var base = Object.assign({}, CRS, { h: 34, face: b.dir, pas: b.x * 0.3 });
    if (b.type === 'arracheur') base.haut = '#232b3a';
    if (b.type === 'edenteur') { base.haut = '#2a2230'; }
    if (b.type === 'eborgneur') { base.haut = '#1a2230'; base.visiere = '#c8201c'; }
    if (b.etat === 'epuise') base.accroupi = true;
    var r = perso(b.x, b.y, base);
    if (b.type === 'arracheur') { rect(b.x - 8, r.ty + 2, 4, 10, '#3b2f20'); for (var i = 0; i < 3; i++) rect(b.x - 8, r.ty + 3 + i * 3, 4, 2, '#3d3f45'); }
    if (b.type === 'edenteur') { rect(b.x - 6, r.ty + 8, 3, 3, '#c8201c'); rect(b.x + 3, r.ty + 8, 3, 3, '#c8201c'); }
    if (b.type === 'eborgneur') { rect(b.x + (b.dir > 0 ? 4 : -16), r.ty + 4, 12, 3, '#0e0e10'); rect(b.x + (b.dir > 0 ? 8 : -12), r.ty + 1, 4, 3, '#0e0e10'); }
    if (b.stun > 0) etoiles(b.x, r.hy - 4);
  }
  function etoiles(x, y) { for (var i = 0; i < 3; i++) { var a = temps * 6 + i * 2.1; rect(x + Math.cos(a) * 6, y + Math.sin(a) * 2, 2, 2, '#e8c25a'); } }
  function barre(x, y, w, v, c, label, marques) {
    rect(x - 1, y - 1, w + 2, 6, '#000'); rect(x, y, w, 4, '#2a2a2e'); rect(x, y, Math.round(w * clamp(v, 0, 1)), 4, c);
    (marques || []).forEach(function (m) { rect(x + Math.round(w * m), y - 1, 1, 6, '#000'); });
    ctx.font = '5px ' + PIX; ctx.textAlign = 'left'; ctx.fillStyle = '#e8e4da'; ctx.fillText(label, x, y - 3);
  }
  function hud() {
    barre(8, 12, 70, P.pv / 100, '#c8201c', 'VIE');
    barre(90, 12, 80, adr / 100, adr >= 100 ? '#ffe27a' : '#c9a23a', 'ADRÉNALINE  J:50  L:100', [0.5]);
    if (phase === 'boss' && boss) {
      var v = boss.type === 'edenteur' ? boss.end / boss.max : boss.mun / boss.max;
      barre(250, 12, 126, v, '#7d9cbc', boss.type === 'edenteur' ? 'ENDURANCE DU BOSS' : 'MUNITIONS DU BOSS');
    } else barre(250, 12, 126, repli / 100, '#7d9cbc', iNiv >= 3 ? 'VAGUE (REPLI)' : 'REPLI DES CRS');
    ctx.font = '6px ' + PIX; ctx.textAlign = 'center'; ctx.fillStyle = '#8d8a84';
    ctx.fillText(iNiv >= 3 ? 'SURVIE ' + Math.floor(survieT) + 'S · ' + Math.floor(score) : 'NIV ' + niv.n + (phase === 'boss' ? ' · ' + niv.nomBoss : ''), 213, 28);
    if (P.couv > 0) { ctx.textAlign = 'left'; ctx.fillText('COUVERCLE ' + P.couv, 8, 28); }
    if (P.tient) { ctx.textAlign = 'left'; ctx.fillStyle = '#e8e4da'; ctx.fillText('E : RELANCER', 8, 36); }
  }
  function bandeau(a, b, c) {
    ctx.fillStyle = 'rgba(5,5,6,0.78)'; ctx.fillRect(0, 70, W, c ? 66 : 54);
    ctx.textAlign = 'center';
    ctx.font = '12px ' + PIX; ctx.fillStyle = '#c8201c'; ctx.fillText(a, W / 2 + 1, 94); ctx.fillStyle = '#e8e4da'; ctx.fillText(a, W / 2, 93);
    ctx.font = '7px ' + PIX; ctx.fillStyle = '#e8e4da'; ctx.fillText(b, W / 2, 112);
    if (c) { ctx.fillStyle = '#8d8a84'; ctx.fillText(c, W / 2, 128); }
  }
  function titre() {
    ctx.fillStyle = 'rgba(5,5,6,0.6)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = '22px ' + PIX; ctx.fillStyle = '#c8201c'; ctx.fillText('PREMIÈRE', W / 2 + 2, 64); ctx.fillText('LIGNE', W / 2 + 2, 92);
    ctx.fillStyle = '#e8e4da'; ctx.fillText('PREMIÈRE', W / 2, 62); ctx.fillText('LIGNE', W / 2, 90);
    ctx.font = '7px ' + PIX; ctx.fillStyle = '#8d8a84'; ctx.fillText('MANIFESTANT  VS  CRS · 3 NIVEAUX · SURVIE', W / 2, 114);
    if (Math.sin(temps * 4) > -0.2) { ctx.fillStyle = '#e8e4da'; ctx.fillText(jeuActif ? 'APPUIE SUR ENTRÉE' : 'CLIQUE ICI PUIS ENTRÉE', W / 2, 150); }
    perso(150, SOL, { haut: '#1b1b1e', bas: '#3c4a63', pied: '#ddd', capuche: true, bandana: true, face: 1 });
    for (var i = 0; i < 4; i++) perso(230 + i * 16, SOL, Object.assign({ face: -1 }, CRS));
  }

  /* ---------------- Boucle ---------------- */
  var last = 0;
  function boucle(now) {
    var dt = Math.min(1 / 30, (now - last) / 1000 || 0);
    last = now;
    maj(dt);
    dessine();
    requestAnimationFrame(boucle);
  }
  var startFont = document.fonts && document.fonts.load ? document.fonts.load('8px "Press Start 2P"') : Promise.resolve();
  startFont.then(function () { requestAnimationFrame(boucle); }, function () { requestAnimationFrame(boucle); });

  /* ---------------- Code de réduction et classement (HTML, à droite de la borne) ---------------- */
  function afficheCode(c) {
    var box = document.getElementById('code');
    box.hidden = false;
    document.getElementById('codeValeur').textContent = c;
  }
  var CLE = 'agia-arcade-classement';
  function classement() { try { return JSON.parse(localStorage.getItem(CLE)) || []; } catch (e) { return []; } }
  function afficheClassement() {
    var ol = document.getElementById('classement'), L = classement();
    ol.innerHTML = L.length ? '' : '<li class="vide">Personne pour l\'instant</li>';
    L.forEach(function (r) { var li = document.createElement('li'); li.innerHTML = '<span>' + r.nom.replace(/[<>&]/g, '') + '</span><b>' + r.score + '</b>'; ol.appendChild(li); });
  }
  function demandeNom() {
    var f = document.getElementById('formNom');
    f.hidden = false;
    document.getElementById('scoreFinal').textContent = Math.floor(score) + ' pts';
    var inp = document.getElementById('nom'); inp.value = ''; setTimeout(function () { inp.focus(); }, 50);
  }
  document.getElementById('formNom').addEventListener('submit', function (e) {
    e.preventDefault();
    var nom = (document.getElementById('nom').value || '???').toUpperCase().replace(/[^A-Z0-9ÉÈÀÇ\-_.]/g, '').slice(0, 8) || '???';
    var L = classement(); L.push({ nom: nom, score: Math.floor(score) });
    L.sort(function (a, b) { return b.score - a.score; }); L = L.slice(0, 10);
    try { localStorage.setItem(CLE, JSON.stringify(L)); } catch (err) {}
    this.hidden = true; afficheClassement(); cv.focus();
  });
  document.getElementById('copier').addEventListener('click', function () {
    if (navigator.clipboard) navigator.clipboard.writeText(code || '');
    this.textContent = 'COPIÉ';
  });
  afficheClassement();
  if (params.has('debug')) window.__arcade = { get P() { return P; }, get ennemis() { return ennemis; }, get etat() { return etat; }, set repli(v) { repli = v; }, get repli() { return repli; }, set adr(v) { adr = v; }, finNiveau: function () { finNiveau(); }, get boss() { return boss; } };
})();
