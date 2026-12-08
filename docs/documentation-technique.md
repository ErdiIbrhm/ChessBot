# ChessBot — Documentation technique

Version 1.0 · État du code : commit `8dc9cb6` (phase 8) + documentation de la phase 9.
Ce document décrit le fonctionnement interne réel de l'application. Les détails de conception phase par phase sont
dans `docs/architecture.md` et dans les rapports `docs/rapport-phase-1.md` à `docs/rapport-phase-8.md`.

---

## A. Présentation générale

### Objectif

ChessBot est une application web locale qui permet à un joueur humain d'affronter un robot aux échecs, avec les règles
officielles, trois niveaux de difficulté et un fonctionnement entièrement hors ligne (cahier des charges, F01–F27).

### Fonctionnalités principales

- Menu, configuration (couleur, niveau), navigation entre les écrans sans rechargement.
- Échiquier 8 × 8 orienté selon la couleur du joueur, pièces SVG, coordonnées.
- Sélection au clic ou au clavier, coups légaux (points), captures (anneaux), dernier coup, échec.
- Toutes les règles : roque, prise en passant, promotion avec choix, clouage, mat, pat, nulles.
- Historique en notation française longue, pièces capturées, avantage matériel, barre de statut.
- Robot Stockfish 19 dans un Web Worker, trois niveaux, moins de 5 s par coup.
- Pause / reprise, abandon confirmé, écran de résultat, recommencer.

### Technologies utilisées

| Technologie | Version | Rôle | Licence |
| --- | --- | --- | --- |
| HTML5, CSS3, JavaScript (modules ES natifs) | — | Interface et logique, sans framework ni compilation | — |
| Chess.js | 1.4.0 (build ESM) | Règles et position | BSD-2-Clause |
| Stockfish.js | 19.0.1, variante *lite single-threaded* (WASM) | Intelligence artificielle | GPL-3.0 |
| Police Inter | 5.3.0 (variable, latin) | Typographie de la maquette | OFL-1.1 |
| Pièces « cburnett » | — | 12 pièces SVG | GPLv2+ |
| Node.js | testé en 22.18 | Serveur statique local et tests uniquement (aucune dépendance npm) | — |

Choix initial (cahier des charges §5) : solution « JavaScript dans le navigateur » plutôt que « Python + Flask »,
parce qu'elle fonctionne sans serveur applicatif, hors ligne, sous Windows, avec des bibliothèques spécialisées
existantes, dans le délai de 9 jours.

---

## B. Architecture

### Organisation des dossiers

```
index.html            page unique : 5 écrans (<section class="screen">) + 2 boîtes de dialogue
css/                  tokens.css (couleurs Figma), main.css, game.css, board.css
js/                   main.js, config.js, state.js
js/game/              logique sans DOM (testée avec Node)
js/ai/                moteur Stockfish et robot (sans DOM)
js/ui/                tout ce qui touche à la page
vendor/               chess.js/, stockfish/ (copies locales des bibliothèques)
fonts/, assets/       police Inter, pièces SVG
tools/                server.js (serveur local), outils Node pour le moteur et la calibration
tests/                tests unitaires (*.test.js) et tests/browser/ (scénarios dans Chrome)
lancer.bat            lancement Windows en un double-clic
```

### Rôle des principaux fichiers JavaScript

| Fichier | Rôle | Principales fonctions |
| --- | --- | --- |
| `js/main.js` | Point d'entrée : relie écrans, état, échiquier, robot ; boucle de jeu | `startGame()`, `togglePause()`, `scheduleEndScreen()`, `ensureEngine()` |
| `js/config.js` | Constantes | `DIFFICULTIES`, `ENGINE_PATH`, `ENGINE_STOP_AFTER_MS`, `ENGINE_GIVE_UP_AFTER_MS`, `END_SCREEN_DELAY_MS` |
| `js/state.js` | Paramètres choisis (couleur, niveau), en mémoire | `getSettings()`, `setSettings()` |
| `js/game/game.js` | **La partie** : instance Chess.js + pause + abandon | classe `ChessGame` : `isPlayerTurn()`, `canSelect()`, `getTargets()`, `play()`, `playPlayerMove()`, `pause()`, `resume()`, `resign()`, `getStatus()` |
| `js/game/selection.js` | Que faire d'un clic ? | `resolveClick(game, selected, clicked)` |
| `js/game/squares.js` | Cases, couleurs, ordre selon l'orientation | `getDisplayRows()`, `isLightSquare()` |
| `js/game/position.js` | Liste des pièces depuis Chess.js | `getPieces()`, `describePiece()` |
| `js/game/notation.js` | Notation française longue | `formatMove()` |
| `js/game/history.js` | Historique par tour | `getHistoryRows()` |
| `js/game/material.js` | Captures et avantage matériel | `getCaptures()`, `getMaterialBalance()`, `PIECE_VALUES` |
| `js/game/status.js` | Texte de la barre de statut | `getStatusInfo()` |
| `js/game/result.js` | Résultat d'une partie terminée | `createResult()` |
| `js/ai/engine.js` | Client UCI du Web Worker Stockfish | classe `EngineClient` : `init()`, `setOption()`, `newGame()`, `search()`, `cancelSearch()`, `terminate()` |
| `js/ai/robot.js` | Tour du robot | `createRobot()` → `start()`, `update()`, `cancel()`, `stop()`, `getInfo()` |
| `js/ui/screens.js` | Affichage d'un seul écran à la fois | `showScreen()` |
| `js/ui/board.js` | Rendu de l'échiquier | `renderBoard()`, `renderPieces()`, `setSquareState()` |
| `js/ui/boardController.js` | Clics et clavier sur l'échiquier | `createBoardController()` → `start()`, `playOpponentMove()`, `refresh()` |
| `js/ui/promotion.js` | Boîte de choix de la promotion | `askPromotion()` |
| `js/ui/panels.js` | Historique, captures, avantage, statut | `renderGamePanels()` |
| `js/ui/views.js` | Configuration, en-tête, boutons, résultat | `renderGameControls()`, `renderResult()` |

### Organisation des modules

Règle suivie : **les modules de `js/game/` et `js/ai/` n'utilisent jamais le DOM**. Ils sont donc testables directement
avec Node. Seuls les modules de `js/ui/` et `main.js` manipulent la page. Un module = une responsabilité ; pas de
framework, pas d'étape de compilation : le navigateur charge les modules ES tels quels.

### Communication entre les composants

```
 clic ─► boardController ─► resolveClick() ─► ChessGame.playPlayerMove() ─► Chess.js
              │
              └─ refreshAll() : pièces (depuis Chess.js), surbrillances
                     └─► onUpdate(partie)  [main.js]
                            ├─ renderGamePanels()   historique, captures, avantage, statut
                            ├─ renderGameControls() boutons Pause/Reprendre, Abandonner, voile
                            ├─ robot.update()       si c'est au robot : Stockfish ─► playOpponentMove()
                            └─ si partie terminée : écran de résultat après 1,5 s
```

Chaque coup, du joueur comme du robot, repasse par la même fonction `refreshAll()`. Ensuite, tout est recalculé à
partir de Chess.js, qui est **la seule source de vérité** : l'affichage ne peut pas diverger de l'état réel.

---

## C. Gestion des règles

### Rôle de Chess.js

Chess.js contient la position (FEN), le joueur au trait, les droits de roque, la case de prise en passant, les compteurs
et l'historique. Il génère les **coups légaux** et détecte les fins de partie. ChessBot ne réimplémente aucune règle :
`ChessGame` interroge Chess.js et lui transmet les coups.

### Déplacements légaux

- `ChessGame.canSelect(case)` : vrai seulement si c'est le tour du joueur, si la partie n'est ni en pause ni terminée,
  et si la pièce lui appartient.
- `ChessGame.getTargets(case)` appelle `chess.moves({ square, verbose: true })` et regroupe les coups par case
  d'arrivée : `{ to, isCapture, isPromotion }`.
- `resolveClick()` renvoie une action (`select`, `deselect`, `move`, `promote`, `ignore`) sans rien modifier.
- `ChessGame.play()` appelle `chess.move()`, qui **lève une exception pour un coup illégal** : elle est interceptée et
  le coup est refusé, la position ne change pas.

### Captures

Une capture est reconnue par le champ `move.captured` des coups Chess.js. La prise en passant est donc bien comptée et
affichée comme une capture : son drapeau Chess.js est `e`, pas `c`, mais son `captured` vaut `'p'`.
`getCaptures()` relit l'historique Chess.js à chaque coup pour lister les pièces prises par chaque camp.

### Règles spéciales

| Règle | Fonctionnement |
| --- | --- |
| Roque | Proposé au roi (g1/c1, g8/c8) uniquement si Chess.js l'autorise (roi et tour jamais déplacés, cases libres, cases traversées non attaquées) ; Chess.js déplace la tour |
| Prise en passant | Proposée juste après l'avance de deux cases d'un pion adverse, plus au coup suivant ; Chess.js retire le pion pris |
| Promotion | Chess.js génère 4 coups (dame, tour, fou, cavalier) vers la même case, regroupés en une destination. `askPromotion()` ouvre la boîte de choix. Un coup de promotion sans pièce est refusé par Chess.js : aucune dame n'est imposée |
| Échec | `getCheckedKingSquare()` (via `chess.isCheck()` et `findPiece()`) → halo rouge ; seuls les coups qui parent l'échec sont générés |
| Clouage | Une pièce clouée n'a aucun coup légal |

### Fins de partie

`ChessGame.getStatus()` renvoie `{ isOver, reason, winner }` :

| `reason` | Détection |
| --- | --- |
| `checkmate` | `chess.isCheckmate()` (vainqueur = l'autre camp) |
| `stalemate` | `chess.isStalemate()` |
| `insufficient` | `chess.isInsufficientMaterial()` |
| `repetition` | `chess.isThreefoldRepetition()` |
| `fifty` | `chess.isDrawByFiftyMoves()` (100 demi-coups) |
| `resignation` | `ChessGame.resign()` (vainqueur = le robot) |

`createResult()` traduit ce statut du point de vue du joueur : victoire, défaite ou nul, avec la raison, le gagnant,
le score officiel (`1 – 0`, `0 – 1`, `½ – ½`) et le niveau.

---

## D. Intelligence artificielle

### Stockfish et pourquoi ce choix

Stockfish est un moteur d'échecs open source parmi les plus forts au monde. Stockfish.js en est une compilation en
WebAssembly qui tourne dans un navigateur. Raisons du choix :
- il joue vraiment de façon stratégique, ce qu'exige la réponse Q9 du mandant ;
- il propose un réglage de force officiel (`Skill Level`) ;
- il fonctionne localement, sans serveur ;
- il est prévu dès le cahier des charges.

**Variante retenue : *lite single-threaded*** (environ 1,9 Mo). La version complète pèse environ 94 Mo, et la variante
multi-thread exige des en-têtes serveur particuliers (COOP/COEP). La version lite reste bien plus forte qu'un joueur
humain.

### Fonctionnement du Web Worker

Un Web Worker exécute un script dans un fil d'exécution séparé de la page. Le calcul du robot ne bloque donc pas
l'interface : un `setTimeout(0)` de la page est servi en 0 ms pendant la réflexion (mesuré en phase 6).
`stockfish-19-lite-single.js` est lui-même le script du Worker : `main.js` crée **un seul Worker** avec
`new Worker(ENGINE_PATH)` au chargement, et ne le recrée qu'au début d'une nouvelle partie, s'il est tombé en panne
(`ensureEngine()`). Le `.js` charge ensuite le `.wasm` de même nom placé à côté de lui.

### Communication UCI

UCI (*Universal Chess Interface*) est un protocole texte : une commande par message.

```
→ uci                       ← id name Stockfish 19 Lite WASM … option name … uciok
→ isready                   ← readyok
→ ucinewgame                (nouvelle partie)
→ setoption name Skill Level value 6
→ position fen <FEN>
→ go movetime 1000          ← info … pv e7e5 …   ← bestmove e7e5
→ stop                      (le moteur répond aussitôt « bestmove » avec le meilleur coup trouvé)
```

`EngineClient` lit les options **réellement annoncées** par le moteur : `Skill Level` 0–20, `UCI_Elo` 1320–3190,
`Threads` limité à 1… `setOption()` refuse une option absente ou une valeur hors bornes.
Chaque `go` produit exactement un `bestmove` : les recherches sont gardées dans une **file**, et chaque réponse est
attribuée à la recherche la plus ancienne.

Le robot convertit le coup UCI (ex. `e7e8q`) en coup Chess.js **seulement s'il figure dans les coups légaux**
(`chess.moves()`). Sinon, il joue un coup de secours (voir plus bas).

### Différences entre les trois niveaux

Réglages dans `js/config.js` (`DIFFICULTIES`) :

| Niveau | `skillLevel` | `movetime` |
| --- | --- | --- |
| Facile | 0 | 300 ms |
| Moyen | 6 | 1000 ms |
| Difficile | 20 | 3000 ms |

En dessous de 20, Stockfish choisit volontairement, avec une part de hasard, un coup moins bon parmi plusieurs
candidats. `UCI_Elo` n'a pas été retenu : Stockfish le convertit lui-même en `Skill Level`, et son minimum (1320)
correspond au niveau 0.

Mesures (`tools/calibrate-levels.mjs`, résultats dans `docs/calibration-niveaux.md`) :
- positions tactiques réussies : 34/40, 37/40 et 40/40 ;
- matchs : Moyen bat Facile 2–0, Difficile bat Moyen 2–0.

### Temps maximal de réflexion (5 s)

| Protection | Valeur | Où |
| --- | --- | --- |
| Temps demandé au moteur | 300 / 1000 / 3000 ms | `DIFFICULTIES.movetime` |
| `stop` envoyé au moteur | 4300 ms | `ENGINE_STOP_AFTER_MS` → `EngineClient.search()` |
| Recherche close sans réponse (dernier coup `pv` annoncé, sinon aucun) | 4800 ms | `ENGINE_GIVE_UP_AFTER_MS` |
| Délai global de la réflexion, attente du chargement du moteur comprise | 4950 ms | `robot.js` (`withDeadline`, marge `DEADLINE_MARGIN_MS` = 150) |

Temps mesurés dans le navigateur (phase 8) : jusqu'à 311 ms en Facile, 1026 ms en Moyen et 3014 ms en Difficile.

### Erreurs et recherches annulées

- **Génération** : `robot.cancel()` incrémente un compteur lors d'une pause, d'un abandon ou d'une nouvelle partie. Un
  résultat d'une ancienne génération est ignoré.
- **Position** : la FEN est comparée avant et après la recherche ; un résultat calculé pour une autre position est ignoré.
- **File UCI** : une réponse tardive (après annulation ou expiration) ne peut pas être prise pour celle de la recherche suivante.
- **Panne** (Worker introuvable, muet, planté ou arrêté) : coup légal **de secours** tiré au hasard parmi les coups
  Chess.js, précision « moteur indisponible, coup de secours joué » dans le statut, partie jamais bloquée. Le moteur
  est recréé à la partie suivante.
- **Jamais de recherche** en pause ou partie terminée (`shouldPlay()`), **jamais deux recherches** en même temps.

---

## E. Interface utilisateur

### Écrans

`index.html` contient 5 sections : `menu`, `config`, `game`, `end`, `quit`. `showScreen(nom)` en affiche une seule
(attribut `hidden` sur les autres), déplace le focus sur son titre et change le titre de l'onglet. Aucun rechargement :
l'état reste en mémoire. Les boîtes de dialogue (abandon, promotion) sont des éléments natifs `<dialog>` : fond voilé,
focus piégé, touche Échap.

### Échiquier et orientation

`renderBoard(conteneur, couleur)` crée 64 `<div class="square" data-square="e4">`. Chaque case garde **son vrai nom
Chess.js** : pour le joueur Noirs, `getDisplayRows('b')` renvoie simplement l'ordre inverse (rotation de 180°). Aucune
rotation CSS n'est utilisée : les pièces et les coordonnées restent à l'endroit, et un clic désigne toujours la vraie case.
`renderPieces()` affiche les SVG (`wK.svg`…) à 88 % de la case. Les états visuels (sélection, dernier coup, coup
possible, capture possible, échec) sont des classes CSS posées par `setSquareState()`, avec les valeurs de la maquette
Figma. Grille ARIA (`grid` / `row` / `gridcell`) et navigation au clavier (une seule case atteignable par Tab, flèches,
Entrée / Espace).

### Historique et captures

`getHistoryRows()` regroupe les coups Chess.js par numéro de tour, numéro lu dans la FEN d'avant le coup.
`formatMove()` écrit la notation française longue (`Cg1-f3`, `Fc4xf7+`, `O-O-O`, `e7-e8=D`, `e5xd6 e.p.`).
L'avantage matériel est la différence des valeurs des pièces prises (1, 3, 3, 5, 9 ; roi 0). C'est un décompte, pas
une évaluation.

### Pause et reprise

La pause est un état de `ChessGame` (`paused`). En pause, `play()` refuse tout coup et `isPlayerTurn()` est faux : la
sélection est bloquée par la logique existante. Le voile n'est qu'un repère visuel.
- `togglePause()` met la partie en pause et appelle `robot.cancel()`.
- À la reprise, `boardController.refresh()` relance la boucle (`onUpdate` → `robot.update()`), qui reprend la
  recherche si c'est au robot.

### Écran de résultat

Programmé une seule fois par partie, 1,5 s après la fin (`END_SCREEN_DELAY_MS`) ; immédiat après un abandon. Il affiche
le titre (VICTOIRE / DÉFAITE / MATCH NUL), le gagnant, la raison, le score et le niveau, avec « Recommencer » (mêmes
paramètres, état entièrement remis à zéro) et « Menu principal ».

### Adaptation responsive

- La taille de l'échiquier est portée par `.board-wrap` : `min(560px, 100vh − 190px, 100%)`, minimum 280 px. Toutes
  les tailles internes sont relatives à la case.
- En dessous de 1200 px, la mise en page passe à une colonne (l'échiquier d'abord) ; en dessous de 640 px, l'en-tête et
  les cartes s'empilent.
- Vérifié à 7 dimensions, de 1920 × 1080 à 390 × 844 (phase 8).

---

## F. Fonctionnement hors ligne

- **Bibliothèques locales** : Chess.js, Stockfish, la police et les pièces sont copiés dans `vendor/`, `fonts/` et
  `assets/`. Aucune URL externe dans le code, aucune dépendance npm.
- **Fichiers WASM** : `stockfish-19-lite-single.wasm` est chargé par le Worker depuis le serveur local, avec le type
  `application/wasm` fourni par `tools/server.js` (vérifié en phase 8).
- **Aucun service distant** : pas de backend, pas de base de données, pas de compte. L'état de la partie vit en mémoire
  (CDC §7, réponses Q33–Q36).
- **Serveur local** : les navigateurs interdisent les Web Workers et les modules ES pour une page ouverte en `file://`.
  `tools/server.js` (modules Node intégrés uniquement) sert le dossier sur `http://localhost:8080`. Il refuse les chemins
  qui sortent du projet. `lancer.bat` le démarre et ouvre le navigateur ; il utilise `pushd` pour fonctionner aussi
  depuis un chemin réseau (`\\wsl.localhost\…`).

---

## G. Tests

### Les cinq suites

| Suite | Commande | Moteur | Résultat (phase 8) |
| --- | --- | --- | --- |
| Tests unitaires | `npm test` | vrai Stockfish (9 tests) + Worker simulé | **177/177** |
| Scénario de bout en bout | `npm run test:browser` | vrai Stockfish | **191/191** |
| Responsive | `npm run test:responsive` | robot désactivé (mise en page) | **86/86** |
| Hors ligne | `npm run test:offline` | vrai Stockfish | **14/14** |
| Campagne complémentaire | `npm run test:campaign` | vrai Stockfish | **17/17** |

Depuis le dossier WSL, les commandes npm lancées côté Windows échouent (chemin réseau) : lancer directement les mêmes
scripts avec `node.exe` (voir README).

### Tests unitaires (Node, `node:test`, sans dépendance)

| Fichier | Tests | Contenu |
| --- | --- | --- |
| `setup.test.js` | 4 | Fichiers indispensables, Chess.js fonctionnel |
| `state.test.js` | 8 | Paramètres, validation, résultat d'abandon |
| `board.test.js` | 12 | 64 cases, couleurs, orientations, coordonnées, position initiale, SVG |
| `game.test.js` | 52 | Chaque pièce, coups illégaux, roque, prise en passant, promotion, échec, clouage, fins, sélection |
| `panels.test.js` | 45 | Notation, historique, captures, avantage, statut, partie de l'Opéra (Morphy, 1858) |
| `result.test.js` | 16 | Pause, abandon, résultat de chaque fin de partie |
| `engine.test.js` | 18 | 9 avec le **vrai Stockfish** dans Node (`tools/stockfish-node.cjs`), 9 avec un Worker simulé (moteur muet, panne, réponse tardive, délais) |
| `robot.test.js` | 22 | Robot avec un Worker simulé : quand jouer, protections, pannes, pause, reprise |

Toutes les positions testées sont de vraies positions d'échecs (FEN) jouées avec Chess.js.

### Tests navigateur

Chrome en mode headless, piloté par le protocole DevTools sans aucune bibliothèque : vrais clics souris et touches
clavier, lecture de la page, captures d'écran. L'accès de test (`?test` dans l'adresse) permet de partir d'une
position FEN, de jouer l'adversaire à la main ou de provoquer une vraie panne du Worker ; il est inactif sans `?test`.

- **`navigation.mjs`** : tous les écrans et toutes les phases 1–7, dont la section robot avec le vrai Stockfish, sous
  résolution DNS externe bloquée.
- **`responsive.mjs`** : 7 dimensions × menu, configuration, partie jouée, abandon, résultat (visibilité, lisibilité,
  débordements, chevauchements).
- **`offline.mjs`** :
  - origine de toutes les requêtes, celles du Web Worker comprises ;
  - puis navigateur sans Internet (proxy inexistant et DNS bloqué), rechargement, 6 coups contre Stockfish.
- **`campaign.mjs`** : les 4 promotions au clic, répétition et matériel insuffisant jusqu'au résultat, 25 coups du robot
  vérifiés aux 3 niveaux.

### Hors ligne réel

Blocage prouvé : trois sites externes sont inaccessibles depuis la page. La coupure de la connexion au niveau du
système n'a pas été faite automatiquement (voir H).

---

## H. Limites connues

- **Niveau Facile encore relativement fort** : `Skill Level 0` est le minimum de Stockfish ; Facile saisit souvent les
  pièces en prise (34/40 positions tactiques). Il faudrait ajouter des erreurs volontaires hors de Stockfish pour aller
  plus bas.
- **Calibration statistique limitée** : 2 parties par paire de niveaux montrent leur ordre, pas un écart chiffré.
- **Navigateurs et appareils non testés** : Firefox, Edge (même moteur que Chrome, mais non lancé), vrais appareils
  mobiles et écrans tactiles (390 × 844 est une émulation), lecteur d'écran réel.
- **Tests faits à la main recommandés** : coupure réseau du système, double-clic réel sur `lancer.bat`.
- **Moteur introuvable au démarrage (404)** : testé uniquement avec un Worker simulé.
- **Pause** : à la reprise, le robot recommence sa recherche depuis le début.
- **Confirmation d'abandon** : la partie n'est pas mise en pause pendant la confirmation ; le robot peut terminer son
  coup en cours.
- **Lancement** : nécessite Node.js sur le PC. `npm` lancé depuis Windows ne fonctionne pas dans un chemin réseau WSL.
- **Pas de sauvegarde** des parties (hors périmètre, réponse Q33).
- **Code inutilisé mineur** : `MAX_THINK_TIME_MS` (`config.js`) et `getCurrentScreen()` (`screens.js`) sont définis
  mais jamais appelés. La limite réelle est portée par `ENGINE_STOP_AFTER_MS` / `ENGINE_GIVE_UP_AFTER_MS` et le délai
  global du robot.

---

## I. Conclusion technique

L'architecture repose sur trois principes, qui expliquent la plupart des choix :
1. **Une seule source de vérité.** Chess.js et `ChessGame` portent la position, la pause et l'abandon ; tout l'affichage
   en est recalculé.
2. **La logique est séparée de la page.** `js/game/` et `js/ai/` sont testables avec Node.
3. **Le robot est méfiant envers ses propres résultats.** Génération, FEN, file UCI, vérification par Chess.js, délais
   et coup de secours garantissent qu'il ne joue jamais un coup illégal, périmé ou hors délai.

L'ensemble répond aux critères de validation du cahier des charges (§9.5), vérifiés par 485 vérifications
automatisées réussies dans la phase 8.
