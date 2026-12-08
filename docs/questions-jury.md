# ChessBot — Préparation aux questions du jury

36 questions avec des réponses fondées sur le code et les documents du projet. Entre parenthèses : où vérifier ou
montrer la réponse. Les questions marquées ★ sont plus difficiles.

---

## A. Choix généraux

**1. Pourquoi avoir choisi JavaScript ?**
Le mandant laissait le choix (Q37, Q39). J'ai comparé JavaScript dans le navigateur et Python + Flask (CDC §5). JavaScript
fonctionne directement dans le navigateur, sans serveur applicatif, sous Windows, et hors ligne si les fichiers sont
locaux. Les bibliothèques dont j'avais besoin existent (Chess.js, Stockfish.js), et c'était réaliste en 9 jours.

**2. Pourquoi une application web plutôt qu'une application de bureau ?**
Rien à compiler ni à installer à part Node.js, une interface en HTML/CSS fidèle à la maquette Figma, et Stockfish existe
déjà en version navigateur. Le lancement se fait en un double-clic sur `lancer.bat`.

**3. Pourquoi ne pas avoir utilisé de base de données ?**
Le mandant ne demande ni comptes, ni sauvegarde, ni statistiques (Q33–Q36, CDC §7). L'état de la partie vit en mémoire,
dans un objet `ChessGame`, et disparaît quand on ferme la page. Une base de données n'aurait rien apporté.

**4. Pourquoi une application sans backend ?**
Il n'y a rien à calculer côté serveur : les règles (Chess.js) et l'IA (Stockfish en WebAssembly) tournent dans le
navigateur. Le seul programme côté « serveur » est `tools/server.js`, qui sert les fichiers. Il est nécessaire parce que les
navigateurs bloquent les Web Workers et les modules JavaScript en `file://`.

**5. Pourquoi n'avoir utilisé aucun framework (React, Vue…) ?**
L'application a 5 écrans et une logique claire. Les modules ES natifs suffisent, sans étape de compilation, et je peux
expliquer chaque ligne. Un framework aurait ajouté des dépendances à embarquer pour le hors ligne.

## B. Chess.js et les règles

**6. Pourquoi utiliser Chess.js ?**
Réécrire toutes les règles (roque, prise en passant, promotion, échec, pat, nulles) aurait été long et source de bugs.
Chess.js est une bibliothèque reconnue, sous licence BSD, qui génère les coups légaux et détecte toutes les fins de partie.
Je l'utilise en version 1.4.0, copiée dans `vendor/chess.js/`.

**7. Quelle est la différence entre Chess.js et Stockfish ?**
Chess.js connaît les **règles** : il dit quels coups sont permis et si la partie est finie, mais il ne sait pas lequel est
bon. Stockfish est un **moteur** qui cherche le meilleur coup. Dans ChessBot, Stockfish propose un coup et Chess.js
vérifie qu'il est légal avant qu'il soit joué.

**8. Comment les coups légaux sont-ils vérifiés ?**
`ChessGame.getTargets(case)` appelle `chess.moves({ square, verbose: true })`, qui ne renvoie que des coups légaux ;
ils s'affichent en points verts et en anneaux rouges. Quand on clique, `ChessGame.play()` appelle `chess.move()`, qui
lève une exception si le coup est illégal. Je l'intercepte et le coup est refusé (`js/game/game.js`).

**9. Comment empêchez-vous le joueur de jouer une pièce adverse ou hors de son tour ?**
`ChessGame.canSelect(case)` vérifie trois choses : c'est le tour du joueur (`isPlayerTurn()`, faux aussi en pause ou
partie finie), la case contient une pièce, et cette pièce est de sa couleur. `playPlayerMove()` fait la même vérification
avant de jouer.

**10. Comment fonctionne la promotion ?**
Chess.js génère 4 coups (dame, tour, fou, cavalier) vers la même case ; je les regroupe en une seule destination
(`isPromotion`). Au clic, `resolveClick()` renvoie `promote` et `askPromotion()` ouvre une boîte de dialogue. Le coup est
joué avec la pièce choisie. Sans choix, Chess.js refuse le coup : la dame n'est jamais imposée. « Annuler le coup » ne joue
rien.

**11. Comment fonctionne le roque ?**
C'est Chess.js qui l'autorise ou non : roi et tour jamais déplacés, cases entre eux libres, cases traversées non
attaquées, roi non en échec. S'il est permis, la case g1 ou c1 (g8 ou c8) apparaît parmi les destinations du roi. En
jouant le roi, Chess.js déplace aussi la tour. Je l'ai testé, y compris les cas où il est interdit (`tests/game.test.js`).

**12. Comment fonctionne la prise en passant ?**
Chess.js retient la case de prise en passant juste après l'avance de deux cases d'un pion. La prise n'est proposée qu'au
coup suivant. Le pion pris est retiré par Chess.js. Je la reconnais comme une capture grâce au champ `move.captured`,
car son drapeau est `e` et non `c`.

**13. Comment le programme détecte-t-il un échec et mat ?**
`ChessGame.getStatus()` appelle `chess.isCheckmate()` : le roi au trait est en échec et aucun coup légal ne le sauve. Le
vainqueur est l'autre camp. Le statut affiche « Échec et mat — les Blancs gagnent », puis l'écran de résultat apparaît
après 1,5 s (`END_SCREEN_DELAY_MS`).

**14. Et les matchs nuls ?**
Toujours dans `getStatus()` : `isStalemate()` (pat), `isInsufficientMaterial()`, `isThreefoldRepetition()`,
`isDrawByFiftyMoves()` (100 demi-coups sans prise ni coup de pion). `createResult()` affiche MATCH NUL avec la raison et
½ – ½.

**15. Comment la notation de l'historique est-elle produite ?**
`formatMove()` (`js/game/notation.js`) construit la notation française longue à partir de l'objet coup de Chess.js :
lettre de la pièce (R, D, T, F, C), case de départ, `-` ou `x`, case d'arrivée, `=D` pour une promotion, `+` / `#` repris
de la notation SAN de Chess.js, `O-O` pour le roque, `e.p.` pour la prise en passant. C'est une décision de la phase 1,
pour respecter Q5 (pièce, case de départ et d'arrivée).

## C. Stockfish et l'IA

**16. Pourquoi utiliser Stockfish ?**
Le mandant voulait un robot stratégique, pas un robot qui joue au hasard (Q9). Stockfish est un des moteurs les plus
forts au monde, open source, et il existe en WebAssembly pour le navigateur. Il propose aussi un réglage de force
officiel. J'ai pris la variante *lite single-threaded* : 1,9 Mo au lieu de 94, et elle ne demande aucun en-tête serveur
particulier.

**17. Qu'est-ce qu'un Web Worker ?**
Un script JavaScript qui tourne dans un fil d'exécution séparé de la page. Stockfish calcule dedans pendant plusieurs
secondes sans bloquer l'interface. On communique avec le Worker par messages (`postMessage` / `onmessage`). Mesuré : pendant
la réflexion, un `setTimeout(0)` de la page est servi en 0 ms.

**18. Qu'est-ce que le protocole UCI ?**
*Universal Chess Interface* : un protocole texte standard entre une interface et un moteur d'échecs. J'envoie `uci`,
`isready`, `ucinewgame`, `setoption name Skill Level value N`, `position fen …`, `go movetime …`. Le moteur répond
`uciok`, `readyok`, des lignes `info … pv …` (sa réflexion) et `bestmove e7e5`. `stop` lui demande de répondre tout de
suite (`js/ai/engine.js`).

**19. Comment les trois niveaux sont-ils configurés ?**
Dans `js/config.js` (`DIFFICULTIES`) :
- Facile : Skill Level 0, 300 ms ;
- Moyen : Skill Level 6, 1000 ms ;
- Difficile : Skill Level 20, 3000 ms.

Sous 20, Stockfish choisit volontairement, avec une part de hasard, un coup moins bon. J'ai vérifié que l'option existe
dans le moteur embarqué (il annonce `Skill Level` de 0 à 20), puis j'ai mesuré : positions tactiques 34/37/40 sur 40,
Moyen bat Facile 2–0, Difficile bat Moyen 2–0 (`docs/calibration-niveaux.md`).

**20. Comment la limite de cinq secondes est-elle garantie ?**
Par plusieurs protections :
1. le temps demandé est au plus 3 s ;
2. à 4,3 s, `stop` est envoyé (`ENGINE_STOP_AFTER_MS`) et Stockfish rend aussitôt son meilleur coup ;
3. à 4,8 s (`ENGINE_GIVE_UP_AFTER_MS`), si rien n'est revenu, je prends le dernier coup annoncé dans les lignes `pv` ;
4. un délai global de 4,95 s dans le robot couvre aussi l'attente du chargement du moteur ; au-delà, un coup de secours
   est joué.

Le temps maximum mesuré dans le navigateur est de 3014 ms.

**21. Comment le robot sait-il que c'est à lui de jouer ?**
Après chaque coup, `onUpdate` appelle `robot.update()`. Son test `shouldPlay()` vérifie : robot activé, pas déjà en
réflexion, partie pas en pause, c'est la couleur du robot qui a le trait, partie non terminée. Si le joueur a les Noirs, ce
test est vrai dès le début : le robot joue le premier coup.

**22. Le robot peut-il jouer un coup illégal ?**
Non. Le coup UCI de Stockfish (ex. `e7e8q`) n'est accepté que s'il figure dans `chess.moves()`, et `ChessGame.play()` le
fait encore valider par Chess.js. Sinon, le robot joue un coup légal de secours. Vérifié en phase 8 sur 25 coups du robot
dans le navigateur.

## D. Gestion de partie

**23. Comment fonctionne la pause pendant que le robot réfléchit ?**
`togglePause()` (`js/main.js`) met la partie en pause (`ChessGame.pause()`) puis appelle `robot.cancel()`. Cette fonction
incrémente une « génération » et envoie `stop` au moteur. Quand le `bestmove` arrive, la génération ne correspond plus et
le coup est ignoré. Pendant la pause, `play()` refuse tout coup et `shouldPlay()` est faux. À la reprise, `robot.update()`
relance une nouvelle recherche si c'est toujours au robot. Testé avec le vrai Stockfish : 4 s de pause sans coup, puis un
seul coup.

**24. ★ Comment évitez-vous qu'un vieux résultat de Stockfish soit appliqué à une nouvelle partie ?**
Il y a trois barrières :
1. la **génération** du robot, incrémentée à chaque pause, abandon ou nouvelle partie ;
2. la **FEN** mémorisée avant la recherche et comparée après ;
3. côté moteur, une **file de recherches** : chaque `go` reçoit exactement un `bestmove`, attribué à la recherche la plus
   ancienne, donc une réponse tardive ne peut pas être prise pour celle de la recherche suivante.

**25. Comment fonctionne l'abandon ?**
Le bouton ouvre une confirmation (`<dialog>` natif, Annuler ou Échap pour revenir). En confirmant : `game.resign()` (refusé
si la partie est déjà finie), `robot.stop()`, puis écran de résultat immédiat (DÉFAITE · Abandon du joueur).

**26. Que se passe-t-il quand on clique sur « Recommencer » ?**
`startGame()` crée un nouvel objet `ChessGame` (position initiale, pas de pause, pas d'abandon). Il annule l'écran de
résultat éventuellement programmé et la recherche du robot, puis reconstruit l'échiquier et les panneaux. Les paramètres
(couleur, niveau) sont conservés.

## E. Hors ligne et tests

**27. Comment le fonctionnement hors ligne est-il garanti ?**
Toutes les ressources sont dans le projet (Chess.js, Stockfish JS et WASM, police, pièces) et aucune URL externe n'est
dans le code. En phase 8, le test hors ligne a vérifié que toutes les requêtes, celles du Worker comprises, visent le
serveur local. Ensuite, avec un navigateur privé d'Internet (proxy inexistant et DNS bloqué), j'ai prouvé que les sites
externes ne répondaient plus, rechargé l'application et joué 6 coups contre Stockfish.

**28. Comment les tests ont-ils été effectués ?**
Cinq suites, sans aucune dépendance :
- `npm test` : 177 tests unitaires avec `node:test`, dont 9 avec le vrai Stockfish dans Node ;
- `npm run test:browser` (191), `test:responsive` (86), `test:offline` (14), `test:campaign` (17) : Chrome piloté par le
  protocole DevTools, avec de vrais clics.

Toutes les positions testées sont de vraies positions d'échecs.

**29. Comment testez-vous les règles particulières dans le navigateur, alors qu'il faudrait de longues parties pour y arriver ?**
Avec un accès de test activé seulement par `?test` dans l'adresse : `window.chessbotTest` permet de partir d'une position
FEN, de jouer l'adversaire à la main ou de provoquer une panne. Sans `?test`, il n'existe pas (vérifié : `undefined` en
mode normal).

**30. Pourquoi certains tests utilisent un moteur simulé ? N'est-ce pas tricher ?**
Certains cas sont impossibles à provoquer avec le vrai moteur : un moteur muet, une réponse qui arrive après le délai, un
plantage pendant la recherche. Le faux Worker (`tests/helpers/workers.js`) sert uniquement à ces cas. Les tests de
fonctionnement réel (coup légal, mat trouvé, temps, hors ligne) utilisent le vrai Stockfish, et les rapports distinguent
toujours les deux.

## F. Difficultés, limites, compréhension

**31. Quelles difficultés avez-vous rencontrées ?**
- Garantir les 5 s même pendant le chargement du moteur (délai global ajouté).
- Un plantage du moteur pendant sa réflexion pouvait bloquer la partie (coup de secours ajouté, avec un test).
- `lancer.bat` ne marchait pas depuis un chemin réseau WSL (`pushd` au lieu de `cd /d`).
- Lancer le moteur dans Node pour les tests, alors que le projet est en modules ES (`tools/stockfish-node.cjs`).
- Une coupure de courant pendant la calibration (résultats récupérés, seule la partie manquante relancée).

**32. Quelles améliorations pourraient être réalisées ?**
- Un niveau plus faible que Facile (erreurs volontaires en plus de Skill Level 0).
- Des tests sur Firefox, Edge et de vrais mobiles.
- Un lanceur sans Node.js.
- Garder la réflexion déjà faite après une pause.
- Mettre la partie en pause pendant la confirmation d'abandon.
- Plus de parties de calibration pour chiffrer l'écart entre les niveaux.

**33. ★ Pourquoi ne pas retourner l'échiquier avec une rotation CSS de 180° pour le joueur Noirs ?**
La rotation retournerait aussi les pièces et les coordonnées, et compliquerait les clics. Je calcule plutôt l'ordre
d'affichage des cases (`getDisplayRows('b')` : h1 en haut à gauche). Chaque case garde son vrai nom Chess.js
(`data-square="e4"`), donc un clic désigne toujours la bonne case.

**34. ★ Pourquoi `UCI_Elo` n'a-t-il pas été utilisé pour les niveaux ?**
Stockfish convertit de toute façon l'Elo demandé en `Skill Level`, et son minimum (1320 Elo) correspond au niveau 0.
Régler directement `Skill Level` donne la même plage avec une échelle simple de 0 à 20.

**35. ★ Que se passe-t-il si le fichier du moteur est absent ou si le Worker plante ?**
`EngineClient` marque le moteur en panne (erreur du Worker, ou pas de réponse en 15 s à l'initialisation). Le robot joue
alors un coup légal tiré au hasard, le statut affiche « moteur indisponible, coup de secours joué » et la partie continue.
À la partie suivante, `ensureEngine()` recrée un Worker. Le plantage réel du Worker a été testé dans le navigateur ;
l'absence du fichier (erreur 404) seulement avec un Worker simulé.

**36. ★ Votre niveau Facile est-il vraiment adapté à un débutant ?**
Pas entièrement : c'est une limite connue. `Skill Level 0` est le minimum de Stockfish, et en Facile le robot trouve
encore 34 positions tactiques simples sur 40. Il fait des erreurs, mais saisit souvent les pièces laissées en prise. Pour
aller plus bas, il faudrait ajouter des coups volontairement mauvais hors de Stockfish ; je ne l'ai pas fait, pour rester
dans ce qui était documenté et mesurable.
