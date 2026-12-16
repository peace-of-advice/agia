# Maquette TV — premier jet (16/12/2026)

**Voir le site en ligne : https://peace-of-advice.github.io/agia/**

Nouvelle maquette, séparée de `Site/` (qui n'a pas été touché).
En local, à ouvrir avec **Live Server** (clic droit sur `index.html` › Open with Live Server) : la 3D ne marche pas en double-cliquant sur le fichier.

## Pages
- `index.html` : vitrine brisée, télévision cathodique, rue 3D de nuit = navigation. ← → pour zapper, Entrée ou clic sur l'écran pour entrer. Boutique en bas (provisoire).
- `galerie.html` : galerie underground, 24 œuvres, visionneuse.
- `arcade.html` : jeu « Première ligne » (clavier). `?niveau=2`, `?niveau=3`, `?niveau=4` (survie) pour tester directement un niveau.
- `cabine.html` : cabine téléphonique, touche Instagram branchée (hypothèse : @evan.art.point), autres réseaux à venir.
- `cinema.html` : emplacement vidéo. Mettre l'identifiant YouTube dans `data-youtube=""` (vidéo **non répertoriée**, une vidéo privée ne s'intègre pas).
- `club.html` : la boîte / radio underground (aucun son branché pour l'instant).

## Fichiers
- `js/rue3d-tv.js` : rue 3D dérivée de `Site/js/rue3d.js` v7 (nuit, 5 affiches-enseignes, passe « tube cathodique »).
- `js/accueil.js` : affiches des onglets, zapping, verre brisé (dessin différent à chaque visite).
- `js/arcade.js` : le jeu (réglages de difficulté dans `NIVEAUX`).
- `js/vendor/three.module.min.js` : three.js r187, sous-ensemble régénéré pour cette maquette (lumières ponctuelles et rendu en texture en plus).
