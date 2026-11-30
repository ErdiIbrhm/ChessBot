# Rapport — Phase 2 : menu, configuration et navigation

Date : 30.11.2026 · Planning du CDC : jour 2 (« Création du menu principal, de la configuration et du design général »).
Point de départ : commit `b6fe7bc` (phase 1), branche `main`, dépôt propre et synchronisé avec GitHub.

## 1. Objectif

Rendre le menu fonctionnel, créer l'écran Configuration, mettre en place la navigation entre tous les écrans,
préparer la structure des écrans Partie et Fin de partie, et gérer l'état initial de configuration
(couleur et difficulté), en restant fidèle à la maquette Figma. Exigences couvertes : F01, F02, F03, U01–U04,
U15 ; structure pour F04–F10, F14, F23, F25, F27.

## 2. Travail réalisé

- Vérification de l'existant : Git (`main` = `origin/main` = `b6fe7bc`, aucun changement en cours), fichiers,
  rapport et décisions de la phase 1.
- Relevé dans Figma des valeurs exactes des écrans Configuration (1:14), Fin de partie (1:44), boîte de
  dialogue (1:494) et voile (1:493).
- Création de l'état de configuration, du module de navigation et du module d'affichage.
- Écrans : menu (désormais fonctionnel), Configuration, Partie (structure), confirmation d'abandon,
  Fin de partie, « Au revoir » (Quitter).
- Tests unitaires et scénario de bout en bout dans un vrai navigateur, captures d'écran comparées aux maquettes.
- Mise à jour de README.md et docs/architecture.md, rédaction de ce rapport.

## 3. Architecture et fichiers créés/modifiés

| Fichier | Statut | Contenu |
| --- | --- | --- |
| `js/state.js` | créé | Paramètres de la partie en mémoire, validation, texte de l'en-tête |
| `js/game/result.js` | créé | Résultat de fin de partie (abandon), ligne « Niveau » |
| `js/ui/screens.js` | créé | `showScreen()` : un seul écran visible, focus, titre d'onglet |
| `js/ui/views.js` | créé | Lecture/remplissage du formulaire, en-tête de partie, écran de fin |
| `css/game.css` | créé | Écran de jeu (en-tête, grille 240/560/300, panneaux, statut) |
| `tests/state.test.js` | créé | 8 tests unitaires (état et résultat) |
| `tests/browser/navigation.mjs` | créé | Scénario navigateur (42 vérifications) |
| `docs/rapport-phase-2.md` | créé | Ce rapport |
| `docs/captures/phase-2-*.png` | créés | 7 captures issues du test navigateur |
| `index.html` | modifié | 5 écrans + boîte de dialogue |
| `css/main.css` | modifié | Composants communs et écrans menu/configuration/fin/quitter/dialogue |
| `css/tokens.css` | modifié | Jetons ajoutés : contour des pastilles, voile, 3 rayons |
| `js/config.js` | modifié | Couleurs, niveaux (libellés + descriptions), paramètres par défaut |
| `js/main.js` | modifié | Liaison des boutons ; diagnostic de démarrage déplacé dans la console |
| `package.json` | modifié | Script `test:browser` |
| `README.md`, `docs/architecture.md` | modifiés | État du projet, structure, §2 (fichiers + navigation), §7.2, §8 |

Inchangés : `js/diagnostics.js`, `tools/server.js`, `vendor/`, `fonts/`, `assets/`, `lancer.bat`.
Aucune dépendance ajoutée, aucun fichier supprimé.

Séparation des responsabilités : **état** (`state.js`, sans DOM) · **navigation** (`screens.js`) ·
**affichage** (`views.js`) · **résultat** (`game/result.js`, sans DOM) · **liaison** (`main.js`).

## 4. Fonctionnalités implémentées

| Fonctionnalité | Détail |
| --- | --- |
| Menu principal (F01) | Logo, titre, « Jouez contre l'IA », Nouvelle partie, Quitter, « Fonctionne hors ligne · version 1.0 » |
| Nouvelle partie | Ouvre la configuration avec les derniers choix validés (par défaut Blancs + Moyen, comme la maquette) |
| Choix de la couleur (F02) | Cartes Blancs / Noirs avec pastilles ; sélection encadrée en or |
| Choix de la difficulté (F03) | Facile « Réflexion légère », Moyen « Réflexion moyenne », Difficile « Réflexion profonde » |
| Retour | Revient au menu sans enregistrer les choix en cours |
| Commencer | Valide et enregistre couleur + niveau dans l'état, ouvre l'écran Partie |
| Écran Partie (structure) | En-tête avec pastille réelle « Vous : Noirs · Niveau : Difficile », Pause (désactivée), Abandonner ; panneaux de captures vides, emplacement de l'échiquier, barre de statut, historique vide avec légende de notation |
| Confirmation d'abandon | Dialogue modal ; Annuler et Échap ferment sans abandonner ; Abandonner mène à la fin de partie |
| Fin de partie (structure + abandon) | Titre/icône/couleur selon l'issue (victoire, défaite, nul) ; pour l'abandon : DÉFAITE, « Abandon du joueur », score officiel selon la couleur, niveau |
| Recommencer / Menu principal | Relance l'écran Partie avec les mêmes paramètres / revient au menu |
| Quitter | Écran « Merci d'avoir joué ! — Vous pouvez maintenant fermer cet onglet », rappel de fermer la fenêtre du serveur, Retour au menu ; aucune fermeture forcée |
| Accessibilité | Boutons radio natifs (flèches du clavier), `<dialog>` natif, focus déplacé sur le titre de chaque écran, focus visible sur les options et boutons, libellés ARIA des zones |
| Affichage réduit | En dessous de 1200 px, l'écran de jeu passe sur une colonne (échiquier en premier) ; en dessous de 640 px, les cartes et boutons s'empilent |

## 5. Choix techniques

| Choix | Raison |
| --- | --- |
| Sections `hidden` dans une seule page | Pas de rechargement, état conservé en mémoire, simple à expliquer |
| Boutons radio natifs stylés en cartes (`:has(input:checked)`) | Accessibilité et clavier gratuits, pas de JavaScript pour l'état visuel |
| Bordure de sélection : 2 px + contour intérieur 1 px | Rend les 3 px de la maquette sans que la carte bouge |
| `<form>` + bouton `submit` pour Commencer | Lecture des choix avec `FormData`, Entrée valide le formulaire |
| `<dialog>` natif pour l'abandon | Fond voilé, focus piégé, Échap gérés par le navigateur |
| `state.js` / `result.js` sans DOM | Testables avec Node, réutilisables par le futur gestionnaire de partie |
| Libellés des niveaux dans `config.js` | Une seule source pour l'en-tête et l'écran de fin (le HTML de la configuration garde aussi ses textes pour rester lisible sans JavaScript) |
| Diagnostic de démarrage dans la console | Le menu correspond maintenant exactement à la maquette ; la vérification continue d'être faite |
| Résultat d'abandon réel | Il ne dépend d'aucune règle d'échecs ; c'était nécessaire pour parcourir Partie → Fin. Les autres fins viendront en phase 7 |
| Pause visible mais désactivée | Respecte la maquette sans simuler une fonction absente |
| Icônes décoratives (♞, ♛) en caractères | Conservées comme validé en phase 1 ; les pièces du jeu utiliseront les SVG cburnett |
| Test navigateur via le protocole DevTools, sans dépendance | Vrais clics/touches, réutilisable aux phases suivantes, rien à installer |

## 6. Tests effectués

1. **Tests unitaires** (`npm test`, Node 22) : 12 tests — 4 de la phase 1 + 8 nouveaux (paramètres par défaut,
   6 combinaisons acceptées, refus des valeurs inconnues avec conservation de l'état, copie défensive,
   texte de l'en-tête, résultat d'abandon avec les Blancs et avec les Noirs, ligne « Niveau »).
2. **Scénario navigateur** (`npm run test:browser`) dans Chrome headless, fenêtre 1280 × 800, vrais clics souris
   et touches clavier : menu → Quitter → retour ; configuration (présélection, clics sur chaque option, bordure or,
   descriptions, flèches du clavier, Retour sans enregistrement) ; Commencer → en-tête ; dimensions 240/560/300 ;
   dialogue (focus sur Annuler, Échap, Annuler, confirmation) ; écran de fin ; Recommencer ; Menu principal ;
   mémorisation des choix ; absence de défilement horizontal à 1024 × 768 ; exceptions, erreurs console,
   requêtes externes, absence de rechargement.
3. **Comparaison visuelle** des captures (`docs/captures/phase-2-*.png`) avec les maquettes Figma.

## 7. Résultats

| Test | Résultat |
| --- | --- |
| `npm test` | **12/12 réussis** |
| `npm run test:browser` | **42/42 vérifications réussies** (dernière exécution) |
| Exceptions JavaScript / erreurs console | Aucune |
| Requêtes hors de localhost | Aucune |
| Chess.js et Stockfish (diagnostic console) | Prêts |
| Conformité visuelle | Menu, Configuration, dialogue et Fin de partie conformes aux maquettes ; écran Partie conforme pour l'en-tête, les panneaux et les dimensions (échiquier remplacé par un emplacement provisoire) |

**Non testé** : Firefox ; usage réel avec un lecteur d'écran ; double-clic sur `lancer.bat` depuis l'Explorateur ;
écrans plus petits que 1024 × 768 (seulement prévus en CSS).

## 8. Difficultés

1. Premier passage du test navigateur : 41/42 — la vérification de la bordure or après un clic échouait.
2. Comparaison visuelle : les libellés de section collaient aux options (l'espacement prévu ne s'appliquait pas).
3. Comparaison visuelle : l'opacité de l'emplacement de l'échiquier estompait aussi son texte.

## 9. Solutions

1. Cause : la bordure a une transition CSS de 0,15 s et le test la lisait 80 ms après le clic. Ce n'était pas
   un défaut de l'application ; le test attend désormais 250 ms après chaque clic.
2. Cause : un `<legend>` n'est pas un élément flex, donc `gap` ne s'y applique pas. Espacement remplacé par une
   marge de 14 px (valeur de la maquette).
3. Damier déplacé dans un pseudo-élément `::before` semi-transparent ; le texte reste net.

Après corrections : 42/42 et captures conformes.

## 10. Fonctionnalités non réalisées (hors périmètre de la phase 2)

Échiquier et pièces (phase 3) ; déplacements et règles avec Chess.js (phase 4) ; historique réel, pièces
capturées, avantage matériel, barre de statut dynamique (phase 5) ; robot Stockfish et niveaux réels (phase 6) ;
pause/reprise, fins de partie par les règles, robot qui joue en premier avec les Noirs (phases 6–7).

## 11. État Git

- Branche `main`, à jour avec `origin/main` (`b6fe7bc`) avant le début des modifications.
- Modifications **non commitées**, en attente de validation (aucun commit, aucun push, aucun reset).
- Fichiers modifiés : `css/main.css`, `css/tokens.css`, `index.html`, `js/config.js`, `js/main.js`, `package.json`,
  `README.md`, `docs/architecture.md`.
- Fichiers nouveaux : `css/game.css`, `js/state.js`, `js/game/result.js`, `js/ui/screens.js`, `js/ui/views.js`,
  `tests/state.test.js`, `tests/browser/navigation.mjs`, `docs/rapport-phase-2.md`, `docs/captures/phase-2-*.png` (7).

## 12. Résumé destiné au journal de bord

**Date** : 30.11.2026
**Objectif de la journée** : rendre le menu fonctionnel, créer l'écran de configuration et la navigation entre les écrans.
**Terminé** :
- Menu principal fonctionnel (Nouvelle partie, Quitter) conforme à la maquette.
- Écran Configuration : choix Blancs/Noirs et Facile/Moyen/Difficile, Retour, Commencer qui enregistre les choix.
- Navigation sans rechargement entre menu, configuration, partie, confirmation d'abandon, fin de partie et écran « Au revoir ».
- Structure de l'écran de jeu (en-tête, panneaux, emplacement de l'échiquier, historique) et de l'écran de fin.
- Tests : 12 tests unitaires et 42 vérifications automatiques dans Chrome, toutes réussies.
**Difficultés rencontrées** : un test échouait à cause d'une animation CSS ; un espacement de la maquette ne
s'appliquait pas aux titres des groupes d'options.
**Solutions apportées** : attente de la fin de l'animation dans le test ; marge CSS à la place de l'espacement flex.
**Reste à terminer** : commit de la phase 2 après validation.
**Prochaine étape** : phase 3 — affichage de l'échiquier 8 × 8 et des pièces.

## 13. Prochaine phase recommandée

**Phase 3 (jour 3 du CDC) : échiquier et pièces.**
- `js/ui/board.js` : génération des 64 cases (couleurs de la maquette, coordonnées a–h / 1–8), pièces SVG
  cburnett à partir d'une position FEN (Chess.js), orientation selon la couleur du joueur (Noirs en bas
  s'il joue les Noirs).
- Remplacement de l'emplacement provisoire, taille de l'échiquier adaptée à la hauteur de la fenêtre.
- Préparation des états visuels (sélection, dernier coup, coups possibles, captures possibles) en CSS,
  sans encore la logique de déplacement (phase 4).
