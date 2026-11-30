# ChessBot

Application web de jeu d'échecs contre une intelligence artificielle, fonctionnant **entièrement hors ligne**.
Projet de formation — IDA P4B, 2026.

> **État actuel : phase 1 (initialisation).** Le menu principal s'affiche et les bibliothèques
> sont vérifiées au démarrage. Le jeu (échiquier, règles, IA) sera développé dans les phases suivantes.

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

Lance les tests avec le lanceur intégré à Node (`node:test`), sans dépendance.

## Structure du projet

```
ChessBot/
├── index.html            Page unique (écrans de l'application)
├── lancer.bat            Lancement Windows en un double-clic
├── package.json          Scripts npm (start, test) — aucune dépendance
├── css/
│   ├── tokens.css        Couleurs, rayons, police relevés dans la maquette Figma
│   └── main.css          Styles des composants et des écrans
├── js/
│   ├── main.js           Point d'entrée
│   ├── config.js         Constantes (version, chemin du moteur, temps max)
│   └── diagnostics.js    Vérifications de démarrage (temporaire, phase 1)
├── vendor/               Bibliothèques tierces embarquées (hors ligne)
│   ├── chess.js/
│   └── stockfish/
├── fonts/                Police Inter locale
├── assets/pieces/cburnett/  12 pièces SVG + licence
├── tools/server.js       Serveur HTTP statique local
├── tests/                Tests automatisés (node:test)
└── docs/
    ├── architecture.md   Architecture et choix techniques
    ├── rapport-phase-1.md
    └── reference/        Cahier des charges, réponses du mandant, journal, maquettes (copies)
```

Voir [docs/architecture.md](docs/architecture.md) pour l'architecture détaillée.

## Licences

- Chess.js : BSD-2-Clause — `vendor/chess.js/LICENSE`
- Stockfish.js : GPL-3.0 — `vendor/stockfish/Copying.txt`
- Inter : SIL Open Font License 1.1 — `fonts/Inter-LICENSE.txt`
- Pièces cburnett : GPLv2 ou ultérieure — `assets/pieces/cburnett/LICENSE.md`
