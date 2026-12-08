# Rapport — Phase 6 : intégration de Stockfish et niveaux de difficulté

Dates : 30.11.2026 (développement, calibration), interruption par une coupure de courant, reprise le 08.12.2026
(fin de la calibration, correctifs, tests navigateur, documentation).
Planning du CDC : jour 6 (« Intégration de Stockfish.js et développement des trois difficultés »).

## 1. Changements réalisés

- Client UCI du moteur Stockfish dans un Web Worker, avec lecture des options réellement annoncées, file des
  recherches, délais de sécurité et gestion des réponses tardives (`js/ai/engine.js`).
- Robot : tour automatique, vérification du coup par Chess.js, protections contre les coups périmés, coup de secours
  en cas de panne, délai global de réflexion inférieur à 5 s (`js/ai/robot.js`).
- Trois niveaux réellement différents (`Skill Level` 0 / 6 / 20, 300 / 1000 / 3000 ms), mesurés avec le vrai moteur.
- Premier coup automatique du robot quand le joueur a les Noirs ; réponse automatique après chaque coup du joueur.
- Statut « Le robot réfléchit… » (voyant or qui pulse), interactions bloquées pendant la réflexion.
- Abandon et nouvelle partie annulent toute réflexion en cours (aucun coup tardif).
- Suppression du module temporaire `js/diagnostics.js` (prévu dès la phase 1) : la vérification du moteur est
  désormais son initialisation réelle.
- Moteur lancé dans Node pour les tests d'intégration et un script de calibration reproductible.

État Git au début de la phase : `main` = `origin/main` = `ae269fc`, working tree propre.

## 2. Fichiers créés

| Fichier | Rôle |
| --- | --- |
| `js/ai/engine.js` | `EngineClient` : Worker, UCI, options, `search()`, `cancelSearch()`, délais, panne |
| `js/ai/robot.js` | `createRobot()` : `start`, `update`, `cancel`, `stop`, `setEnabled`, `getInfo` |
| `tools/stockfish-node.cjs` | Lance le moteur embarqué dans Node (ligne de commande UCI) |
| `tools/node-engine.js` | Le moteur Node présenté comme un Web Worker (tests, calibration) |
| `tools/calibrate-levels.mjs` | Calibration des niveaux (complète, ou partielle : `--times`, `--game=…`) |
| `tests/engine.test.js` | 18 tests du client UCI (9 avec le vrai moteur, 9 avec un faux Worker) |
| `tests/robot.test.js` | 17 tests du robot (faux Worker scriptable) |
| `tests/helpers/workers.js` | Faux Worker scriptable + accès au vrai moteur |
| `docs/calibration-niveaux.md` | Résultats mesurés de la calibration |
| `docs/rapport-phase-6.md` | Ce rapport |
| `docs/captures/phase-6-*.png` | 5 captures |

## 3. Fichiers modifiés

| Fichier | Modification |
| --- | --- |
| `js/config.js` | Réglages moteur des niveaux (`skillLevel`, `movetime`), délais `ENGINE_STOP_AFTER_MS` (4300) et `ENGINE_GIVE_UP_AFTER_MS` (4800) |
| `js/main.js` | Création du moteur (un seul Worker), du robot, boucle `onUpdate → panneaux → robot.update()`, abandon → `robot.stop()`, accès de test étendu |
| `js/game/status.js` | « Le robot réfléchit… », « Échec ! Le robot réfléchit… », précisions « mode test » et « coup de secours » |
| `js/ui/panels.js` | Reçoit l'état du robot ; attribut `data-thinking` sur la barre de statut |
| `css/game.css` | Voyant qui pulse pendant la réflexion (désactivé si animations réduites) ; texte du statut sur une ligne |
| `tests/panels.test.js` | Tests de statut adaptés au robot réel (+2 tests) |
| `tests/browser/navigation.mjs` | Robot désactivé pour les scénarios des phases 2–5 ; section « Robot Stockfish » (30 vérifications) ; navigateur sans résolution DNS externe |
| `README.md`, `docs/architecture.md` | État du projet, structure, §2.5 (robot), §4 (contraintes du moteur, 5 s, niveaux) |
| `js/diagnostics.js` | **Supprimé** (module temporaire de la phase 1) |

## 4. Fonctionnement de l'intégration Stockfish

Moteur : `vendor/stockfish/stockfish-19-lite-single.js` + `.wasm` (Stockfish 19 Lite, mono-thread, 1,9 Mo).
Contraintes vérifiées : le `.js` charge le `.wasm` de même nom placé à côté (servi en `application/wasm` par
`tools/server.js`) ; aucune requête externe ; pas d'en-têtes COOP/COEP nécessaires ; `Threads` bloqué à 1.

Options **réellement annoncées** par le moteur (lues dans sa réponse à `uci`, dans Node et dans le navigateur) :
`Skill Level` 0–20, `UCI_LimitStrength`, `UCI_Elo` 1320–3190, `MultiPV`, `Hash`, `Threads` (max 1), `Move Overhead`…
`EngineClient.setOption()` refuse une option absente ou une valeur hors bornes.

Séquence : `uci` → options → `uciok` → `isready` → `readyok` (une seule fois) ; à chaque partie `ucinewgame` ;
à chaque coup `setoption name Skill Level value N`, `position fen <FEN>`, `go movetime <ms>` → `bestmove`.

## 5. Fonctionnement du Web Worker

- Un seul Worker pour toute l'application, créé au chargement de la page (moteur prêt avant la première partie).
  Il n'est recréé qu'au début d'une nouvelle partie, et seulement s'il est tombé en panne.
- Le Worker exécute la recherche : la page reste réactive (mesuré : un `setTimeout(0)` est servi en 0 ms pendant la
  réflexion du robot).
- Lu dans le code du moteur : dans le Worker, `go` et `setoption` sont mis en file tant qu'une recherche tourne,
  `stop` et `position` sont traités immédiatement. Chaque `go` produit exactement un `bestmove` : `EngineClient` tient
  une file des recherches et attribue chaque réponse à la recherche la plus ancienne.
- Erreurs : Worker impossible à créer, `onerror`, moteur muet à l'initialisation (15 s) → moteur marqué en panne,
  attentes rejetées, recherches terminées sans coup.

## 6. Les trois niveaux de difficulté et leur calibration

| Niveau | Skill Level | Temps demandé | Temps mesuré (navigateur) |
| --- | --- | --- | --- |
| Facile | 0 | 300 ms | 302 ms |
| Moyen | 6 | 1000 ms | 1013 ms |
| Difficile | 20 | 3000 ms | 3001 ms |

`Skill Level` est l'option prévue par Stockfish pour affaiblir son jeu : en dessous de 20, il choisit volontairement,
avec une part de hasard, un coup moins bon parmi plusieurs candidats. `UCI_Elo` n'a pas été retenu : Stockfish le
convertit lui-même en `Skill Level` (1320 Elo = niveau 0).

Calibration avec le vrai moteur et les réglages de l'application (détails : `docs/calibration-niveaux.md`) :

| Mesure | Facile | Moyen | Difficile |
| --- | --- | --- | --- |
| Positions tactiques réussies (sur 40) | 34 | 37 | 40 |
| Temps de réponse max (8 positions) | 303 ms | 1008 ms | 3001 ms |

| Mini-matchs (couleurs alternées) | Résultat |
| --- | --- |
| Moyen – Facile | Moyen 2 – 0 |
| Difficile – Moyen | Difficile 2 – 0 (dont un mat en 60 demi-coups avec les Noirs) |

**Reprise après la coupure** : le journal de la calibration (dossier temporaire) a été perdu au redémarrage. Les
résultats tactiques et les trois premières parties avaient été affichés pendant la session et ont été repris tels
quels. Seuls les temps de réponse et la 4e partie (Difficile avec les Noirs contre Moyen) ont été relancés, grâce à
deux options partielles ajoutées au script (`--times`, `--game=hard-medium:black`) ; la calibration complète
(≈ 15 min) n'a pas été refaite.

**Conclusion** : les niveaux sont différenciés et ordonnés (Difficile > Moyen > Facile). **Limites** : 2 parties par
paire montrent l'ordre des niveaux mais pas un écart chiffré ; les positions tactiques sont simples, et Facile en
trouve déjà la plupart (Skill Level 0 est le minimum de Stockfish).

## 7. Gestion de la limite de 5 secondes

| Protection | Valeur | Rôle |
| --- | --- | --- |
| Temps demandé | 300 / 1000 / 3000 ms | Recherche normale, toujours bien sous 5 s |
| `stop` de sécurité | 4300 ms | Stockfish rend aussitôt son meilleur coup trouvé |
| Abandon de la recherche | 4800 ms | Dernier coup annoncé (`info … pv`) si le moteur reste muet, sinon coup de secours |
| Délai global du robot | 4950 ms | Couvre aussi l'attente de l'initialisation du moteur |

Le 4e niveau a été ajouté pendant la phase : la première version ne limitait que la recherche, et un moteur encore
en chargement ou muet aurait pu faire attendre la première réflexion jusqu'à 15 s.

## 8. Protection contre les coups tardifs ou invalides

- **Génération** : incrémentée à chaque nouvelle partie, abandon ou annulation ; un résultat d'une ancienne génération est ignoré.
- **Position** : la FEN est comparée avant et après la recherche ; un résultat calculé pour une autre position est ignoré.
- **File UCI** : une réponse tardive (après annulation ou expiration) ne peut pas être attribuée à la recherche suivante.
- **Vérification Chess.js** : le coup proposé doit être dans `chess.moves()` ; sinon coup légal de secours.
- **Jamais deux recherches ni deux coups** : drapeau de réflexion ; le robot ne cherche que si c'est son tour et que la partie n'est pas finie.
- **Jamais bloqué** : panne, plantage pendant la recherche, coup absent ou illégal → coup de secours, statut mis à jour.
  Correctif fait à la reprise : une recherche terminée « annulée » par un plantage du Worker était auparavant ignorée,
  ce qui aurait laissé le robot à son tour sans jouer.

## 9. Tests réalisés

**Tests unitaires** (`npm test`, Node 22) — 37 nouveaux, 2 adaptés :

| Fichier | Moteur | Ce qui est vérifié |
| --- | --- | --- |
| `tests/engine.test.js` (9) | **Vrai Stockfish** | init, pas de double init, options et bornes réelles, refus option/valeur invalide, coup légal en < 2 s, mat en un trouvé, promotion `e7e8?`, `(none)` en position de mat, annulation puis recherche suivante correcte |
| `tests/engine.test.js` (9) | Faux Worker | séquence UCI exacte, moteur muet, `onerror`, Worker impossible, `stop` + coup `pv` au délai, délai sans coup, réponse tardive ignorée, plantage pendant la recherche, arrêt du moteur |
| `tests/robot.test.js` (17) | Faux Worker | premier coup avec les Noirs, attente du coup du joueur, niveaux transmis, une seule recherche, promotion, partie finie, abandon/nouvelle partie/position changée pendant la réflexion, robot désactivé, coup illégal refusé, moteur muet (init courte et longue), moteur sans réponse, plantage pendant la recherche, coup `pv` au délai, notification du statut |
| `tests/panels.test.js` (+2) | — | statut « Le robot réfléchit… », « Échec ! Le robot réfléchit… », mode test, coup de secours, jamais « réfléchit » en fin de partie |

**Tests navigateur** (`npm run test:browser`, Chrome headless, vrais clics, **vrai Stockfish dans un Worker**) —
section « Robot Stockfish (phase 6) », 30 vérifications : options lues dans le navigateur ; Blancs/Moyen
(« Le robot réfléchit… », clic bloqué, réactivité, coup Stockfish < 5 s, niveau appliqué, historique, dernier coup,
cohérence FEN) ; Noirs/Facile (premier coup automatique, orientation, réponse au joueur) ; trois niveaux (réglages et
temps) ; dame offerte prise par le robot (captures, avantage +9 / −9) ; mat en un trouvé et plus aucun coup ensuite ;
robot déjà mat ; abandon pendant la réflexion ; redémarrage pendant la réflexion ; panne réelle du Worker (arrêt) puis
moteur recréé. Le navigateur est lancé avec la résolution de noms bloquée hors `localhost` (machine « sans Internet »).

**Calibration** : `tools/calibrate-levels.mjs` avec le vrai moteur (§6).

## 10. Résultats exacts des tests

| Suite | Résultat |
| --- | --- |
| `npm test` | **156/156 réussis** (119 précédents + 37 nouveaux) |
| `npm run test:browser` | **166/166 vérifications réussies** (136 précédentes + 30 nouvelles) |
| Exceptions JavaScript / erreurs console | Aucune |
| Requêtes hors de localhost | Aucune (résolution DNS externe bloquée pendant tout le scénario) |
| Réactivité pendant la réflexion | `setTimeout(0)` servi en 0 ms |
| Temps du robot (navigateur) | 302 / 1013 / 3001 ms |

## 11. Problèmes rencontrés

1. Le fichier du moteur ne se lançait pas dans Node : `package.json` déclare le projet en modules ES, alors que le moteur est en CommonJS ; de plus, le moteur cherche un `.wasm` portant le même nom que le `.js`.
2. Limite de 5 s incomplète : l'attente de l'initialisation du moteur n'était pas comptée.
3. Plantage du Worker pendant une recherche : le robot pouvait rester bloqué (trouvé à la relecture, à la reprise).
4. Une première version du script de calibration avait un champ écrasé dans les résultats des matchs (corrigé avant exécution).
5. Coupure de courant pendant la calibration : journal temporaire perdu.
6. Premier passage navigateur : 164/166, avec deux erreurs dans le test (promesse non attendue dans la mesure de
   réactivité ; FEN attendue avec `e3`, alors que Chess.js 1.x n'indique la case de prise en passant que si la prise est possible).
7. Précision du statut trop longue : « À votre tour » passait sur deux lignes (vu sur la capture).

## 12. Solutions apportées

1. `tools/stockfish-node.cjs` charge explicitement le moteur comme CommonJS depuis son dossier d'origine.
2. Délai global de 4,95 s autour de toute la réflexion, avec un test dédié (initialisation de 10 s).
3. Une recherche « annulée » à génération inchangée est traitée comme une panne → coup de secours (2 tests ajoutés).
4. Corrigé dans le script avant tout lancement.
5. Résultats affichés récupérés ; options partielles du script pour ne relancer que ce qui manquait ; journal relancé écrit sur disque.
6. Tests corrigés (`awaitPromise` du protocole DevTools ; vérification de la FEN sans la case de prise en passant) → 166/166.
7. Texte raccourci (« moteur indisponible, coup de secours joué ») et texte principal sur une ligne.

## 13. Limites restantes

- Facile reste un adversaire qui saisit souvent les pièces en prise (Skill Level 0 est le minimum de Stockfish).
- Calibration statistique limitée (2 parties par paire).
- Pause / reprise et écran de résultat des fins de partie : phase 7.
- Pendant la confirmation d'abandon, le robot peut encore jouer le coup qu'il calculait (il est arrêté dès la confirmation).
- Non testé : Firefox ; vrai lecteur d'écran ; coupure réseau au niveau du système d'exploitation (le test bloque la
  résolution DNS dans le navigateur, ce qui empêche tout accès à un serveur externe).

## 14. Captures

| Capture | Contenu |
| --- | --- |
| `phase-6-1-robot-reflechit.png` | Statut « Le robot réfléchit… » après 1.e4 (voyant or, ici capturé pendant sa pulsation) |
| `phase-6-2-apres-coup-robot.png` | Réponse du robot (c7-c6), dernier coup mis en évidence, « À votre tour » |
| `phase-6-3-noirs-premier-coup-robot.png` | Joueur Noirs : le robot a joué 1.d2-d4, échiquier retourné |
| `phase-6-4-mat-par-le-robot.png` | Le robot trouve Ta8-a1#, « Échec et mat — les Noirs gagnent » |
| `phase-6-5-moteur-indisponible.png` | Après arrêt du Worker : coup de secours, précision dans le statut |

L'interface reste conforme à la maquette (le statut « Le robot réfléchit… » reprend la variante prévue dans la
maquette, 1:247) ; aucun autre changement visuel.

## 15. Résumé pour le journal de bord

**Dates** : 30.11.2026 et 08.12.2026 (reprise après coupure de courant)
**Objectif** : faire jouer le robot avec Stockfish et créer trois niveaux de difficulté.
**Terminé** :
- Stockfish 19 intégré dans un Web Worker, sans Internet, avec gestion des erreurs et des délais.
- Le robot joue automatiquement, y compris le premier coup quand le joueur a les Noirs.
- Trois niveaux réellement différents, mesurés (positions tactiques, matchs entre niveaux, temps de réponse).
- Limite de 5 secondes garantie, même si le moteur ne répond pas.
- Aucun coup du robot après un abandon, une nouvelle partie ou une fin de partie.
- Tests : 156 tests unitaires (dont 9 avec le vrai moteur) et 166 vérifications dans Chrome, toutes réussies.
**Difficultés** : lancer le moteur dans Node pour les tests ; délai de 5 s à garantir aussi pendant le chargement ;
blocage possible si le moteur plante ; coupure de courant pendant la calibration.
**Solutions** : lanceur dédié ; délai global ; coup de secours ; reprise des résultats et relance partielle.
**Prochaine étape** : phase 7 — pause/reprise, fins de partie et écran de résultat.

## 16. État Git

- Branche `main`, basée sur `ae269fc` (= `origin/main`) ; modifications **non commitées**.
- Aucun commit, aucun push réalisé pendant cette phase.
