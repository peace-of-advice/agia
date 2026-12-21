/* Agia — maquette TV : section Créations (reprise de la première maquette) */
(function () {
  'use strict';
  // Vêtements uniquement (les créations graphiques sont dans la galerie)
  var PIECES = [
    { n: 'Pièce N°001', face: 'assets/creations/piece001_face.jpg', dos: 'assets/creations/piece001_dos.jpg', cartel: 'Pièce N°001 · 2 jeans Guess récupérés, fil blanc · pièce unique' },
    { n: 'Pièce N°002', face: 'assets/creations/piece002_face.jpg', dos: 'assets/creations/piece002_dos.jpg', cartel: 'Pièce N°002 · [matières à préciser] · pièce unique' }
  ];
  var A_VENIR = ['Pièce N°003', 'Pièce N°004'];
  var boite = document.getElementById('pieces');
  if (!boite) return;
  var boutons = [];
  function $(id) { return document.getElementById(id); }
  function avant(k) {
    var p = PIECES[k];
    $('featFace').src = p.face; $('featFace').alt = p.n + ', vue de face';
    $('featDos').src = p.dos; $('featDos').alt = p.n + ', vue de dos';
    $('featCartel').textContent = p.cartel;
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
