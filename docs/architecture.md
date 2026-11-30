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

### Existant (phase 1)

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page unique ; chaque écran est une `<section class="screen">` |
| `css/tokens.css` | Jetons de design issus de Figma (couleurs, rayons, police) |
| `css/main.css` | Styles de base, boutons, écrans |
| `js/main.js` | Point d'entrée |
| `js/config.js` | Constantes partagées |
| `js/diagnostics.js` | Vérifications de démarrage — **temporaire**, supprimé quand le jeu sera en place |
| `tools/server.js` | Serveur statique local (nécessaire aux Workers et modules ES) |
| `assets/pieces/cburnett/` | 12 pièces SVG et leur licence (voir §7.3) |

### Prévu (phases suivantes) — à confirmer au fil du développement

| Fichier | Responsabilité | Phase |
| --- | --- | --- |
| `js/ui/screens.js` | Navigation entre écrans (menu, configuration, partie, fin) et dialogue d'abandon | 2 |
| `js/ui/board.js` | Rendu de l'échiquier (pièces SVG de `assets/pieces/`), sélection, coups possibles, captures possibles, dernier coup, choix de promotion | 3–4 |
| `js/ui/panels.js` | Historique des coups (notation française longue, §7.1), pièces capturées, avantage matériel, barre de statut | 5 |
| `js/game/gameController.js` | État de la partie et enchaînement des tours ; utilise Chess.js ; pause, abandon, redémarrage, résultat | 4–7 |
| `js/ai/engine.js` | Client du Worker Stockfish : protocole UCI, niveaux, limite de 5 s, arrêt | 6 |
| `css/game.css` | Styles de l'écran de jeu (si `main.css` devient trop long) | 3 |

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

**Limite de 5 secondes (F13)** : chaque niveau utilise un `movetime` inférieur à 5 s. En plus, un
minuteur de sécurité envoie `stop` à 5 s ; Stockfish répond alors immédiatement avec le meilleur coup
trouvé jusque-là — exactement le comportement demandé.

**Niveaux (F12, réponse Q8)** — proposition initiale, à calibrer par des tests en phase 6 :

| Niveau | Réglage envisagé | Comportement attendu |
| --- | --- | --- |
| Facile | `Skill Level` très bas, recherche très courte | Coups légaux peu analysés, erreurs fréquentes |
| Moyen | `Skill Level` intermédiaire, recherche moyenne | Protège ses pièces, saisit les captures |
| Difficile | `Skill Level` 20, recherche jusqu'à ≈ 4 s | Anticipe les réponses adverses |

**Pause (F23)** : si le robot réfléchit, on envoie `stop` et on ignore le coup renvoyé ; à la reprise,
la recherche est relancée sur la même position.

## 5. Gestion de l'état (prévue)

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
