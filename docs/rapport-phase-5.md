# Rapport — Phase 5 : historique, pièces capturées et barre de statut

Date : 30.11.2026 · Planning du CDC : jour 5 (« Gestion de l'historique, des captures et des déplacements possibles »).

## 1. Objectif

Compléter l'écran Partie avec l'historique des coups en notation française longue, les pièces capturées,
l'avantage matériel et une barre de statut complète, le tout calculé depuis l'état réel de Chess.js.
Exigences couvertes : **F08, F09, F10, F14** (partie joueur ; « Le robot réfléchit… » viendra avec le robot), **F19** (information).

## 2. État Git initial

Branche `main`, synchronisée avec `origin/main` sur `2a112df` (phase 4), working tree propre
(vérifié avec `git fetch`, `git status`, `git rev-parse --short HEAD` / `origin/main`).

## 3. Analyse préalable

- `ChessGame` (phase 4) détient l'instance Chess.js ; `boardController.refreshAll()` est le point unique appelé
  après chaque changement (coup, promotion, nouvelle partie, coup adverse).
- Le statut minimal de la phase 4 était calculé dans `boardController` : à déplacer vers un module dédié.
- L'écran Partie contenait déjà les zones vides de la phase 2 (`captured-by-robot`, `captured-by-player`,
  `advantage-*`, `history-list`, `game-status`).
- Chess.js 1.4 : chaque `Move` de `history({ verbose: true })` fournit `color`, `piece`, `from`, `to`, `captured`,
  `promotion`, `san`, `before` (FEN avant le coup) et les méthodes `isKingsideCastle()`, `isQueensideCastle()`,
  `isEnPassant()` — vérifié dans le code source.
- Maquette Figma (1:248 historique, 1:79 captures, 1:244 statut) : lignes de 35 px, colonnes 40/100/100, ligne
  courante en `#3a322c`, plateaux beiges, icônes de 40 px, « Avantage matériel : égalité », voyant vert `#4f9d6b`.

## 4. Choix techniques

| Choix | Justification |
| --- | --- |
| Tout recalculer depuis `chess.history({ verbose: true })` à chaque changement | Une seule source de vérité ; impossible de diverger de Chess.js |
| 4 petits modules de calcul sans DOM (`notation`, `history`, `material`, `status`) | Un rôle clair chacun, testables avec Node |
| Un seul module d'affichage `ui/panels.js` | Prévu dans l'architecture ; les panneaux se mettent à jour ensemble |
| Rappel `onUpdate` passé à `boardController` | Le contrôleur de l'échiquier ne dépend pas des panneaux (pas de dépendance circulaire) |
| Numéro de tour lu dans la FEN `before` | Correct aussi pour une partie qui ne commence pas au tour 1 ou avec les Noirs |
| `+` / `#` repris du SAN de Chess.js | L'échec et le mat sont calculés par Chess.js, pas par ChessBot |
| Titres de panneaux « par le joueur / par le robot » (maquette) | Respect de la maquette ; la couleur correspondante dépend du choix du joueur |
| Avantage affiché du point de vue de chaque panneau (+3 en or / −3) | La maquette montre une ligne par panneau ; « égalité » reprend son texte |
| Statut « Tour du robot » + précision « pas encore disponible dans cette version » | Honnête : aucun robot n'est simulé, rien ne laisse croire qu'il réfléchit |
| Voyant rouge en cas d'échec, gris en fin de partie | Non précisé par la maquette ; couleurs « danger » et « texte secondaire » du projet |
| Historique dans un panneau à hauteur fixe, liste qui défile | Longue partie sans déformer la page ; dernier coup toujours visible |

## 5. Modules créés

| Fichier | Rôle |
| --- | --- |
| `js/game/notation.js` | `formatMove(move)`, `FRENCH_LETTERS` |
| `js/game/history.js` | `getHistoryRows(chess)` → `[{ number, white, black }]` |
| `js/game/material.js` | `getCaptures(chess)`, `materialValue()`, `getMaterialBalance()`, `PIECE_VALUES` |
| `js/game/status.js` | `getStatusInfo(game)` → `{ state, check, text, detail }`, `ROBOT_NOT_AVAILABLE` |
| `js/ui/panels.js` | `renderGamePanels(game)` : historique, captures, avantage, statut |
| `tests/panels.test.js` | 43 tests unitaires |

## 6. Modules modifiés

| Fichier | Modification |
| --- | --- |
| `js/ui/boardController.js` | Statut minimal retiré (déplacé dans `status.js`/`panels.js`) ; option `onUpdate` appelée par `refreshAll()` |
| `js/main.js` | `onUpdate: renderGamePanels` |
| `index.html` | Barre de statut : zone de précision `.status-bar__detail` ; commentaires |
| `css/game.css` | Lignes d'historique, défilement, ligne courante, icônes capturées, avantage, précision du statut, voyant d'échec |
| `tests/browser/navigation.mjs` | Statuts mis à jour ; 26 nouvelles vérifications |
| `README.md`, `docs/architecture.md` | État du projet, structure, nouvelle section §2.4 |

Aucun fichier supprimé, aucun asset modifié, aucune dépendance ajoutée.

## 7. Fonctionnement de l'historique

`getHistoryRows` parcourt les coups de Chess.js ; pour chacun, le numéro du tour est lu dans la FEN d'avant
le coup. Une nouvelle ligne est créée quand le numéro change ; le coup va dans la colonne Blancs ou Noirs selon
`move.color`. Un tour incomplet garde `black: null` (affiché vide). `renderHistory` crée une ligne par tour, met
en évidence la dernière et fait défiler la liste jusqu'en bas.

## 8. Notation des coups

| Cas | Exemple réel testé |
| --- | --- |
| Pion | `e2-e4` |
| Pièce | `Cg1-f3`, `Ff1-c4`, `Dd1-e2`, `Ta1-a5`, `Re8-d7` |
| Capture | `e4xd5`, `d4xe5`, `Fg4xf3` |
| Échec / mat | `Fc4xf7+`, `Dh5xf7#`, `Td1-d8#` |
| Roque | `O-O`, `O-O-O` (Blancs et Noirs) |
| Promotion | `e7-e8=D`, `=T`, `=F`, `=C` ; avec capture `e7xd8=C` |
| Prise en passant | `e5xd6 e.p.` |

## 9. Gestion des captures

`getCaptures` collecte `move.captured` de chaque coup, rangé selon le camp qui a pris, puis trie de la pièce la
moins précieuse à la plus précieuse (comme la maquette : pion, cavalier…). L'affichage utilise les SVG locaux
de la couleur des pièces prises. Prise en passant : Chess.js indique `captured: 'p'`. Pièce issue d'une
promotion puis capturée : Chess.js indique son type réel (`'q'`), elle compte donc 9.

## 10. Calcul matériel

Valeurs : pion 1, cavalier 3, fou 3, tour 5, dame 9, roi 0. Bilan = valeur prise par les Blancs − valeur prise
par les Noirs. Ce n'est qu'un décompte des prises : dans la partie de l'Opéra, les Noirs ont un avantage
matériel de 10 alors que les Blancs font mat. Une promotion sans capture n'est pas comptée (seules les captures
réalisées le sont, comme demandé).

## 11. Barre de statut

| Situation | Texte | Voyant |
| --- | --- | --- |
| Tour du joueur | À votre tour | vert #4f9d6b |
| Tour du robot | Tour du robot · le robot n'est pas encore disponible dans cette version | or |
| Échec au joueur | Échec ! À votre tour | rouge |
| Échec au robot | Échec ! Tour du robot (+ précision) | rouge |
| Mat | Échec et mat — les Blancs / Noirs gagnent | rouge (roi en échec) |
| Pat | Partie terminée : pat, match nul | gris |
| Matériel insuffisant | Partie terminée : nulle par matériel insuffisant | gris |
| Répétition | Partie terminée : nulle par répétition de position | gris |
| 50 coups | Partie terminée : nulle par la règle des 50 coups | gris |

Ce sont toutes les fins détectées par Chess.js. L'écran de résultat et ses boutons restent en phase 7.

## 12. Synchronisation avec Chess.js

Après chaque changement, `boardController.refreshAll()` : efface la sélection → réaffiche les pièces depuis
Chess.js → recalcule les surbrillances (dernier coup, échec) → appelle `renderGamePanels(game)`, qui recalcule
historique, captures, avantage et statut depuis le même historique Chess.js. Aucun état parallèle n'est tenu à jour.
Le test navigateur compare l'échiquier affiché avec la FEN de Chess.js à plusieurs moments (dont la fin de la partie de l'Opéra).

## 13. Tests unitaires

`npm test` : **119/119 réussis** (76 des phases précédentes + **43 nouveaux** dans `tests/panels.test.js`) :

- Historique (6) : vide, un coup, plusieurs coups/alternance/numérotation/tour incomplet, cohérence avec Chess.js,
  partie commencée avec les Noirs, numéro de tour pris dans la FEN.
- Notation (9) : chaque pièce, tour, capture, capture avec échec, mat, roques, 4 promotions, promotion avec capture, prise en passant.
- Captures (10) : pion, cavalier, fou, tour, dame par les Blancs ; capture par les Noirs ; aucune capture ;
  prise en passant ; pièce promue capturée ; plusieurs captures triées.
- Avantage matériel (6) : valeurs et roi, égalité, avantage Blancs, avantage Noirs, plusieurs captures, pièce promue.
- Statut (9) : tour du joueur, tour du robot (et joueur Noirs), échec au joueur avec parades, échec au robot,
  mat (deux parties), pat, matériel insuffisant, répétition, 50 coups.
- Partie réelle complète (3) : « partie de l'Opéra » (Morphy, 1858) — historique de 17 tours, captures et bilan (−10), mat.

Un de mes scénarios était faux à la première exécution (115/116) : je croyais jouer un échange égal, mais les
Blancs prenaient deux pions contre un ; le code calculait correctement +1. Le scénario a été remplacé par un vrai
échange 1 pour 1.

## 14. Tests navigateur

`npm run test:browser` (Chrome headless, vrais clics) : **136/136 vérifications réussies**
(110 précédentes, dont 2 textes de statut mis à jour, + **26 nouvelles**) :

- Après `e4 d5 exd5` au clic : historique `1.|e2-e4|d7-d5 / 2.|e4xd5|`, pion noir dans « Capturées par le joueur »,
  avantage +1 / −1, précision « pas encore disponible » au tour du robot.
- Partie de l'Opéra jouée entièrement : 17 coups du joueur au clic (grand roque compris) et 16 coups adverses
  par l'accès de test ; tour incomplet après 1.e4 ; voyant vert, or puis rouge ; « Échec ! Tour du robot » après
  11.Fxb5+ ; `O-O-O` ; numéros 1 à 17 ; notations ; dernière ligne en évidence ; liste qui défile dans un panneau
  de 620 px avec le dernier coup visible ; 6 + 6 pièces capturées (SVG chargés) ; avantage −10 / +10 ;
  « Échec et mat — les Blancs gagnent » ; échiquier identique à la FEN ; aucun débordement horizontal.
- Échec au joueur (voyant rouge), règle des 50 coups, pat — joués au clic.
- Vue Noirs : historique `1.|e2-e4|e7-e5` puis « Tour du robot ».
- Non-régression : toutes les vérifications des phases 1 à 4, tailles 1024 × 768 et 1366 × 650, aucune exception,
  aucune erreur console, aucune requête hors de localhost, aucun rechargement.

## 15. Vérification visuelle

| Élément | Constat |
| --- | --- |
| Historique | Conforme à la maquette : numéros gris, coups en gras, ligne courante en `#3a322c`, légende sous les coups |
| Coups longs | `Fc4xb5+`, `Td8xd7`, `Td1-d8#` tiennent dans leur colonne sans retour à la ligne |
| Captures | Plateaux beiges, icônes de 40 px, 4 par ligne puis retour à la ligne (6 pièces sur 2 lignes) |
| Avantage | « égalité » comme la maquette ; « +10 » en or dans le panneau en tête, « −10 » discret dans l'autre |
| Statut | Voyant et textes lisibles ; précision du tour du robot en 13 px gris, comme la variante de la maquette |
| Échiquier | Toujours 560 px à 1280 × 800, 460 px à 1366 × 650 |
| 1024 × 768 | Une colonne, pas de débordement horizontal (vérifié) ; historique limité à 360 px de haut par la règle CSS (non visible sur la capture, sous la ligne de flottaison) |

Deux retouches faites après la première comparaison : la légende « Notation : … » était poussée en bas du panneau
(dans la maquette elle suit les coups), et les chiffres à chasse fixe espaçaient trop la notation. Corrigés,
puis tests relancés (136/136).

## 16. Captures archivées

- `docs/captures/phase-5-1-partie-opera.png` — fin de la partie de l'Opéra (historique défilé, captures, avantage, mat)
- `docs/captures/phase-5-2-historique-debut.png` — début de partie, une ligne d'historique, capture possible
- `docs/captures/phase-5-3-statut-tour-robot-1366x650.png` — statut « Tour du robot » avec sa précision (vue Noirs)
- `docs/captures/phase-5-4-pat.png` — pat, statut de fin de partie
- `docs/captures/phase-5-5-partie-1024x768.png` — affichage sur une colonne

## 17. Limites et éléments non testés

- Pas de robot : l'adversaire n'est joué que par l'accès de test (`?test`) dans les tests navigateur.
- L'avantage matériel ne compte que les captures (une promotion sans capture n'y apparaît pas) — conforme à la demande.
- La nulle par répétition n'est vérifiée qu'en test unitaire (dans le navigateur, elle demanderait 8 coups de plus).
- Écran de résultat, pause, « Le robot réfléchit… » : phases 6 et 7.
- Non testé : Firefox ; lecteur d'écran réel (les pièces capturées ont un texte alternatif, la barre de statut a `role="status"`).

## 18. Résumé réel des activités pour le journal de bord

**Date** : 30.11.2026
**Objectif de la journée** : afficher l'historique des coups, les pièces capturées, l'avantage matériel et un statut complet.
**Terminé** :
- Historique par tour en notation française longue (`Cg1-f3`, `O-O-O`, `e7-e8=D`, `e5xd6 e.p.`), avec défilement.
- Pièces capturées par le joueur et par le robot, avec les pièces SVG.
- Avantage matériel simple (pion 1, cavalier 3, fou 3, tour 5, dame 9).
- Barre de statut : tour du joueur, tour du robot (sans faire croire qu'il existe déjà), échec, mat, pat et nulles.
- Tout est recalculé depuis Chess.js après chaque coup.
- Tests : 119 tests unitaires (dont une partie réelle complète) et 136 vérifications dans Chrome, toutes réussies.
**Difficultés rencontrées** : garder plusieurs affichages synchronisés ; un scénario de test mal calculé ;
deux détails visuels différents de la maquette.
**Solutions apportées** : une seule source de vérité (l'historique de Chess.js) et un seul point de mise à jour ;
correction du scénario ; ajustements CSS ciblés.
**Reste à terminer** : commit de la phase 5 après validation.
**Prochaine étape** : phase 6 — intégration de Stockfish dans un Web Worker et trois niveaux de difficulté.

## 19. État Git final

- Branche `main`, basée sur `2a112df` ; modifications **non commitées**, en attente de validation.
- Modifiés : `README.md`, `css/game.css`, `docs/architecture.md`, `index.html`, `js/main.js`, `js/ui/boardController.js`,
  `tests/browser/navigation.mjs`.
- Nouveaux : `js/game/notation.js`, `js/game/history.js`, `js/game/material.js`, `js/game/status.js`, `js/ui/panels.js`,
  `tests/panels.test.js`, `docs/rapport-phase-5.md`, 5 captures `docs/captures/phase-5-*.png`.

## 20. Prochaine phase

**Phase 6 (jour 6 du CDC) : intelligence artificielle avec Stockfish.**
`js/ai/engine.js` : client du Web Worker Stockfish (protocole UCI), réglages des trois niveaux à calibrer par des
tests (comportements observables différents), limite de 5 s avec arrêt de sécurité, coup du robot joué via
`boardController.playOpponentMove()`, premier coup automatique quand le joueur a les Noirs, statut
« Le robot réfléchit… » pendant le calcul. Le diagnostic temporaire `js/diagnostics.js` pourra alors être retiré.
