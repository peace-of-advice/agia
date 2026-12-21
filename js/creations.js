/* Agia — maquette TV : section Créations (reprise de la première maquette) */
(function () {
  'use strict';
  var PIECES = window.AGIA_PIECES || [], A_VENIR = window.AGIA_A_VENIR || [];
  var boite = document.getElementById('pieces');
  if (!boite) return;
  var boutons = [];
  function $(id) { return document.getElementById(id); }
  function avant(k) {
    var p = PIECES[k];
    $('featFace').src = p.face; $('featFace').alt = p.n + ', vue de face';
    $('featDos').src = p.dos; $('featDos').alt = p.n + ', vue de dos';
    $('featCartel').textContent = p.cartel;
    var dispo = document.querySelector('.creations__dispo'); if (dispo) dispo.href = 'boutique.html#piece-' + p.id;
    boutons.forEach(function (b, j) {
      b.classList.toggle('est-avant', j === k);
      b.setAttribute('aria-pressed', j === k ? 'true' : 'false');
      b.querySelector('.piece__etat').textContent = j === k ? '● en avant' : 'voir';
    });
  }
  PIECES.forEach(function (p, k) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'piece-v';
    b.setAttribute('aria-label', 'Mettre en avant ' + p.n);
    b.innerHTML = '<img src="' + p.face + '" alt="" loading="lazy"><span class="piece__meta"><span>' + p.n + '</span><span class="piece__etat"></span></span>';
    b.addEventListener('click', function () {
      avant(k);
      $('creations').scrollIntoView({ behavior: window.AGIA_REDUCE ? 'auto' : 'smooth', block: 'start' });
    });
    boite.appendChild(b); boutons.push(b);
  });
  A_VENIR.forEach(function (n) {
    var d = document.createElement('div'); d.className = 'piece-v piece-v--vide';
    d.innerHTML = '<div>pièce à venir</div><span class="piece__meta"><span>' + n + '</span></span>';
    boite.appendChild(d);
  });
  avant(0);
})();
