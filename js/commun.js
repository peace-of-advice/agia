/* Agia — maquette TV : données communes à toutes les pages */
(function () {
  'use strict';
  // Les 5 onglets accessibles depuis la rue (la boutique reste en bas de l'accueil pour l'instant)
  window.AGIA_ONGLETS = [
    { id: 'galerie', ch: '01', nom: 'GALERIE', label: 'Galerie', href: 'galerie.html', desc: 'Les créations graphiques collées dans la rue' },
    { id: 'arcade', ch: '02', nom: 'ARCADE', label: 'Borne d\'arcade', href: 'arcade.html', desc: 'Manifestant contre CRS, 3 niveaux' },
    { id: 'cabine', ch: '03', nom: 'CABINE', label: 'Cabine téléphonique', href: 'cabine.html', desc: 'Les réseaux d\'Agia' },
    { id: 'cinema', ch: '04', nom: 'CINÉMA', label: 'Cinéma', href: 'cinema.html', desc: 'Défilé résonnance' },
    { id: 'club', ch: '05', nom: 'LA BOÎTE', label: 'Boîte de nuit', href: 'club.html', desc: 'Radio underground et exclusivités' }
  ];
  window.AGIA_REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
})();
