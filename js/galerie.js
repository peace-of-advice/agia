/* Agia — maquette TV : galerie underground */
(function () {
  'use strict';
  var C = 'Collage numérique · série ARCHIVES';
  // [titre, date] — même ordre que assets/oeuvres/001.jpg … 024.jpg (repris de Site/js/main.js)
  var WORKS = [
    ['CONFUSION', '11.06.2025'], ['[Titre]', '11.06.2025'], ['[Titre]', '11.06.2025'], ['PARASITÉ', '08.30.2025'],
    ['[Titre]', '08.30.2025'], ['[Titre]', '08.30.2025'], ['[Titre]', '07.26.2025'], ['[Titre]', '07.26.2025'],
    ['[Titre]', '07.08.2025'], ['[Titre]', '07.08.2025'], ['[Titre]', '07.08.2025'], ['[Titre]', '07.02.2025'],
    ['[Titre]', '07.02.2025'], ['[Titre]', '05.20.2025'], ['[Titre]', '05.20.2025'], ['[Titre]', '04.24.2025'],
    ['[Titre]', '04.24.2025'], ['[Titre]', '03.03.2025'], ['[Titre]', '03.03.2025'], ['[Titre]', '01.25.2025'],
    ['[Titre]', '01.25.2025'], ['[Titre]', '01.25.2025'], ['[Titre]', '01.06.2025'], ['[Titre]', '01.06.2025']
  ].map(function (w, k) {
    var n = String(k + 1).padStart(3, '0');
    return { n: n, src: 'assets/oeuvres/' + n + '.jpg', titre: w[0], date: w[1] };
  });
  // accrochage « salon » : tailles et inclinaisons fixes (le mur ne bouge pas d'une visite à l'autre)
  var TAILLES = ['l', 's', 'm', 'm', 's', 'l', 'm', 's', 'm', 'l', 's', 'm', 's', 'm', 'l', 's', 'm', 'm', 'l', 's', 'm', 's', 'm', 'l'];
  var ATTACHE = ['scotch', 'punaise', 'scotch', 'agrafe'];
  var mur = document.getElementById('mur');
  WORKS.forEach(function (w, k) {
    var li = document.createElement('li');
    li.className = 'piece piece--' + TAILLES[k] + ' piece--' + ATTACHE[k % 4];
    li.style.setProperty('--r', (((k * 37) % 9) - 4) * 0.6 + 'deg');
    li.style.setProperty('--y', ((k * 53) % 5) * 6 + 'px');
    li.innerHTML = '<button type="button" class="piece__btn" aria-label="Voir N°' + w.n + ' en grand">' +
      '<img src="' + w.src + '" alt="N°' + w.n + ' — ' + w.titre + '" loading="lazy"></button>' +
      '<p class="piece__cartel"><b>N°' + w.n + '</b> ' + w.titre + ' <span>' + w.date + '</span></p>';
    li.querySelector('button').addEventListener('click', function () { ouvrir(k); });
    mur.appendChild(li);
  });

  var dlg = document.getElementById('visionneuse'), cur = 0;
  function $(id) { return document.getElementById(id); }
  function montrer(k) {
    cur = (k + WORKS.length) % WORKS.length;
    var w = WORKS[cur];
    $('vImg').src = w.src; $('vImg').alt = 'N°' + w.n + ' — ' + w.titre;
    $('vN').textContent = 'N°' + w.n; $('vTitre').textContent = w.titre; $('vMeta').textContent = w.date + ' · ' + C;
  }
  function ouvrir(k) { montrer(k); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); }
  $('vFermer').addEventListener('click', function () { dlg.close(); });
  $('vPrev').addEventListener('click', function () { montrer(cur - 1); });
  $('vNext').addEventListener('click', function () { montrer(cur + 1); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') montrer(cur - 1);
    if (e.key === 'ArrowRight') montrer(cur + 1);
  });
})();
