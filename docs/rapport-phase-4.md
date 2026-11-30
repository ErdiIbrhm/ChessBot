# Rapport — Phase 4 : déplacements et règles du jeu avec Chess.js

Date : 30.11.2026 · Planning du CDC : jour 4 (« Intégration de Chess.js et gestion des déplacements et des règles »).

## 1. Objectif de la phase

Rendre l'échiquier jouable par le joueur humain : sélection d'une pièce, affichage des coups légaux et des
captures, déplacement au clic, refus des coups illégaux, et application de toutes les règles particulières
(roque, prise en passant, promotion avec choix, échec, clouage) par Chess.js. Exigences couvertes :
**F05, F06, F07, F15–F19** ; détection interne de **F20–F22** (affichage complet en phase 7).

## 2. État Git initial

Branche `main`, synchronisée avec `origin/main` sur `7a2124c` (phase 3), working tree propre (vérifié avec
`git fetch`, `git status`, `git rev-parse HEAD origin/main`).

## 3. Analyse de l'architecture existante

- `js/game/` (sans DOM) : `squares.js` (géométrie), `position.js` (pièces depuis Chess.js), `result.js`.
- `js/ui/` : `board.js` (rendu des cases et pièces, `setSquareState` déjà prévu pour la sélection, les coups
  possibles, les captures et le dernier coup), `screens.js`, `views.js`.
- `js/main.js` : `startGame()` construisait l'échiquier et affichait la position initiale.
- `css/board.css` : styles des 4 états visuels déjà conformes à Figma.
- Chess.js 1.4.0 (build ESM local `vendor/chess.js/chess.js`) : API vérifiée dans le code source —
  `moves({ square, verbose })`, `move()` qui lève une exception si le coup est illégal, objets `Move` avec
  `isPromotion()`, `isEnPassant()`, `isKingsideCastle()`, `isQueensideCastle()`, champ `captured`,
  `isCheck()`, `isCheckmate()`, `isStalemate()`, `isInsufficientMaterial()`, `isThreefoldRepetition()`,
  `isDrawByFiftyMoves()`, `findPiece()`.

Conclusion : l'architecture convenait ; il manquait l'état réel de la partie, la logique de sélection,
l'interaction avec les cases et la promotion. Aucun module existant n'a été remplacé.

## 4. Choix techniques

| Choix | Justification |
| --- | --- |
| Classe `ChessGame` qui enveloppe une instance Chess.js | Un seul endroit pour « la partie » ; aucune règle réimplémentée ; testable avec Node |
| `resolveClick()` pure (renvoie une action, ne modifie rien) | Logique de sélection testable sans navigateur, facile à expliquer en soutenance |
| `boardController` exécute les actions | Sépare la décision (game/) de l'affichage (ui/) |
| Réaffichage complet des pièces depuis Chess.js après chaque coup | L'affichage ne peut pas diverger de l'état interne |
| Destinations regroupées par case, capture = `move.captured` | La prise en passant (drapeau `e`, pas `c`) est bien affichée comme une capture ; les 4 promotions ne font qu'un point |
| Promotion dans un `<dialog>` natif | Même composant que l'abandon : modal, focus piégé, Échap ; pièces SVG de la couleur du joueur |
| Promotion sans pièce refusée (comportement de Chess.js) | Aucune dame imposée ; le choix est obligatoire |
| Halo rouge pour l'échec | F19 « informer le joueur » ; état absent de la maquette, couleur « danger » déjà utilisée |
| Navigation clavier (roving tabindex) | Accessibilité promise en phase 3 ; une seule case dans l'ordre de tabulation |
| Statut minimal (« À votre tour », « Tour du robot », « Échec ! », « Partie terminée : … ») | Indispensable pour comprendre l'état pendant les tests ; la barre de statut complète reste en phase 5 |
| Accès de test `window.chessbotTest`, seulement avec `?test` | Sans robot, impossible d'atteindre roque / prise en passant / promotion dans le navigateur ; inactif en usage normal |

## 5. Modules créés

| Fichier | Rôle |
| --- | --- |
| `js/game/game.js` | `ChessGame` : `isPlayerTurn`, `canSelect`, `getTargets`, `play`, `playPlayerMove`, `getLastMove`, `getCheckedKingSquare`, `getStatus`, `PROMOTION_PIECES` |
| `js/game/selection.js` | `resolveClick(partie, sélection, case)` → `select` / `deselect` / `move` / `promote` / `ignore` |
| `js/ui/boardController.js` | Écoute des clics et du clavier, exécution des actions, surbrillances, statut ; `playOpponentMove()` pour le futur robot |
| `js/ui/promotion.js` | `askPromotion(dialogue, couleur)` → promesse de la pièce choisie (ou `null`) |
| `tests/game.test.js` | 52 tests unitaires des règles et de la sélection |

## 6. Modules modifiés

| Fichier | Modification |
| --- | --- |
| `js/main.js` | `startGame(fen?)` crée un `ChessGame` et démarre le contrôleur ; accès de test avec `?test` |
| `js/ui/board.js` | État visuel `check` ajouté ; commentaire d'en-tête |
| `index.html` | Dialogue de promotion ; état initial de la barre de statut |
| `css/board.css` | Halo d'échec, combinaison échec + sélection, curseur, focus clavier |
| `css/main.css` | Styles du dialogue de promotion (cartes comme la configuration) |
| `css/game.css` | Voyant de statut (vert au tour du joueur, or au tour du robot) |
| `css/tokens.css` | Jeton `--color-status-player` (#4f9d6b, voyant Figma) |
| `tests/browser/navigation.mjs` | Ouverture avec `?test` ; 48 nouvelles vérifications de jeu |
| `README.md`, `docs/architecture.md` | État du projet, structure, nouvelle section §2.3, §5 mise à jour |

`js/game/position.js` : inchangé (`getInitialPieces()` n'est plus appelé par `main.js` mais reste utilisé par les
tests de la phase 3). Aucun fichier supprimé, aucune dépendance ajoutée.

## 7. Fonctionnement de la gestion des déplacements

1. Le joueur clique (ou appuie sur Entrée) sur une case ; `boardController` lit son nom réel (`data-square`).
2. `resolveClick` renvoie l'action à effectuer, sans rien modifier.
3. Pour `move`, `ChessGame.playPlayerMove()` vérifie que c'est le tour du joueur et que la pièce est à lui, puis
   appelle `chess.move()`. Un coup illégal est refusé (Chess.js lève une exception, capturée → `null`) et la
   position reste identique.
4. Après un coup : la sélection est effacée, les pièces sont réaffichées depuis Chess.js, le dernier coup et
   l'éventuel échec sont mis en évidence, le statut est mis à jour.

## 8. Fonctionnement de Chess.js

Chess.js contient la position (FEN), le joueur au trait, les droits de roque, la case de prise en passant,
les compteurs (50 coups) et l'historique (répétitions). Il génère les coups **légaux** : un coup qui laisserait
son roi en échec n'est jamais proposé. ChessBot l'interroge (`moves`, `get`, `isCheck`, `findPiece`…) et lui
transmet les coups (`move`) ; il ne calcule lui-même aucune règle.

## 9. Gestion de la sélection

| Situation | Résultat |
| --- | --- |
| Clic sur sa pièce, à son tour | Sélection (jaune 70 %) + destinations |
| Clic sur la même case | Désélection |
| Clic sur une autre de ses pièces | Changement de sélection |
| Clic sur une destination légale | Coup joué |
| Clic sur une autre case (vide, adverse non capturable) | Désélection, aucun coup |
| Clic sur une pièce adverse sans sélection | Ignoré |
| Tour du robot, partie terminée ou dialogue ouvert | Ignoré |

## 10. Gestion des coups légaux

`ChessGame.getTargets(case)` appelle `chess.moves({ square, verbose: true })` et renvoie, par destination,
`{ to, isCapture, isPromotion }`. Les destinations simples sont marquées d'un point vert, les captures d'un
anneau rouge (valeurs Figma). Une pièce sans coup légal (bloquée ou clouée) peut être sélectionnée mais
n'affiche aucune destination.

## 11. Gestion des règles particulières

| Règle | Fonctionnement | Vérifié par |
| --- | --- | --- |
| Petit / grand roque | Proposé au roi (g1/c1, g8/c8) si Chess.js l'autorise ; la tour est déplacée par Chess.js | tests unitaires + navigateur |
| Roque interdit (case traversée attaquée, tour déjà déplacée) | Non proposé, coup refusé | tests unitaires |
| Prise en passant | Proposée comme capture juste après l'avance de deux cases, plus un coup plus tard ; le pion pris est retiré | tests unitaires + navigateur |
| Promotion | Dialogue de choix ; les 4 pièces ; promotion avec capture ; pion noir | tests unitaires + navigateur |
| Échec | Halo sur le roi, statut « Échec ! À votre tour » ; seuls les coups qui parent l'échec sont proposés | tests unitaires + navigateur |
| Clouage | La pièce clouée n'a aucun coup | tests unitaires + navigateur |
| Roi sur case attaquée / prise d'une pièce protégée | Non proposés | tests unitaires |
| Fins de partie | Mat, pat, matériel insuffisant, répétition, 50 coups détectés ; échiquier bloqué | tests unitaires (5 cas) + navigateur (mat, matériel insuffisant) |

## 12. Gestion de la promotion

Quand la destination choisie est une promotion, `resolveClick` renvoie `promote`. `askPromotion` ouvre le
dialogue avec les pièces de la couleur du joueur (Dame, Tour, Fou, Cavalier ; focus initial sur Dame) et
renvoie le choix. Le coup est alors joué avec `promotion`. « Annuler le coup » ou Échap ne joue rien et laisse
le pion sélectionné. Pendant le dialogue, l'échiquier ne réagit pas (dialogue modal + verrou `busy`).

## 13. Gestion des orientations

L'orientation ne touche que l'ordre d'affichage des cases (phase 3). Chaque case garde son nom Chess.js : un clic
désigne toujours la vraie case. Vérifié en vue Noirs : e7 est affichée sur la 2e rangée depuis le bas,
4e colonne ; le clic sélectionne bien e7 et propose e6/e5 ; la promotion propose les pièces noires.
Les flèches du clavier suivent l'ordre affiché.

## 14. Tests unitaires réalisés et résultats réels

`npm test` : **76/76 réussis** (24 des phases précédentes + **52 nouveaux** dans `tests/game.test.js`) :

- Initialisation (3) : FEN de départ, 32 pièces, trait aux Blancs, joueur Noirs en attente.
- Sélection (3) : ses pièces, refus des pièces adverses et des cases vides, rien au tour du robot.
- Coups légaux/illégaux (11) : pion, cavalier, pièce bloquée, tour, fou (capture), dame (27 cases), roi (cases
  attaquées), pion (capture, blocage), coup illégal refusé sans changement, pièce adverse, hors de son tour.
- Déroulement (3) : changement de joueur, dernier coup, cohérence affichage/Chess.js, coup adverse, capture (31 pièces).
- Roque (5), prise en passant (2), promotion (5), échec et clouage (4), fins de partie (6).
- `resolveClick` (8) et orientation (2).

Toutes les positions sont de vraies positions d'échecs en FEN. Un test d'orientation tautologique (il comparait une
valeur à elle-même) a été repéré à la relecture et remplacé par des vérifications réelles.

## 15. Tests navigateur réalisés et résultats réels

`npm run test:browser` (Chrome headless, vrais clics et touches) : **110/110 vérifications réussies**
(62 des phases précédentes + **48 nouvelles**) :

- Jeu Blancs : sélection, coups e3/e4, changement de sélection, désélection, pièce adverse, coup illégal refusé,
  coup joué, dernier coup, « Tour du robot », clic ignoré, coup adverse, capture affichée puis jouée, affichage = FEN de Chess.js.
- Clavier : une seule case tabulable, flèches, Entrée, Espace.
- Roque (2), prise en passant (affichage + coup + cohérence), échec (halo, statut, parades limitées), clouage.
- Promotion : ouverture, 4 choix avec les bons SVG chargés, focus, Échap, sélection conservée, choix Cavalier,
  tour du robot, cohérence, nulle par matériel insuffisant après promotion en cavalier.
- Mat détecté, échiquier bloqué.
- Vue Noirs : robot d'abord, clic refusé, position affichée de e7, sélection et coup, cohérence, promotion noire.
- Non-régression : toutes les vérifications des phases 1 à 3, tailles 1024 × 768 et 1366 × 650, aucune exception,
  aucune erreur console, aucune requête hors de localhost, aucun rechargement.

Problèmes trouvés par ces tests (premières exécutions : 106/108, puis 108/109) — tous des attentes de test incorrectes,
pas des défauts de l'application :
1. Après une promotion annulée, le test recliquait sur le pion, ce qui le désélectionnait (règle « même case ») ;
   le pion reste en réalité sélectionné. Le test vérifie désormais ce comportement.
2. Après `e8=C` dans la position roi + pion contre roi, Chess.js déclare à juste titre la nulle par matériel
   insuffisant. Un pion noir a été ajouté à la position du test, et ce cas est maintenant vérifié séparément.

## 16. Vérification visuelle et captures

| Capture | Constat |
| --- | --- |
| `phase-4-1-selection.png` | Sélection jaune et points verts identiques à la maquette |
| `phase-4-2-capture-possible.png` | Anneau rouge de capture sur d5, point sur e5, dernier coup en jaune — conforme |
| `phase-4-3-echec.png` | Halo rouge sur le roi en e1, seule parade du fou affichée, statut « Échec ! » |
| `phase-4-4-promotion.png` | Dialogue au style de la maquette (carte, bordure, voile), 4 pièces SVG sur fond beige |
| `phase-4-5-echec-et-mat.png` | Mat du couloir : halo sur g8, dernier coup a1-a8, statut « Partie terminée : Échec et mat » |
| `phase-4-6-noirs-selection.png` | Vue Noirs : e7 sélectionnée, e6/e5 proposées, coordonnées inversées |

Aucune correction visuelle n'a été nécessaire.

## 17. Limites et fonctionnalités non testées

- Pas de robot : après le coup du joueur, la partie attend (« Tour du robot »). Le joueur Noirs ne peut pas jouer
  sans l'accès de test. C'est le périmètre prévu (phase 6).
- Fin de partie : seulement un statut texte ; l'écran de résultat (victoire, défaite, nulle, raison) est en phase 7.
- Halo d'échec : un peu moins contrasté sur case claire que sur case foncée (lisible sur les captures).
- Non testé : Firefox ; lecteur d'écran réel ; glisser-déposer des pièces (non demandé, non implémenté) ;
  les nulles par répétition et par 50 coups ne sont vérifiées qu'en tests unitaires.

## 18. Résumé des activités pour le journal de bord

**Date** : 30.11.2026
**Objectif de la journée** : rendre l'échiquier jouable avec Chess.js (sélection, coups légaux, règles).
**Terminé** :
- Gestion de la partie avec Chess.js (classe `ChessGame`), sans réécrire les règles.
- Sélection d'une pièce au clic ou au clavier, affichage des coups possibles et des captures, déplacements.
- Refus des coups illégaux, des pièces adverses et des coups hors de son tour.
- Roque, prise en passant, promotion avec choix de la pièce, échec et pièces clouées.
- Détection des fins de partie (mat, pat, nulles) dans l'état interne.
- Fonctionne dans les deux orientations de l'échiquier.
- Tests : 76 tests unitaires et 110 vérifications dans Chrome, toutes réussies.
**Difficultés rencontrées** : tester les règles particulières dans le navigateur sans adversaire ; deux tests
automatiques avaient de fausses attentes (sélection après annulation, nulle par matériel insuffisant).
**Solutions apportées** : accès de test activé seulement par `?test` pour partir d'une position précise ;
correction des attentes après analyse du comportement réel.
**Reste à terminer** : commit de la phase 4 après validation.
**Prochaine étape** : phase 5 — historique des coups, pièces capturées et barre de statut.

## 19. État Git final et prochaines étapes

- Branche `main`, basée sur `7a2124c` ; modifications **non commitées**, en attente de validation.
- Modifiés : `README.md`, `css/board.css`, `css/game.css`, `css/main.css`, `css/tokens.css`, `docs/architecture.md`,
  `index.html`, `js/main.js`, `js/ui/board.js`, `tests/browser/navigation.mjs`.
- Nouveaux : `js/game/game.js`, `js/game/selection.js`, `js/ui/boardController.js`, `js/ui/promotion.js`,
  `tests/game.test.js`, `docs/rapport-phase-4.md`, 6 captures `docs/captures/phase-4-*.png`.

**Phase 5 recommandée (jour 5 du CDC) : historique, pièces capturées, statut.**
Historique en notation française longue (`Cg1-f3`, décision de phase 1) organisé par tour Blancs / Noirs ;
pièces capturées par le joueur et par le robot avec avantage matériel ; barre de statut complète
(« À votre tour », « Le robot réfléchit… », échec). Le tout calculé depuis `chess.history({ verbose: true })`.
