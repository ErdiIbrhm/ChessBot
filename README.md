# ChessBot

Application web de jeu d'échecs contre une intelligence artificielle (Stockfish), fonctionnant **entièrement hors ligne**.
Projet de formation — IDA P4B, 2026 · version 1.0.

## Fonctionnalités

- Menu, configuration de la partie : couleur (Blancs / Noirs) et niveau du robot (Facile, Moyen, Difficile).
- Échiquier 8 × 8 orienté selon la couleur choisie, sélection à la souris ou au clavier, coups légaux et captures
  affichés, dernier coup et échec mis en évidence.
- Toutes les règles officielles : roque, prise en passant, promotion avec choix de la pièce, échec, mat, pat, matériel
  insuffisant, répétition, règle des 50 coups.
- Robot Stockfish 19 dans un Web Worker : réponse automatique (et premier coup si le joueur a les Noirs), trois niveaux
  mesurés, moins de 5 secondes par coup.
- Historique en notation française longue (`Cg1-f3`), pièces capturées, avantage matériel, barre de statut.
- Pause / reprise, abandon avec confirmation, écran de résultat (victoire, défaite, match nul), recommencer.
- Hors périmètre (cahier des charges) : multijoueur, comptes, sauvegarde des parties.

## Technologies

| Élément | Choix | Rôle |
| --- | --- | --- |
| Structure / style / logique | HTML5, CSS3, JavaScript (modules ES) | Application à page unique, sans framework |
| Règles des échecs | [Chess.js](https://github.com/jhlywa/chess.js) 1.4.0 (BSD-2-Clause) | Coups légaux, règles spéciales, fins de partie |
| Intelligence artificielle | [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.1, variante *lite single-threaded* (GPL-3.0) | Choix des coups du robot, dans un Web Worker |
| Police | Inter (variable, sous-ensemble latin, OFL-1.1) | Typographie de la maquette |
| Pièces | Jeu SVG « cburnett » de Colin M.L. Burnett (GPLv2+) | Rendu identique quel que soit le système |
| Serveur local et tests | Node.js (modules intégrés uniquement) | Aucune dépendance npm |

## Prérequis

- Windows (testé sous Windows 11).
- Un navigateur moderne : testé avec **Google Chrome** (158). Edge, Firefox et les appareils mobiles n'ont pas été testés.
- [Node.js](https://nodejs.org) (testé avec la version 22).

## Lancement

1. Double-cliquer sur **`lancer.bat`** : il démarre le serveur local et ouvre le navigateur sur `http://localhost:8080`.
2. Pour arrêter : fermer l'onglet, puis la fenêtre noire du serveur (ou `Ctrl+C`).

En ligne de commande (depuis un dossier Windows) :

```bash
npm start
```

Un serveur local est nécessaire parce que les navigateurs interdisent les Web Workers et les modules JavaScript pour une
page ouverte en `file://`. `tools/server.js` n'utilise que des modules intégrés à Node et ne demande pas Internet.

Utilisation détaillée : [docs/manuel-utilisateur.md](docs/manuel-utilisateur.md).

## Fonctionnement hors ligne

Chess.js, Stockfish (JavaScript + WebAssembly), la police et les pièces sont copiés dans `vendor/`, `fonts/` et `assets/`.
Le code n'utilise aucun CDN ni service distant, et il n'y a ni backend, ni base de données. Vérifié en phase 8 : toutes les
requêtes (celles du Web Worker comprises) visent le serveur local, et une partie complète contre Stockfish fonctionne dans
un navigateur privé d'accès Internet (`npm run test:offline`).

## Tests

| Commande | Contenu | Résultat (phase 8) |
| --- | --- | --- |
| `npm test` | Tests unitaires `node:test` (dont 9 avec le vrai Stockfish lancé dans Node) | 177/177 |
| `npm run test:browser` | Scénario de bout en bout dans Chrome headless : tous les écrans, vrai Stockfish | 191/191 |
| `npm run test:responsive` | Mise en page à 7 dimensions (1920 × 1080 à 390 × 844) | 86/86 |
| `npm run test:offline` | Origine des requêtes, puis partie contre Stockfish sans accès Internet | 14/14 |
| `npm run test:campaign` | 4 promotions, nulles jusqu'au résultat, légalité et temps des coups du robot aux 3 niveaux | 17/17 |

```bash
npm test
```
```bash
npm run test:browser
```

Les scénarios navigateur cherchent Chrome (ou Edge) aux emplacements Windows habituels ; sinon, définir `CHROME_PATH`.
Ajouter un dossier en argument pour enregistrer des captures (`npm run test:browser -- captures`).

Calibration des niveaux avec le vrai moteur (environ 15 minutes ; options partielles `--times` et `--game=…`) :

```bash
node tools/calibrate-levels.mjs docs/calibration-niveaux.md
```

> **Projet placé dans WSL (`\\wsl.localhost\…`)** : `cmd.exe` ne peut pas travailler dans un chemin réseau ; `npm`
> lancé depuis Windows y échoue (il cherche `package.json` dans `C:\Windows`). `lancer.bat` fonctionne grâce à `pushd`.
> Utiliser une copie du projet dans un dossier Windows (par ex. `C:\ChessBot`), ou lancer les scripts directement avec
> `node.exe` : `node.exe --test "tests/**/*.test.js"`, `node.exe tests/browser/navigation.mjs`, etc.

## Structure du projet

```
ChessBot/
├── index.html, lancer.bat, package.json
├── css/            tokens.css (couleurs Figma), main.css, game.css, board.css
├── js/
│   ├── main.js, config.js, state.js
│   ├── game/       logique sans DOM : game.js (ChessGame), selection, squares, position,
│   │               notation, history, material, status, result
│   ├── ai/         engine.js (client UCI du Worker), robot.js (tour du robot)
│   └── ui/         screens, views, board, boardController, panels, promotion
├── vendor/         chess.js/, stockfish/ (bibliothèques embarquées)
├── fonts/, assets/ police Inter, 12 pièces SVG + licences
├── tools/          server.js, stockfish-node.cjs, node-engine.js, calibrate-levels.mjs
├── tests/          *.test.js (unitaires), helpers/, browser/ (navigation, responsive, offline, campaign, harness)
└── docs/           documentation (ci-dessous), captures/, reference/ (cahier des charges, maquettes)
```

## Documentation

| Document | Contenu |
| --- | --- |
| [docs/manuel-utilisateur.md](docs/manuel-utilisateur.md) | Mode d'emploi pour le joueur |
| [docs/documentation-technique.md](docs/documentation-technique.md) | Fonctionnement interne : architecture, règles, IA, interface, tests, limites |
| [docs/architecture.md](docs/architecture.md) | Conception détaillée et décisions, phase par phase |
| [docs/calibration-niveaux.md](docs/calibration-niveaux.md) | Mesures des trois niveaux du robot |
| [docs/presentation-orale.md](docs/presentation-orale.md) | Préparation de la présentation (10–15 min) |
| [docs/questions-jury.md](docs/questions-jury.md) | Questions possibles du jury et réponses |
| `docs/rapport-phase-1.md` … `docs/rapport-phase-9.md` | Rapports de chaque phase |
| `docs/reference/` | Cahier des charges, réponses du mandant, journal de bord, maquettes (documents originaux) |

Dépôt GitHub : <https://github.com/ErdiIbrhm/ChessBot> — branche `main`.

## Licences

- Chess.js : BSD-2-Clause — `vendor/chess.js/LICENSE`
- Stockfish.js : GPL-3.0 — `vendor/stockfish/Copying.txt`
- Inter : SIL Open Font License 1.1 — `fonts/Inter-LICENSE.txt`
- Pièces cburnett : GPLv2 ou ultérieure — `assets/pieces/cburnett/LICENSE.md`
