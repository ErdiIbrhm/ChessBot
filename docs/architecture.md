# ChessBot — Architecture

Ce document décrit l'architecture retenue et la justifie. Il sera complété à chaque phase.
Sources : cahier des charges (§5, §6, §7, §11), réponses du mandant (Q37–Q41), maquette Figma.

## 1. Vue d'ensemble

ChessBot est une **application web statique à page unique** : un fichier `index.html`, des feuilles CSS,
des modules JavaScript et deux bibliothèques embarquées. Il n'y a ni backend, ni base de données,
ni compte utilisateur (CDC §7.1, réponses Q33–Q36). L'état de la partie vit uniquement en mémoire.

```
 Utilisateur
     │ clics
     ▼
 ┌──────────────────────── Thread principal (page) ────────────────────────┐
 │                                                                         │
 │  Interface (js/ui/)            Gestionnaire de partie (js/game/)        │
 │  ─ écrans, dialogues    ◄────► ─ état : tour, pause, fin, résultat      │
 │  ─ échiquier                   ─ orchestre joueur ↔ robot               │
 │  ─ historique, captures,       │                     │                  │
 │    statut                      ▼                     ▼                  │
 │                         Chess.js (vendor/)    Client moteur (js/ai/)    │
 │                         ─ règles, coups       ─ envoie la position,     │
 │                           légaux, fins          applique la limite 5 s  │
 └───────────────────────────────────────────────────────│─────────────────┘
                                                postMessage (texte UCI)
                                                         ▼
                                    ┌──────── Web Worker (thread séparé) ────────┐
                                    │  Stockfish 19 lite (WASM)                  │
                                    │  calcule le meilleur coup sans bloquer     │
                                    │  l'interface                               │
                                    └────────────────────────────────────────────┘
```

Cela reprend les composants du CDC §6.1 : interface utilisateur, gestionnaire de partie,
moteur de règles (Chess.js), IA (Stockfish.js) et gestion de l'historique.

## 2. Organisation des fichiers

### Existant (après la phase 8)

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page unique ; chaque écran est une `<section class="screen" data-screen="…">` |
| `css/tokens.css` | Jetons de design issus de Figma (couleurs, rayons, police) |
| `css/main.css` | Base, boutons, cartes, menu, configuration, fin de partie, quitter, dialogue |
| `css/game.css` | Écran de jeu : en-tête, grille 3 colonnes, panneaux, barre de statut |
| `css/board.css` | Échiquier : cases, coordonnées, pièces, états visuels (sélection, dernier coup, coup/capture possible, échec), focus clavier |
| `js/main.js` | Point d'entrée : relie les boutons à la navigation, à l'état et au contrôleur de l'échiquier (voir §2.1, §2.3) |
| `js/config.js` | Constantes partagées : version, moteur, temps max, couleurs, niveaux, paramètres par défaut |
| `js/state.js` | Paramètres de la partie (couleur, difficulté) en mémoire, avec validation |
| `js/game/result.js` | `createResult()` : résultat de toute fin de partie (mat, pat, nulles, abandon) du point de vue du joueur |
| `js/game/squares.js` | Géométrie : noms de cases a1–h8, couleur des cases, ordre d'affichage et coordonnées selon l'orientation |
| `js/game/position.js` | Liste des pièces d'une position à partir de Chess.js ; noms français des pièces |
| `js/game/game.js` | Classe `ChessGame` : partie en cours (instance Chess.js), tour du joueur, coups légaux, coups, échec, pause, abandon, fins de partie |
| `js/game/selection.js` | `resolveClick()` : décide de l'action d'un clic (sélectionner, désélectionner, jouer, promouvoir, ignorer) |
| `js/game/notation.js` | `formatMove()` : notation française longue d'un coup Chess.js |
| `js/game/history.js` | `getHistoryRows()` : historique par tour depuis `chess.history({ verbose: true })` |
| `js/game/material.js` | `getCaptures()`, `getMaterialBalance()`, `PIECE_VALUES` : prises et avantage matériel |
| `js/game/status.js` | `getStatusInfo()` : état, texte et précision de la barre de statut |
| `js/ui/board.js` | Rendu de l'échiquier : 64 cases, coordonnées, pièces SVG, application des états visuels |
| `js/ui/boardController.js` | Clics et clavier sur les cases → sélection, coups, promotion, surbrillances ; prévient `onUpdate` après chaque changement |
| `js/ui/panels.js` | `renderGamePanels()` : affiche historique, pièces capturées, avantage matériel, statut |
| `js/ui/promotion.js` | Boîte de dialogue de choix de la pièce de promotion |
| `js/ui/screens.js` | Navigation : affiche un écran, masque les autres, gère focus et titre d'onglet |
| `js/ui/views.js` | Lecture du formulaire de configuration, remplissage de l'en-tête et de l'écran de fin |
| `js/ai/engine.js` | `EngineClient` : Web Worker Stockfish, protocole UCI, options annoncées, recherches, délais, réponses tardives |
| `js/ai/robot.js` | `createRobot()` : quand chercher, vérification du coup par Chess.js, protections (génération, FEN), coup de secours |
| `tools/server.js` | Serveur statique local (nécessaire aux Workers et modules ES) |
| `tools/stockfish-node.cjs`, `tools/node-engine.js` | Le même moteur lancé dans Node (tests d'intégration, calibration) |
| `tools/calibrate-levels.mjs` | Mesure des trois niveaux avec le vrai moteur (résultats : `docs/calibration-niveaux.md`) |
| `assets/pieces/cburnett/` | 12 pièces SVG et leur licence (voir §7.3) |
| `tests/*.test.js` | Tests unitaires (`npm test`) |
| `tests/browser/navigation.mjs` | Scénario de bout en bout dans Chrome headless (`npm run test:browser`) |
| `tests/browser/harness.mjs` | Socle commun des scénarios de la phase 8 (serveur, navigateur, DevTools, Workers) |
| `tests/browser/responsive.mjs`, `offline.mjs`, `campaign.mjs` | Phase 8 : 7 dimensions d'écran, hors ligne réel, cas complémentaires |

`state.js`, `config.js` et les modules de `game/` n'utilisent pas le DOM : ils sont testés directement avec Node.
Les modules `ui/` sont les seuls à manipuler la page.

### 2.1 Navigation entre les écrans (phase 2)

```
            Nouvelle partie                 Commencer (enregistre couleur + niveau)
   Menu ─────────────────────► Configuration ──────────────────────────────► Partie
    │  ▲                           │                                          │  ▲
    │  └───────── Retour ──────────┘          Abandonner → dialogue           │  │ Annuler / Échap
    │  ▲                                       de confirmation ───────────────┘  │
    │  │                                             │ Abandonner (confirmé)    │
    │  └──────────── Menu principal ───────── Fin de partie ── Recommencer ─────┘
    │  ▲
    └──┴── Quitter ⇄ « Au revoir » (Retour au menu)
```

- `screens.showScreen(nom)` : une seule section visible (attribut `hidden` sur les autres), sans
  rechargement. Le focus va sur le titre de l'écran (`data-screen-focus`) pour le clavier et les lecteurs
  d'écran ; le titre de l'onglet change.
- **Configuration** : boutons radio natifs dans un `<form>` (sélection à la souris et aux flèches du
  clavier, état annoncé par les lecteurs d'écran). Les cartes sont stylées via `:has(input:checked)`.
  « Commencer » est le bouton d'envoi : il valide et enregistre les choix dans `state.js`.
  « Retour » n'enregistre rien : la configuration rouvre sur les derniers choix *validés*.
- **Abandon** : élément natif `<dialog>` ouvert avec `showModal()` (fond voilé, focus piégé, Échap = Annuler,
  focus initial sur « Annuler », le choix sans risque). Le résultat d'abandon ne dépend d'aucune règle
  (défaite, raison « Abandon du joueur », score selon la couleur) : il est donc déjà affiché réellement.
- **Recommencer** relance l'écran Partie avec les mêmes paramètres ; la réinitialisation de l'échiquier et de
  l'historique sera branchée au même endroit (`startGame()` de `main.js`) dans les phases suivantes.

### 2.2 Échiquier (phase 3)

```
 game/squares.js            game/position.js              ui/board.js
 ───────────────            ────────────────              ───────────
 getDisplayRows(couleur) ─┐  getPieces(chess) ─┐
 isLightSquare(case)      │  (Chess.js .board())│
                          ▼                     ▼
                  renderBoard(conteneur, couleur)  →  64 <div class="square" data-square="e4">
                  renderPieces(conteneur, pièces)  →  <img class="piece" src="assets/pieces/cburnett/wK.svg">
                  setSquareState(conteneur, état, cases)  →  classes square--selected / --last-move / --move / --capture
```

- **Noms réels, ordre d'affichage variable.** Chaque case garde son nom Chess.js (`data-square`). Pour le joueur
  Noirs, `getDisplayRows('b')` renvoie simplement l'ordre inverse (rotation de 180°) : h1 en haut à gauche, a8 en
  bas à droite. On ne retourne pas l'échiquier avec une transformation CSS, ce qui inverserait aussi les pièces,
  le texte des coordonnées et compliquerait les clics.
- **Coordonnées** dans les cases, comme sur un échiquier de tournoi : lettres sur la rangée du bas, chiffres sur la
  colonne de gauche, dans la couleur de la case opposée (discrètes). Minuscules, comme dans la notation (`Cg1-f3`).
- **Pièces** : `<img>` des SVG cburnett, chemin construit à partir des codes Chess.js (`w` + `K` → `wK.svg`),
  88 % de la case. Le nom complet est donné par l'`aria-label` de la case (« e1, roi blanc »).
- **Taille** : 560 px (maquette) ou moins si la fenêtre est trop basse (`min(560px, 100vh − 190px)`), toujours carré.
  Les tailles internes (pièces, points, anneaux, coordonnées) sont en pourcentages ou en unités relatives à la case
  (`cqw`), donc proportionnelles.
- **États visuels** préparés, sans logique : valeurs Figma — sélection jaune 70 %, dernier coup jaune 55 %,
  coup possible point vert `#2F6B46` 55 % (22/70), capture possible anneau `#C0392B` (62/70, trait 6/70).
- **Accessibilité** : `role="grid"` / `row` / `gridcell` et `aria-label` par case ; navigation au clavier
  ajoutée en phase 4 (§2.3).

### 2.3 Déplacements et règles (phase 4)

```
 clic / Entrée sur une case
        │
        ▼
 ui/boardController.js ── resolveClick(partie, sélection, case) ──► game/selection.js   (décide, ne modifie rien)
        │                                                            └─ ChessGame.canSelect / getTargets
        │ action
        ├─ select / deselect ─► setSquareState (sélection, points, anneaux)
        ├─ move ──────────────► ChessGame.playPlayerMove() ──► Chess.js .move()
        ├─ promote ───────────► askPromotion() (dialogue) ──► ChessGame.playPlayerMove({ promotion })
        └─ après un coup : renderPieces(ChessGame.getPieces()) + dernier coup + échec + statut
```

- **Une seule source de vérité : Chess.js.** `ChessGame` ne réimplémente aucune règle. Après chaque coup,
  l'affichage est reconstruit à partir de `chess.board()` : il ne peut pas diverger de l'état réel.
- **Sélection** : `resolveClick` est une fonction pure (testée sans navigateur). Seules les pièces du joueur,
  à son tour, sont sélectionnables ; même case = désélection ; autre pièce à soi = changement ; destination
  légale = coup ; autre case = désélection sans coup.
- **Coups légaux** : `ChessGame.getTargets(case)` regroupe les coups Chess.js par destination ; `isCapture`
  vient de `move.captured` (la prise en passant est donc bien affichée comme une capture) ; les 4 coups de
  promotion vers une même case forment une seule destination.
- **Promotion** : `<dialog>` avec 4 boutons (pièces SVG de la couleur du joueur). Chess.js refuse un coup de
  promotion sans pièce : aucune dame n'est imposée. Annuler (bouton ou Échap) ne joue rien et garde le pion
  sélectionné. Tant que le dialogue est ouvert, l'échiquier est inaccessible.
- **Échec** : halo rouge sur la case du roi (`square--check`, couleur « danger » du projet — état absent de la
  maquette). Les coups qui laisseraient le roi en échec ne sont jamais proposés (Chess.js).
- **Tour du robot** : sans IA (phase 6), le joueur ne peut plus jouer après son coup ; le statut indique
  « Tour du robot ». `boardController.playOpponentMove(coup)` est l'entrée prévue pour le robot.
- **Fins de partie** : `ChessGame.getStatus()` (mat, pat, matériel insuffisant, répétition, 50 coups) ; le statut
  affiche « Partie terminée : … » et l'échiquier est bloqué. L'écran de résultat complet viendra en phase 7.
- **Clavier** : une seule case atteignable par Tab (« roving tabindex »), flèches pour se déplacer dans l'ordre
  affiché (donc aussi en vue Noirs), Entrée ou Espace pour sélectionner / jouer.
- **Accès de test** : avec l'adresse `?test`, `main.js` expose `window.chessbotTest` (partir d'une FEN, jouer un
  coup de l'adversaire, lire la FEN). Il sert aux tests navigateur des règles particulières tant que le robot
  n'existe pas ; il est inactif en utilisation normale.

### 2.4 Historique, captures, matériel et statut (phase 5)

```
                      chess.history({ verbose: true })   ← seule source (Chess.js)
                         │            │            │
           game/history.js   game/material.js   game/status.js (+ ChessGame.getStatus)
           (notation.js)     captures, bilan      état, texte, précision
                         └────────────┼────────────┘
                                      ▼
   boardController ── onUpdate(partie) ──► ui/panels.js renderGamePanels()
   (après chaque coup,                        historique · captures · avantage · statut
    nouvelle partie, promotion)
```

- **Rien n'est stocké en double** : les panneaux sont recalculés à partir de l'historique Chess.js à chaque
  changement. L'échiquier, la sélection et le dernier coup sont mis à jour juste avant par `boardController`,
  dans la même fonction `refreshAll()` : tout reste synchronisé.
- **Historique** : une ligne par tour (numéro tiré de la FEN avant le coup), coup des Blancs puis des Noirs ;
  tour incomplet laissé vide (aucun coup inventé) ; « … » côté Blancs si la partie démarre avec les Noirs au trait.
  Dernière ligne mise en évidence (maquette), liste qui défile dans le panneau de 620 px, dernier coup visible.
- **Notation** : française longue (§7.1) construite depuis l'objet `Move` (pièce, cases, `captured`, `promotion`,
  `isKingsideCastle()`…) ; `+` / `#` repris du SAN de Chess.js.
- **Captures** : `move.captured` de chaque coup, rangé selon le camp qui a pris (`move.color`). Prise en passant
  et pièce issue d'une promotion correctement comptées (Chess.js donne le type réel de la pièce prise).
  Panneaux de la maquette : « Capturées par le joueur » / « par le robot » selon la couleur choisie.
- **Avantage matériel** : différence des valeurs conventionnelles des pièces prises (1, 3, 3, 5, 9 ; roi 0).
  Simple décompte, pas une évaluation. Chaque panneau l'affiche de son point de vue (« +3 » en or / « −3 »),
  « égalité » sinon (texte de la maquette). Limite assumée : une promotion sans capture n'apparaît pas.
- **Statut** : vert « À votre tour », or « Le robot réfléchit… » (phase 6, voyant qui pulse), rouge en cas
  d'échec, gris en fin de partie avec la raison (mat et vainqueur, pat, matériel insuffisant, répétition, 50 coups).

### 2.5 Robot Stockfish (phase 6)

```
 coup du joueur ─► boardController.refreshAll() ─► onUpdate ─► panneaux + robot.update()
                                                                  │ tour du robot, partie en cours,
                                                                  │ pas déjà en réflexion ?
                                                                  ▼
                       robot.think()  (génération g, FEN f)   « Le robot réfléchit… »
                           │  setoption Skill Level · position fen f · go movetime
                           ▼
 Web Worker ── EngineClient.search() ── bestmove / délai / panne
                           │
                           ▼  génération toujours g ? FEN toujours f ? coup dans chess.moves() ?
               boardController.playOpponentMove(coup) ─► refreshAll() ─► panneaux (« À votre tour »)
```

- **Un seul Worker** pour toute l'application, créé au démarrage (chargement en arrière-plan) et recréé
  seulement s'il est tombé en panne, au début d'une nouvelle partie.
- **Le joueur ne peut pas jouer pendant la réflexion** : ce n'est pas son tour pour Chess.js
  (`ChessGame.isPlayerTurn()` faux), donc tous les clics sont ignorés (phase 4).
- **Coups tardifs impossibles** : nouvelle partie, abandon ou annulation incrémentent la génération ; un résultat
  d'une ancienne génération ou calculé pour une autre position est ignoré ; côté moteur, chaque `go` a sa place
  dans une file et sa réponse ne peut pas être attribuée à une autre recherche.
- **Panne du moteur** (Worker introuvable, muet, arrêté, ou plantage pendant une recherche) : coup légal de secours
  (hasard parmi les coups de Chess.js), précision « moteur indisponible, coup de secours joué » dans le statut,
  partie jamais bloquée ; moteur recréé à la partie suivante. Une recherche terminée « annulée » sans que le robot
  l'ait demandé (génération inchangée) est traitée comme une panne, pas ignorée.

### 2.6 Pause, reprise et fins de partie (phase 7)

```
                Pause                                   mat, pat, nulle (Chess.js)
   en cours ─────────────► en pause          en cours ───────────────────────────► terminée
      ▲      Reprendre        │                  │  Abandonner (confirmé)                │ 1,5 s
      └───────────────────────┘                  └──────────────────────► abandonnée ──┴──► écran de résultat
```

- **Une seule source de vérité : `ChessGame`.** Elle porte la position (Chess.js), `paused` et `resigned`.
  `getStatus()` renvoie aussi l'abandon (`reason: 'resignation'`, vainqueur = robot). En pause ou partie terminée,
  `play()` refuse tout coup (joueur, robot, accès de test) et `isPlayerTurn()` est faux : la sélection est bloquée
  par la logique existante (phase 4), le voile n'est qu'un repère visuel.
- **Pause pendant la réflexion** : `main.togglePause()` met la partie en pause puis appelle `robot.cancel()`
  (génération incrémentée, `stop` envoyé) ; le résultat tardif est ignoré. `robot.shouldPlay()` est faux en pause.
  **Reprise** : `boardController.refresh()` → `onUpdate` → `robot.update()` relance une recherche complète si c'est
  toujours au robot (même position, même niveau).
- **Fin de partie** : `onUpdate` détecte `getStatus().isOver` et programme une seule fois l'écran de résultat après
  1,5 s (le dernier coup reste visible) ; Pause et Abandonner sont désactivés. L'abandon (confirmé) appelle
  `game.resign()`, arrête le robot et affiche le résultat aussitôt.
- **Résultat** : `createResult(partie, paramètres)` → issue (victoire / défaite / nul), raison, gagnant, score
  officiel, niveau. Écran de la maquette (1:44) + ligne « gagnant » sous le titre.
- **Recommencer** : `startGame()` crée une nouvelle `ChessGame` (pas de pause, pas de fin), annule l'écran de résultat
  programmé et la recherche du robot, reconstruit l'échiquier et les panneaux ; les paramètres sont conservés.

Choix de découpage : **un module par responsabilité réelle**, pas un fichier par fonctionnalité.
Historique et captures sont regroupés dans `panels.js` car ils se mettent à jour au même moment
à partir des mêmes données (l'historique de Chess.js). Il n'y a pas de module « règles » séparé :
Chess.js *est* le moteur de règles, l'envelopper dans une couche supplémentaire n'apporterait rien.

## 3. Intégration de Chess.js

- Fichier : `vendor/chess.js/chess.js` (build ESM officiel de la version 1.4.0), importé par
  `import { Chess } from '../vendor/chess.js/chess.js'`.
- Une instance `Chess` représente la partie en cours. Elle fournit :
  - `moves({ square, verbose: true })` → cases de destination légales d'une pièce, avec le drapeau
    de capture (affichage F06) ;
  - `move({ from, to, promotion })` → joue le coup ou lève une exception s'il est illégal (F05) ;
  - `history({ verbose: true })` → historique avec pièce, cases de départ/arrivée et pièce capturée
    (F08, F09) ;
  - `isCheck()`, `isCheckmate()`, `isStalemate()`, `isInsufficientMaterial()`,
    `isThreefoldRepetition()`, `isDrawByFiftyMoves()` → détection des fins de partie (F19–F22) ;
  - `fen()` → position transmise à Stockfish.
- Le roque, la prise en passant et la promotion sont gérés nativement par Chess.js (F16–F18).
- Vérifié en phase 1 : import dans Node et dans le navigateur, 20 coups légaux initiaux,
  refus d'un coup illégal, détection d'un mat.

## 4. Intégration de Stockfish.js et communication avec le Worker

**Variante retenue : `stockfish-19-lite-single` (≈ 1,9 Mo JS + WASM).**

| Variante | Taille | Contraintes | Décision |
| --- | --- | --- | --- |
| Complète (multi-thread) | ≈ 94 Mo | En-têtes COOP/COEP obligatoires | Rejetée : trop lourde, configuration serveur |
| Complète single-thread | ≈ 94 Mo | Aucune | Rejetée : chargement lent |
| **Lite single-thread** | **≈ 1,9 Mo** | **Aucune** | **Retenue** : légère, fonctionne sur tout serveur statique, largement assez forte |
| ASM.js | ≈ 3 Mo | Aucune | Rejetée : lente et faible |

**Contraintes vérifiées en phase 6** : le `.js` charge le `.wasm` du même nom placé à côté de lui (servi en
`application/wasm` par `tools/server.js`) ; aucune requête externe ; variante mono-thread, donc `Threads` est bloqué à 1
et aucun en-tête COOP/COEP n'est nécessaire ; dans le Worker, les commandes `go` et `setoption` sont mises en file tant
qu'une recherche tourne, `stop` et `position` sont traitées immédiatement (lu dans le code du moteur).

Le fichier `stockfish-19-lite-single.js` **est lui-même le script du Web Worker**. Le thread principal
le démarre avec `new Worker(ENGINE_PATH)` et dialogue avec lui en texte, selon le protocole **UCI** :

```
Page → Worker : uci                         Worker → Page : id name Stockfish 19 Lite WASM … uciok
Page → Worker : isready                     Worker → Page : readyok
Page → Worker : setoption name Skill Level value N      (selon la difficulté)
Page → Worker : position fen <FEN actuelle>
Page → Worker : go movetime <ms>  (ou go depth N)
                                            Worker → Page : info depth … (progression)
                                            Worker → Page : bestmove e7e5
Page → Worker : stop        (pause, abandon, ou filet de sécurité à 5 s)
```

Le coup `bestmove` (format `e7e5`, ou `e7e8q` pour une promotion) est rejoué via `chess.move()`,
ce qui garantit que le robot ne joue **que des coups légaux** (critère de validation §9.5).

**Limite de 5 secondes (F13)** — trois protections successives (phase 6) :
1. chaque niveau demande un `movetime` nettement inférieur à 5 s (300 / 1000 / 3000 ms) ;
2. à 4,3 s, `stop` est envoyé : Stockfish répond aussitôt avec le meilleur coup trouvé jusque-là ;
3. à 4,8 s, si le moteur n'a toujours pas répondu, la recherche est close avec le dernier coup annoncé dans les
   lignes `info … pv` (meilleur coup trouvé), sinon un coup légal de secours est joué. La réponse tardive éventuelle
   est ignorée ;
4. côté robot, un **délai global de 4,95 s** couvre toute la réflexion, *attente de l'initialisation du moteur
   comprise* (moteur encore en chargement ou muet) : au-delà, coup de secours.

Mesuré dans le navigateur (attente comprise) : 302 ms (Facile), 1013 ms (Moyen), 3001 ms (Difficile).

**Niveaux (F12, réponse Q8)** — options UCI vérifiées sur le moteur embarqué (`Skill Level` 0–20,
`UCI_Elo` 1320–3190) ; réglages dans `js/config.js`, mesurés par `tools/calibrate-levels.mjs` :

| Niveau | Skill Level | Temps | Comportement visé |
| --- | --- | --- | --- |
| Facile | 0 | 300 ms | Choisit souvent un coup moins bon (part de hasard voulue par Stockfish) |
| Moyen | 6 | 1000 ms | Protège ses pièces et saisit les captures, avec des imprécisions |
| Difficile | 20 | 3000 ms | Pleine force, anticipe les réponses adverses |

`UCI_LimitStrength` / `UCI_Elo` n'ont pas été retenus : Stockfish convertit de toute façon l'Elo demandé en
`Skill Level` (son minimum, 1320, correspond au niveau 0). Régler directement `Skill Level` donne la même plage,
avec une échelle simple de 0 à 20, plus facile à expliquer et à reproduire.

**Pause (F23)** : si le robot réfléchit, on envoie `stop` et on ignore le coup renvoyé ; à la reprise,
la recherche est relancée sur la même position.

## 5. Gestion de l'état

Le gestionnaire de partie conserve en mémoire : couleur du joueur, difficulté, instance Chess.js,
état courant et résultat. États envisagés :

```
menu → configuration → tourJoueur ⇄ robotRéfléchit → terminée → (recommencer | menu)
                          │   ▲            │   ▲
                          ▼   │            ▼   │
                          pause ◄──────────┘   │ (reprise : retour à l'état précédent)
```

Les données dérivées (historique affiché, pièces capturées, dernier coup) sont recalculées depuis
`chess.history({ verbose: true })` : une seule source de vérité, pas de risque d'incohérence.

Réalisé en phases 4 et 7 : l'instance Chess.js et les états pause / abandon vivent dans `ChessGame` (`js/game/game.js`), créée par
`startGame()` à chaque nouvelle partie ou « Recommencer » ; la sélection courante vit dans `boardController`.
Le gestionnaire initialement nommé `gameController.js` dans ce document correspond à ce découpage
`game.js` (état, sans DOM) + `boardController.js` (interaction).

## 6. Fonctionnement hors ligne

- Bibliothèques et police copiées dans le dépôt (`vendor/`, `fonts/`) ; aucune URL externe dans le code.
- Le serveur local `tools/server.js` n'utilise que les modules intégrés de Node et sert les bons types
  MIME (`application/wasm` est indispensable à Stockfish).
- Vérifié en phase 1 : chargement de la page dans Chrome headless → **0 requête hors de localhost**.
- Reste à faire en phase 8 : test complet avec la connexion réseau coupée.

## 7. Décisions validées (30.11.2026)

### 7.1 Notation de l'historique — notation française longue

Chaque coup est affiché avec la pièce, la case de départ et la case d'arrivée (F09, réponse Q5) :

| Coup | Affichage | Règle |
| --- | --- | --- |
| Cavalier g1 → f3 | `Cg1-f3` | Lettre française + départ + `-` + arrivée |
| Fou c4 prend f7 | `Fc4xf7` | `x` remplace `-` pour une capture |
| Pion e2 → e4 | `e2-e4` | Pas de lettre pour le pion |
| Pion e5 prend d6 en passant | `e5xd6 e.p.` | Mention « e.p. » |
| Promotion | `e7-e8=D` | `=` + pièce choisie |
| Petit / grand roque | `O-O` / `O-O-O` | Notation officielle |
| Échec / mat | suffixe `+` / `#` | Repris de Chess.js |

Lettres : R roi, D dame, T tour, F fou, C cavalier (légende déjà présente dans la maquette).
Construction à partir de `chess.history({ verbose: true })`, qui fournit `piece`, `from`, `to`,
`captured`, `promotion` et les drapeaux (roque, prise en passant). La présentation en deux colonnes
(Blancs / Noirs) par numéro de tour de la maquette est conservée ; les colonnes seront élargies
pour cette notation plus longue.

### 7.2 Bouton « Quitter »

Un script ne peut fermer que les fenêtres qu'il a lui-même ouvertes : `window.close()` est ignoré pour
un onglet ouvert par l'utilisateur. Le bouton affichera donc un écran simple « Merci d'avoir joué —
vous pouvez fermer cet onglet », avec un bouton de retour au menu. Aucune tentative de fermeture forcée.
**Réalisé en phase 2** : écran `data-screen="quit"` (« Merci d'avoir joué ! »), qui rappelle aussi de fermer la
fenêtre du serveur ouverte par `lancer.bat`.

### 7.3 Pièces SVG locales — jeu « cburnett »

- Dossier : `assets/pieces/cburnett/` (12 fichiers, `wK.svg` … `bP.svg`, 0,4 à 1 Ko chacun).
- Auteur : Colin M.L. Burnett. Licence : **GPLv2 ou ultérieure**, vérifiée dans `COPYING.md` du dépôt
  Lichess d'où proviennent les fichiers. Texte de la licence et attribution inclus dans le dossier.
- Compatible avec Stockfish (GPLv3) : la clause « ou ultérieure » permet l'usage sous GPLv3.
- Pourquoi ce jeu : style Staunton classique identique aux glyphes de la maquette (blancs contourés,
  noirs pleins), très lisible, standard reconnu. Contrôlé : aucun script ni lien externe dans les fichiers.
- Correspondance avec Chess.js : `couleur` (`w`/`b`) + `type.toUpperCase()` → nom du fichier.
- Écart mineur assumé : les pièces noires sont noir pur (`#000`) au lieu du brun très foncé `#1b130d`
  de la maquette ; différence à peine visible, fichiers laissés sans modification.

### 7.4 Lancement — conservation du lanceur Node.js

Analyse :
- Node.js est déjà installé sur le PC de développement (v22) et le même PC servira à la démonstration.
- `lancer.bat` = un double-clic ; il vérifie la présence de Node et affiche un message clair sinon.
- Le serveur n'a aucune dépendance npm et fonctionne hors ligne.
- Limite : sur un autre PC Windows, Node.js doit être installé une fois (installateur standard).

Décision : **le lanceur Node.js est conservé**. Il répond au CDC §11.3 (lancement simple et documenté)
dans le contexte scolaire. Si un PC cible sans Node.js devait être utilisé, une alternative sans
prérequis (serveur en PowerShell, intégré à Windows) pourra être ajoutée — non nécessaire à ce stade.

## 8. Charte graphique (maquette Figma)

Jetons relevés dans le fichier Figma (frames 1:2 et 1:66) et centralisés dans `css/tokens.css` :
fond `#1f1b18`, surfaces `#2b2521` / `#3a322c`, bordure `#4f453d`, accent or `#c8963e`,
texte `#f4ede3` / `#a89a8a`, danger `#d0605c`, cases `#ebd7b2` / `#a97b50`,
dernier coup `rgba(232,212,77,.55)`, pièce sélectionnée `rgba(242,201,76,.7)`. Police : Inter.
Ajoutés en phase 2 (frames 1:14, 1:44, 1:493, 1:494) : contour des pastilles de couleur `#8a7a6a`,
voile `rgba(0,0,0,.62)`, rayons 20 (dialogue), 24 (carte de configuration), 28 (carte de résultat).
Les pastilles Blancs / Noirs, de simples cercles dans Figma, sont reproduites en CSS (pas de fichier image).
Ajoutés en phase 3 (frame 1:99) : point « coup possible » `rgba(47,107,70,.55)`, anneau « capture possible »
`#c0392b` (jetons `--board-move-dot`, `--board-capture-ring`).
