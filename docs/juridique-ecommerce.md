# Boutique ALL.AVAILABLE — référence juridique (e-commerce)

> Document de référence pour concevoir la partie e-commerce du site Agia (vente en ligne de pièces uniques à des particuliers, en France).
> Rédigé le 21.12.2026 à partir des sources officielles listées en bas. **Ce n'est pas un avis juridique** : à faire valider par un expert-comptable ou un avocat avant la mise en ligne.
> Règle de travail : toute nouvelle fonctionnalité de la boutique est vérifiée contre ce document. Les points « à vérifier » ne sont jamais tranchés sans validation.

## 1. Statut du vendeur (Evan)
- Vente régulière = activité professionnelle : il faut au minimum une **micro-entreprise** (SIRET).
- Franchise en base de TVA : mention **« TVA non applicable, art. 293 B du CGI »** sur les prix et les factures.
- Assurance responsabilité civile professionnelle : conseillée.

## 2. Mentions légales du site (LCEN)
- Nom et prénom + **« EI »** (entrepreneur individuel), adresse, e-mail, téléphone, SIRET.
- Hébergeur du site (nom, adresse, téléphone) et responsable de la publication.

## 3. Conditions générales de vente (CGV)
Obligatoires, accessibles avant la commande et **acceptées avant le paiement**. Elles et le parcours d'achat doivent garantir :
- Prix **TTC** et frais de livraison affichés **avant** la validation de la commande.
- Délai de livraison indiqué (à défaut : 30 jours maximum).
- Moyens de paiement et étapes de la commande expliqués.
- Dernier bouton libellé **« Commande avec obligation de paiement »** (ou formule sans ambiguïté équivalente).
- **Confirmation de commande** envoyée sur un support durable (e-mail).

## 4. Droit de rétractation — 14 jours
- S'applique : les pièces sont uniques mais **pas faites sur mesure** (l'exception « bien personnalisé » ne joue pas).
- Préciser qui paie les frais de retour (à défaut, le vendeur).
- **Depuis le 19.06.2026** : une **fonctionnalité de rétractation en ligne gratuite** est obligatoire sur le site.
  - Libellé lisible, du type **« renoncer au contrat ici »**.
  - Le client identifie sa commande, envoie sa demande, la confirme, puis reçoit un **accusé de réception**.

## 5. Garanties légales
- **Garantie légale de conformité** : 2 ans. Pour un bien d'occasion, réduction possible à 1 an si c'est écrit — **à vérifier** pour des pièces upcyclées.
- **Garantie des vices cachés**.
- Les deux sont expliquées dans les CGV.

## 6. Médiateur de la consommation
- **Obligatoire** : adhésion (payante) à un médiateur référencé.
- Nom et coordonnées du médiateur sur le site et dans les CGV. Un simple lien vers la plateforme européenne des litiges ne suffit pas.

## 7. Données personnelles (RGPD) et paiement
- Page « Confidentialité » : quelles données, pourquoi, combien de temps, droits du client.
- Bannière cookies avec un vrai bouton **« Refuser »** (aucun cookie non essentiel avant accord).
- Minimisation : ne collecter que ce qui sert à la commande et à la livraison.
- **Aucune donnée de carte bancaire sur le site** : le paiement passe par un prestataire (Stripe, Shopify, Big Cartel…).
- Rappel des règles du projet : aucune donnée personnelle de client sur GitHub ni dans Notion.

## 8. Les vêtements
- **Étiquetage de la composition** des fibres (règlement UE 1007/2011) : obligatoire pour les textiles mis sur le marché — application aux pièces recousues à partir de vêtements existants **à vérifier**.
- Fiche produit honnête : état réel (usure, trous voulus), taille, mesures, conseils d'entretien, photos non trompeuses.
- **Marques** : décrire l'origine (« jeans Guess récupérés ») est en principe permis ; jamais de logo ni de présentation qui laisse croire à un partenariat ou à un produit de la marque.

## 9. Autres obligations
- Factures, et livre des recettes en micro-entreprise.
- Promotions éventuelles : le prix de référence barré est le plus bas des 30 derniers jours.

## État de la maquette (`boutique.html`) au 21.12.2026
| Élément | État |
|---|---|
| Catalogue, fiche produit, panier | fait (maquette, panier local) |
| Prix TTC, tailles, frais de port | emplacements `[à remplir]` |
| Mention TVA (art. 293 B) | à ajouter quand le statut est confirmé |
| Page Mentions légales | à créer |
| Page CGV + case d'acceptation avant paiement | à créer |
| Page Confidentialité + bannière cookies | à créer |
| Bouton « Commande avec obligation de paiement » | à créer (le bouton actuel s'appelle « Passer commande ») |
| Fonction de rétractation en ligne | à créer |
| Bloc médiateur de la consommation | à créer (médiateur à choisir) |
| Prestataire de paiement | à choisir — rien n'est encaissé sur la maquette |
| Composition / entretien des pièces | à fournir par Evan |

## Sources
- [Service-public — e-commerce : règles à respecter](https://entreprendre.service-public.gouv.fr/vosdroits/F23455)
- [Service-public — mentions obligatoires du site](https://entreprendre.service-public.gouv.fr/vosdroits/F37351)
- [Service-public — conditions générales de vente](https://entreprendre.service-public.gouv.fr/vosdroits/R43253)
- [economie.gouv — droit de rétractation et fonction en ligne](https://www.economie.gouv.fr/particuliers/vente-distance-droit-retractation)
- [Bpifrance Création — rétractation en ligne](https://bpifrance-creation.fr/encyclopedie/droit-retractation-ligne-delais-conditions-regles-applicables)
- [Que Choisir — bouton de rétractation](https://www.quechoisir.org/actualite-achats-en-ligne-les-sites-doivent-desormais-proposer-un-bouton-de-retractation-n177246/)
- [donneespersonnelles.fr — médiation de la consommation](https://donneespersonnelles.fr/mediation-consommation)
