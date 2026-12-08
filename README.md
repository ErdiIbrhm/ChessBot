# ChessBot

Application web de jeu d'échecs contre une intelligence artificielle, fonctionnant **entièrement hors ligne**.
Projet de formation — IDA P4B, 2026.

> **État actuel : phase 7 (pause et fins de partie).** On joue une partie complète contre le robot Stockfish
> (Web Worker, trois niveaux, moins de 5 s par coup), avec pause / reprise, abandon confirmé, et un écran de
> résultat pour chaque fin de partie (victoire, défaite, match nul, abandon) avec « Recommencer » et « Menu
> principal ». Tout fonctionne hors ligne.

## Technologies

| Élément | Choix | Rôle |
| --- | --- | --- |
| Structure / style / logique | HTML5, CSS3, JavaScript (modules ES) | Application à page unique, sans framework |
| Règles des échecs | [Chess.js](https://github.com/jhlywa/chess.js) 1.4.0 (BSD-2-Clause) | Coups légaux, règles spéciales, fins de partie |
| Intelligence artificielle | [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.1, variante *lite single-threaded* (GPL-3.0) | Choix des coups du robot, dans un Web Worker |
| Police | Inter (variable, sous-ensemble latin, OFL-1.1) | Typographie de la maquette |
| Pièces | Jeu SVG « cburnett » de Colin M.L. Burnett (GPLv2+) | Rendu identique quel que soit le système |

Toutes les ressources sont copiées dans `vendor/`, `fonts/` et `assets/` : **aucun CDN, aucune installation
npm n'est nécessaire** pour lancer l'application.

## Dépôt

GitHub : <https://github.com/ErdiIbrhm/ChessBot> — branche principale `main`.

## Lancement (Windows)

Prérequis : un navigateur moderne (Chrome, Edge, Firefox) et [Node.js](https://nodejs.org) (testé avec la v22).

1. Double-cliquer sur `lancer.bat`.
2. Le navigateur s'ouvre sur `http://localhost:8080`.
3. Fermer la fenêtre noire (ou `Ctrl+C`) pour arrêter.

Équivalent en ligne de commande :

```bash
npm start
```

> **Pourquoi pas un simple double-clic sur `index.html` ?** Les navigateurs interdisent les Web Workers
> et les modules JavaScript pour les pages ouvertes en `file://`. Un petit serveur local
> (`tools/server.js`, sans dépendance) est donc nécessaire. Il ne nécessite pas Internet.

## Tests

```bash
npm test
```

Tests unitaires avec le lanceur intégré à Node (`node:test`), sans dépendance. Certains tests utilisent le
vrai moteur Stockfish (lancé dans Node par `tools/stockfish-node.cjs`).

```bash
node tools/calibrate-levels.mjs docs/calibration-niveaux.md
```

Mesure les trois niveaux du robot avec le vrai moteur (environ 15 minutes).

```bash
npm run test:browser
```

Scénario de bout en bout dans Chrome (ou Edge) en mode headless : vrais clics et touches clavier sur
tous les écrans, contrôle des erreurs JavaScript et des requêtes réseau. Ajouter un dossier en argument
(`npm run test:browser -- captures`) pour enregistrer des captures d'écran. Si le navigateur n'est pas
trouvé, définir la variable d'environnement `CHROME_PATH`.

Campagne de tests de la phase 8 (mêmes principes, vrai Stockfish dans le navigateur) :

```bash
npm run test:responsive
```

Mise en page mesurée à 7 dimensions (1920 × 1080 à 390 × 844) : échiquier visible, lisibilité, débordements,
chevauchements.

```bash
npm run test:offline
```

Origine de toutes les requêtes, puis navigateur **sans accès Internet** (proxy inexistant et noms de domaine
introuvables hors `localhost`) : rechargement et partie contre Stockfish.

```bash
npm run test:campaign
```

Les 4 promotions, nulles jusqu'à l'écran de résultat, parties contre Stockfish aux 3 niveaux (légalité et temps de
chaque coup du robot).

> **Projet placé dans WSL (`\\wsl.localhost\…`)** : `cmd.exe` ne peut pas travailler dans un chemin réseau ; `npm`
> lancé depuis Windows y échoue (il cherche `package.json` dans `C:\Windows`). `lancer.bat` fonctionne grâce à `pushd`.
> Pour les commandes npm, utiliser une copie du projet dans un dossier Windows (par ex. `C:\ChessBot`), ou installer
> Node.js dans WSL. Les scripts de test peuvent aussi être lancés directement avec `node.exe` (sans npm).

## Structure du projet

```
ChessBot/
├── index.html            Page unique (écrans de l'application)
├── lancer.bat            Lancement Windows en un double-clic
├── package.json          Scripts npm (start, test, test:browser, test:responsive, test:offline, test:campaign) — aucune dépendance
├── css/
│   ├── tokens.css        Couleurs, rayons, police relevés dans la maquette Figma
│   ├── main.css          Styles communs, menu, configuration, fin, quitter, dialogue
│   ├── game.css          Écran de jeu (mise en page, panneaux)
│   └── board.css         Échiquier, coordonnées, pièces, états visuels
├── js/
│   ├── main.js           Point d'entrée : relie les boutons à la navigation et à l'état
│   ├── config.js         Constantes (version, moteur, temps max, couleurs, niveaux)
│   ├── state.js          Paramètres de la partie (couleur, difficulté), en mémoire
│   ├── ai/
│   │   ├── engine.js     Client UCI du Web Worker Stockfish (délais, réponses tardives)
│   │   └── robot.js      Tour du robot : recherche, vérification du coup, protections
│   ├── game/
│   │   ├── game.js       Partie en cours (Chess.js) : tour, coups légaux, coups, échec, fins de partie
│   │   ├── selection.js  Action à effectuer lors d'un clic sur une case
│   │   ├── notation.js   Notation française longue (Cg1-f3, O-O, e7-e8=D)
│   │   ├── history.js    Historique par tour (numéro, Blancs, Noirs)
│   │   ├── material.js   Pièces capturées et avantage matériel
│   │   ├── status.js     Texte et état de la barre de statut
│   │   ├── squares.js    Cases a1–h8, couleurs, ordre d'affichage selon l'orientation
│   │   ├── position.js   Liste des pièces d'une position (Chess.js)
│   │   └── result.js     Résultat affiché en fin de partie
│   └── ui/
│       ├── screens.js    Navigation entre les écrans
│       ├── views.js      Lecture / affichage du contenu des écrans
│       ├── board.js      Rendu de l'échiquier (cases, coordonnées, pièces SVG)
│       ├── boardController.js  Clics / clavier sur l'échiquier, coups, surbrillances
│       ├── panels.js     Historique, pièces capturées, avantage matériel, statut
│       └── promotion.js  Choix de la pièce de promotion
├── vendor/               Bibliothèques tierces embarquées (hors ligne)
│   ├── chess.js/
│   └── stockfish/
├── fonts/                Police Inter locale
├── assets/pieces/cburnett/  12 pièces SVG + licence
├── tools/
│   ├── server.js         Serveur HTTP statique local
│   ├── stockfish-node.cjs, node-engine.js  Le moteur dans Node (tests, calibration)
│   └── calibrate-levels.mjs  Mesure des trois niveaux (→ docs/calibration-niveaux.md)
├── tests/                Tests unitaires (node:test) et tests/browser/ (scénarios navigateur)
└── docs/
    ├── architecture.md   Architecture et choix techniques
    ├── rapport-phase-1.md … rapport-phase-8.md, calibration-niveaux.md
    ├── captures/         Captures d'écran des tests
    └── reference/        Cahier des charges, réponses du mandant, journal, maquettes (copies)
```

Voir [docs/architecture.md](docs/architecture.md) pour l'architecture détaillée.

## Licences

- Chess.js : BSD-2-Clause — `vendor/chess.js/LICENSE`
- Stockfish.js : GPL-3.0 — `vendor/stockfish/Copying.txt`
- Inter : SIL Open Font License 1.1 — `fonts/Inter-LICENSE.txt`
- Pièces cburnett : GPLv2 ou ultérieure — `assets/pieces/cburnett/LICENSE.md`
