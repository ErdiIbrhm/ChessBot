# ChessBot — Préparation de la présentation orale

Durée visée : **13 minutes** (cadre demandé par le mandant : 10 à 15 minutes, puis questions et démonstrations).
Ce document est une **préparation** : la présentation n'a pas encore eu lieu.

Pour chaque partie : le titre de la diapositive, ce qu'on y affiche, ce qu'on dit (texte indicatif à reformuler avec
ses propres mots) et la durée.

| # | Partie | Durée | Cumul |
| --- | --- | --- | --- |
| 1 | Introduction | 0:45 | 0:45 |
| 2 | Problématique et objectifs | 0:45 | 1:30 |
| 3 | Cahier des charges et fonctionnalités | 1:00 | 2:30 |
| 4 | Choix des technologies | 1:15 | 3:45 |
| 5 | Architecture | 1:30 | 5:15 |
| 6 | Chess.js | 0:45 | 6:00 |
| 7 | Stockfish et Web Worker | 1:30 | 7:30 |
| 8 | Démonstration | 3:00 | 10:30 |
| 9 | Tests et résultats | 1:00 | 11:30 |
| 10 | Difficultés et solutions | 0:45 | 12:15 |
| 11 | Limites et améliorations | 0:30 | 12:45 |
| 12 | Conclusion | 0:15 | 13:00 |

---

## 1. Introduction — 0:45

**À afficher** : titre « ChessBot — jouer aux échecs contre une IA, hors ligne », votre nom, formation, capture du
menu (`docs/captures/phase-2-1-menu.png`).

**À dire** :
« Bonjour, je vais vous présenter ChessBot, une application web qui permet de jouer aux échecs contre un robot.
Je l'ai développée en 9 jours, à partir d'un mandat d'un camarade. Je vais d'abord vous expliquer le besoin et mes choix
techniques, puis vous montrer l'application, et enfin comment je l'ai testée. »

## 2. Problématique et objectifs — 0:45

**À afficher** : 4 objectifs : jouer contre une IA · règles officielles complètes · 3 niveaux · fonctionner sans Internet.

**À dire** :
« Le mandant voulait un jeu pour une seule personne contre l'ordinateur. Il y avait trois exigences fortes : respecter
toutes les règles officielles, proposer trois niveaux vraiment différents, et pouvoir jouer sans connexion Internet.
Il fallait aussi que le robot réponde en moins de 5 secondes et que l'interface reste utilisable pendant qu'il réfléchit. »

## 3. Cahier des charges et fonctionnalités — 1:00

**À afficher** : les blocs du CDC avec leurs identifiants : menu et configuration (F01–F03), échiquier et coups
(F04–F08), historique (F09–F10), IA (F11–F14), règles (F15–F22), gestion de partie (F23–F27).
Hors périmètre : multijoueur, comptes, sauvegarde.

**À dire** :
« J'ai découpé le besoin en 27 fonctionnalités. On a par exemple l'affichage des coups possibles, l'historique, la
promotion avec choix de la pièce, la pause, l'abandon avec confirmation et l'écran de résultat. Ce qui n'était pas
demandé, je ne l'ai pas fait : pas de multijoueur, pas de comptes, pas de sauvegarde. C'est pour ça qu'il n'y a ni base
de données ni serveur applicatif. »

## 4. Choix des technologies — 1:15

**À afficher** : tableau HTML/CSS/JavaScript · Chess.js (règles) · Stockfish.js (IA) · Web Worker · aucune dépendance
npm, tout dans `vendor/`. En petit : la solution B (Python + Flask) écartée.

**À dire** :
« J'avais comparé deux solutions : JavaScript dans le navigateur, ou Python avec Flask. J'ai choisi JavaScript parce que
tout tourne dans le navigateur, sans serveur applicatif, et que ça fonctionne hors ligne si les fichiers sont en local.
Pour les règles, j'utilise Chess.js : réécrire toutes les règles des échecs aurait été long et risqué. Pour l'IA,
Stockfish, un des moteurs les plus forts au monde, compilé en WebAssembly pour le navigateur. J'ai pris sa version
« lite » mono-thread : 1,9 Mo au lieu de 94, et elle ne demande aucune configuration spéciale du serveur.
Toutes les bibliothèques sont copiées dans le projet : aucun CDN, rien à installer avec npm. »

## 5. Architecture — 1:30

**À afficher** : le schéma de la boucle de jeu (documentation technique, §B) et les trois dossiers `js/game/` (logique,
sans DOM), `js/ai/` (moteur et robot), `js/ui/` (affichage).

**À dire** :
« J'ai séparé la logique de l'affichage. Les modules de `js/game/` et `js/ai/` ne touchent jamais à la page : je peux
donc les tester avec Node. La classe centrale est `ChessGame` : elle contient la partie Chess.js, plus les états pause et
abandon. C'est la seule source de vérité.
À chaque coup, du joueur ou du robot, on passe par la même fonction `refreshAll()`. Elle réaffiche les pièces à partir
de Chess.js, puis appelle `onUpdate`, qui met à jour les panneaux et demande au robot s'il doit jouer. Comme tout est
recalculé depuis Chess.js, l'affichage ne peut pas être différent de l'état réel de la partie. »

## 6. Fonctionnement de Chess.js — 0:45

**À afficher** : `chess.moves({ square, verbose: true })` → points verts et anneaux rouges ; `chess.move()` → refuse un
coup illégal ; `isCheckmate()`, `isStalemate()`, etc.

**À dire** :
« Chess.js me donne la liste des coups légaux d'une pièce : je l'affiche avec des points pour les déplacements et des
anneaux pour les captures. Quand le joueur clique sur une case, je joue le coup avec Chess.js ; s'il est illégal,
Chess.js le refuse. Le roque, la prise en passant et la promotion sont gérés par Chess.js. Pour la promotion, je
demande simplement au joueur quelle pièce il veut, et sans choix, Chess.js refuse le coup : on n'impose jamais la dame. »

## 7. Fonctionnement de Stockfish et du Web Worker — 1:30

**À afficher** : échange UCI (`position fen …`, `go movetime 1000`, `bestmove e7e5`) ; tableau des 3 niveaux
(Skill Level 0 / 6 / 20 ; 300 / 1000 / 3000 ms) ; les protections du délai : 4,3 s `stop`, 4,8 s, 4,95 s.

**À dire** :
« Stockfish tourne dans un Web Worker, c'est-à-dire dans un fil d'exécution séparé. Pendant qu'il calcule, la page reste
fluide. On communique avec lui en texte, avec le protocole UCI : je lui envoie la position et le temps de réflexion, il
me répond le meilleur coup. Je vérifie toujours ce coup avec Chess.js avant de le jouer.
Les trois niveaux utilisent l'option `Skill Level` de Stockfish, combinée à un temps de réflexion. J'ai vérifié que cette
option existe vraiment dans le moteur avant de l'utiliser, puis j'ai mesuré les niveaux : en matchs, Moyen bat Facile 2
à 0 et Difficile bat Moyen 2 à 0.
Pour les 5 secondes, il y a plusieurs sécurités : à 4,3 secondes j'envoie `stop` au moteur, à 4,8 je prends le dernier
coup qu'il a annoncé, et un délai global de 4,95 secondes couvre même le chargement du moteur. Si le moteur tombe en
panne, le robot joue un coup légal de secours pour que la partie ne reste jamais bloquée. »

## 8. Démonstration — 3:00

**À afficher** : l'application, lancée avant la présentation avec `lancer.bat` (fenêtre noire ouverte, navigateur sur
`http://localhost:8080`).

**Scénario** (à répéter avant le jour J ; le robot réagit différemment à chaque partie) :

| Temps | Action | Ce qu'on montre / dit |
| --- | --- | --- |
| 0:00 | Menu → **Nouvelle partie** | Configuration : couleur, niveau |
| 0:15 | **Blancs**, **Moyen**, **Commencer** | Échiquier aux couleurs de la maquette |
| 0:30 | Cliquer sur le pion e2 | Points verts : coups légaux |
| 0:40 | Jouer e2-e4 | « Le robot réfléchit… », puis sa réponse ; dernier coup surligné, historique `1. e2-e4 …` |
| 1:10 | Jouer 2–3 coups ; si possible une capture | Anneau rouge, pièce capturée dans le panneau, avantage matériel |
| 1:40 | Après un coup, cliquer **Pause** pendant que le robot réfléchit | Voile « Partie en pause », le robot ne joue pas ; **Reprendre** : il répond |
| 2:10 | **Abandonner** → **Annuler**, puis **Abandonner** → **Abandonner** | Confirmation, puis écran DÉFAITE · Abandon du joueur |
| 2:30 | **Recommencer** | Nouvelle partie, mêmes paramètres, tout est remis à zéro |
| 2:45 | (si le temps le permet) **Menu principal** → **Noirs** | Le robot joue automatiquement le premier coup, échiquier retourné |

**Plan B** si le jury demande un mat ou une règle précise : montrer les captures `docs/captures/phase-6-4-mat-par-le-robot.png`
(mat), `phase-4-4-promotion.png` (promotion), `phase-7-5-match-nul.png` (pat), ou lancer `npm run test:browser`, qui
rejoue ces situations automatiquement (environ 5 minutes).

**À dire pendant la démo** : décrire ce qu'on fait, sans lire l'écran mot à mot. Exemple : « Je sélectionne un pion :
les points verts sont les cases autorisées par Chess.js. Je joue, et le robot réfléchit dans son Worker… voilà sa réponse,
surlignée sur l'échiquier et ajoutée à l'historique. »

## 9. Tests et résultats — 1:00

**À afficher** : tableau des 5 suites : 177/177 · 191/191 · 86/86 · 14/14 · 17/17 ; une capture responsive
(`phase-8-7-partie-390x844.png`) et la capture hors ligne (`phase-8-12-hors-ligne-partie.png`).

**À dire** :
« J'ai écrit 177 tests unitaires, sur de vraies positions d'échecs : chaque pièce, chaque règle spéciale, chaque fin de
partie. Certains utilisent le vrai Stockfish lancé dans Node.
J'ai aussi automatisé des tests dans un vrai navigateur, Chrome, avec de vrais clics : tout le parcours de l'application,
7 tailles d'écran, et un test hors ligne. Pour celui-là, j'ai bloqué l'accès à Internet du navigateur, vérifié qu'un site
externe ne répondait plus, rechargé l'application et joué une partie contre Stockfish : tout fonctionne.
Au total, 485 vérifications passent. Je distingue toujours les tests avec le vrai moteur de ceux avec un moteur simulé. »

## 10. Difficultés rencontrées et solutions — 0:45

**À afficher** : 3 exemples, problème → solution.

**À dire** (choisir 2 ou 3 exemples) :
- « La limite des 5 secondes : au début, je ne comptais que la réflexion, pas le chargement du moteur. J'ai ajouté un
  délai global qui couvre tout. »
- « Un plantage du moteur pendant sa réflexion pouvait bloquer la partie : le robot ignorait le résultat. Maintenant, il
  joue un coup de secours. Je l'ai trouvé en relisant mon code, et je l'ai couvert par un test. »
- « `lancer.bat` ne fonctionnait pas quand le projet était dans WSL, parce que l'invite de commandes Windows ne gère pas
  les chemins réseau. J'ai remplacé `cd` par `pushd`. »
- « Une coupure de courant pendant la calibration des niveaux : j'ai récupéré les résultats déjà affichés et je n'ai
  relancé que la partie manquante. »

## 11. Limites et améliorations possibles — 0:30

**À afficher** : limites · améliorations.

**À dire** :
« Le niveau Facile reste assez fort : c'est le minimum que propose Stockfish. Pour aller plus bas, il faudrait ajouter
volontairement des erreurs. Je n'ai testé que Chrome, et le lancement demande Node.js sur le PC. Comme améliorations, on
pourrait ajouter un niveau débutant, tester d'autres navigateurs, ou fournir un lanceur sans Node.js. »

## 12. Conclusion — 0:15

**À dire** :
« ChessBot répond aux critères du cahier des charges : règles respectées, robot qui ne joue que des coups légaux en moins
de 5 secondes, trois niveaux différents, et fonctionnement sans Internet. Merci, je suis prêt pour vos questions. »

---

## Check-list avant la présentation (à faire à la main)

- [ ] Préparer les diapositives à partir de ce document (aucun support de diapositives n'a été produit).
- [ ] Copier le projet dans un dossier Windows (ex. `C:\ChessBot`) sur le PC de démonstration et vérifier que Node.js est installé.
- [ ] **Double-cliquer sur `lancer.bat`** et vérifier que le navigateur s'ouvre sur ChessBot (jamais fait de manière automatisée).
- [ ] **Couper réellement le Wi-Fi** (ou le câble), recharger la page et jouer quelques coups (test fait seulement en bloquant Internet dans le navigateur).
- [ ] Répéter le scénario de démonstration 2 ou 3 fois, en chronométrant.
- [ ] Garder ouverts, en secours, `docs/captures/` et un terminal prêt pour `npm run test:browser`.
- [ ] Relire `docs/questions-jury.md`.
