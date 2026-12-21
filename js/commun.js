/* Agia — maquette TV : données communes à toutes les pages */
(function () {
  'use strict';
  // Les 5 onglets accessibles depuis la rue (la boutique reste en bas de l'accueil pour l'instant)
  window.AGIA_ONGLETS = [
    { id: 'galerie', ch: '01', nom: 'GALERIE', label: 'Galerie', href: 'galerie.html', desc: 'Les créations graphiques collées dans la rue' },
    { id: 'arcade', ch: '02', nom: 'ARCADE', label: 'Borne d\'arcade', href: 'arcade.html', desc: 'Manifestant contre CRS, 3 niveaux' },
    { id: 'cabine', ch: '03', nom: 'CABINE', label: 'Cabine téléphonique', href: 'cabine.html', desc: 'Les réseaux d\'Agia' },
    { id: 'cinema', ch: '04', nom: 'CINÉMA', label: 'Cinéma', href: 'cinema.html', desc: 'Défilé résonnance' },
    { id: 'club', ch: '05', nom: 'BOÎTE DE NUIT', label: 'Boîte de nuit', href: 'club.html', desc: 'Radio underground et exclusivités' }
  ];
  // Pièces (vêtements) en vente : utilisées par la section Créations de l'accueil et par la boutique.
  // Prix, tailles et matières à confirmer avec Evan : rien n'est inventé ici.
  window.AGIA_PIECES = [
    { id: '001', n: 'Pièce N°001', face: 'assets/creations/piece001_face.jpg', dos: 'assets/creations/piece001_dos.jpg', matiere: '2 jeans Guess récupérés, fil blanc', type: 'Pantalon', taille: '[Taille à préciser]', prix: '[Prix]', etat: 'dispo',
      cartel: 'Pièce N°001 · 2 jeans Guess récupérés, fil blanc · pièce unique', texte: '[Description de la pièce, en deux ou trois phrases — histoire, gestes, revendication.]' },
    { id: '002', n: 'Pièce N°002', face: 'assets/creations/piece002_face.jpg', dos: 'assets/creations/piece002_dos.jpg', matiere: '[Matières à préciser]', type: 'Pantalon', taille: '[Taille à préciser]', prix: '[Prix]', etat: 'dispo',
      cartel: 'Pièce N°002 · [matières à préciser] · pièce unique', texte: '[Description de la pièce, en deux ou trois phrases — histoire, gestes, revendication.]' }
  ];
  window.AGIA_A_VENIR = ['Pièce N°003', 'Pièce N°004'];
  window.AGIA_REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // En-tête des salles : « CH 0x · Lieu » devient un petit menu déroulant vers les autres chaînes
  function menuChaines() {
    var el = document.querySelector('.salle-entete__ch');
    if (!el || el.closest('.ch-menu')) return;
    var ici = (location.pathname.split('/').pop() || '').toLowerCase();
    var d = document.createElement('details'); d.className = 'ch-menu';
    var s = document.createElement('summary'); s.className = 'salle-entete__ch'; s.innerHTML = el.innerHTML + '<i aria-hidden="true">▾</i>';
    s.setAttribute('aria-label', 'Changer de chaîne (' + el.textContent.trim() + ')');
    var ul = document.createElement('ul'); ul.className = 'ch-menu__liste';
    window.AGIA_ONGLETS.forEach(function (o) {
      var li = document.createElement('li'), a = document.createElement('a');
      a.href = o.href; a.innerHTML = '<b>CH ' + o.ch + '</b><span>' + o.label + '</span>';
      if (o.href.toLowerCase() === ici) { a.setAttribute('aria-current', 'page'); }
      li.appendChild(a); ul.appendChild(li);
    });
    var li0 = document.createElement('li'), a0 = document.createElement('a');
    a0.href = 'index.html'; a0.className = 'ch-menu__rue'; a0.innerHTML = '<b>CH 00</b><span>La rue</span>';
    li0.appendChild(a0); ul.insertBefore(li0, ul.firstChild);
    d.appendChild(s); d.appendChild(ul); el.replaceWith(d);
    document.addEventListener('click', function (e) { if (d.open && !d.contains(e.target)) d.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && d.open) { d.open = false; s.focus(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', menuChaines); else menuChaines();
})();
