/* Agia — maquette TV : boutique ALL.AVAILABLE (catalogue, fiche, panier local — aucun paiement) */
(function () {
  'use strict';
  var PIECES = window.AGIA_PIECES || [], A_VENIR = window.AGIA_A_VENIR || [];
  var CLE = 'agia-panier';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function parId(id) { return PIECES.find(function (p) { return p.id === id; }); }

  /* ---------- panier (mémoire du navigateur) ---------- */
  var panier = [];
  try { panier = JSON.parse(localStorage.getItem(CLE) || '[]').filter(parId); } catch (e) { panier = []; }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(panier)); } catch (e) {} }
  function majPanier() {
    $('nbPanier').textContent = panier.length;
    $('panierListe').innerHTML = panier.map(function (id) {
      var p = parId(id);
      return '<li><img src="' + p.face + '" alt=""><div><b>' + esc(p.n) + '</b><span>' + esc(p.matiere) + '</span><span>' + esc(p.prix) + '</span></div>' +
        '<button type="button" data-retirer="' + p.id + '" aria-label="Retirer ' + esc(p.n) + ' du panier">Retirer</button></li>';
    }).join('');
    $('panierVide').hidden = panier.length > 0;
    $('panierTotal').textContent = panier.length ? '[à calculer selon les prix]' : '—';
    $('commander').disabled = !panier.length;
    document.querySelectorAll('[data-ajout]').forEach(function (b) { etatBouton(b, b.dataset.ajout); });
    etatBouton($('ficheAjout'), $('ficheAjout').dataset.id);
  }
  function etatBouton(b, id) {
    if (!b || !id) return;
    var p = parId(id), dedans = panier.indexOf(id) >= 0;
    b.disabled = p.etat !== 'dispo' || dedans;
    b.textContent = p.etat !== 'dispo' ? 'Vendu' : (dedans ? 'Dans le panier ✓' : 'Ajouter au panier');
  }
  function ajouter(id) { if (panier.indexOf(id) < 0 && parId(id).etat === 'dispo') { panier.push(id); sauver(); majPanier(); ouvrirPanier(); } }

  var voile = $('voile'), tiroir = $('panier');
  function ouvrirPanier() { tiroir.hidden = false; voile.hidden = false; $('ouvrirPanier').setAttribute('aria-expanded', 'true'); tiroir.querySelector('[data-fermer-panier]').focus(); }
  function fermerPanier() { tiroir.hidden = true; voile.hidden = true; $('ouvrirPanier').setAttribute('aria-expanded', 'false'); }
  $('ouvrirPanier').addEventListener('click', function () { tiroir.hidden ? ouvrirPanier() : fermerPanier(); });
  tiroir.addEventListener('click', function (e) {
    if (e.target.closest('[data-fermer-panier]')) fermerPanier();
    var r = e.target.closest('[data-retirer]');
    if (r) { panier = panier.filter(function (id) { return id !== r.dataset.retirer; }); sauver(); majPanier(); }
  });
  voile.addEventListener('click', fermerPanier);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !tiroir.hidden) fermerPanier(); });
  $('commander').addEventListener('click', function () {
    // pas de boîte de dialogue bloquante : on affiche un message dans le panier
    var m = tiroir.querySelector('.panier__msg') || document.createElement('p');
    m.className = 'panier__msg'; m.setAttribute('role', 'status');
    m.textContent = 'Maquette : le paiement n\'est pas encore branché.';
    $('commander').after(m);
  });

  /* ---------- catalogue ---------- */
  var grille = $('grille');
  grille.innerHTML = PIECES.map(function (p) {
    return '<li class="carte' + (p.etat !== 'dispo' ? ' carte--vendu' : '') + '" data-etat="' + p.etat + '" id="piece-' + p.id + '">' +
      '<button type="button" class="carte__visuel" data-ouvrir="' + p.id + '" aria-label="Voir ' + esc(p.n) + '">' +
        '<img class="carte__face" src="' + p.face + '" alt="" loading="lazy"><img class="carte__dos" src="' + p.dos + '" alt="" loading="lazy">' +
        '<span class="carte__badge">' + (p.etat === 'dispo' ? 'Disponible' : 'Vendu') + '</span></button>' +
      '<div class="carte__infos"><h2>' + esc(p.n) + '</h2><span class="carte__prix">' + esc(p.prix) + '</span>' +
        '<p>' + esc(p.type) + ' · ' + esc(p.matiere) + '</p></div>' +
      '<button type="button" class="btn-contour" data-ajout="' + p.id + '">Ajouter au panier</button></li>';
  }).join('') + A_VENIR.map(function (n) {
    return '<li class="carte carte--avenir" data-etat="avenir"><div class="carte__visuel"><span>pièce à venir</span></div>' +
      '<div class="carte__infos"><h2>' + esc(n) + '</h2><span class="carte__prix">—</span><p>Bientôt</p></div></li>';
  }).join('');
  function compter(f) {
    var n = grille.querySelectorAll('.carte:not([hidden]):not(.carte--avenir)').length;
    $('compte').textContent = n + (n > 1 ? ' pièces' : ' pièce');
  }
  document.querySelectorAll('.filtre').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.dataset.f;
      document.querySelectorAll('.filtre').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      grille.querySelectorAll('.carte').forEach(function (c) { c.hidden = !(f === 'tout' || c.dataset.etat === f); });
      compter();
    });
  });
  grille.addEventListener('click', function (e) {
    var o = e.target.closest('[data-ouvrir]'); if (o) ouvrirFiche(o.dataset.ouvrir);
    var a = e.target.closest('[data-ajout]'); if (a) ajouter(a.dataset.ajout);
  });

  /* ---------- fiche produit ---------- */
  var fiche = $('fiche');
  function ouvrirFiche(id) {
    var p = parId(id); if (!p) return;
    $('ficheFace').src = p.face; $('ficheFace').alt = p.n + ', vue de face';
    $('ficheDos').src = p.dos; $('ficheDos').alt = p.n + ', vue de dos';
    $('ficheType').textContent = p.type + ' · N°' + p.id;
    $('ficheTitre').textContent = p.n;
    $('fichePrix').textContent = p.prix;
    $('ficheMatiere').textContent = p.matiere;
    $('ficheTaille').textContent = p.taille;
    $('ficheDesc').textContent = p.texte;
    $('ficheAjout').dataset.id = p.id; etatBouton($('ficheAjout'), p.id);
    if (!fiche.open) fiche.showModal();
    history.replaceState(null, '', '#piece-' + p.id);
  }
  fiche.addEventListener('click', function (e) { if (e.target === fiche || e.target.closest('[data-fermer]')) fiche.close(); });
  fiche.addEventListener('close', function () { history.replaceState(null, '', location.pathname); });
  $('ficheAjout').addEventListener('click', function () { var id = $('ficheAjout').dataset.id; fiche.close(); ajouter(id); });

  majPanier(); compter();
  // arrivée depuis l'accueil sur une pièce précise (boutique.html#piece-001)
  var m = /^#piece-(\d+)$/.exec(location.hash);
  if (m && parId(m[1])) ouvrirFiche(m[1]);
})();
