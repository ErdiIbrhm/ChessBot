# Rapport — Phase 8 : tests complets, corrections et adaptation de l'interface

Date : 08.12.2026 · Planning du CDC : jour 8 (« Tests, correction des erreurs et amélioration de l'interface »).
État Git initial : `main` = `origin/main` = `642a259` (phase 7), working tree propre.

## 1. Objectifs de la phase

- Vérifier le fonctionnement réel de ChessBot dans son ensemble, par rapport aux exigences F01–F27 et aux critères de
  validation du CDC (§9.5) : règles respectées, robot uniquement légal, partie complète, 3 niveaux différents,
  fonctionnement hors ligne.
- Tester réellement le fonctionnement hors ligne et l'adaptation de l'interface à 7 dimensions d'écran.
- Corriger uniquement les problèmes confirmés, sans ajouter de fonctionnalité.

## 2. Environnement de test

| Élément | Version / valeur |
| --- | --- |
| Système | Windows 11 (Windows NT 10.0.26200), projet dans WSL2 (`\\wsl.localhost\…`) |
| Node.js | 22.18.0 (Windows) |
| Navigateur des tests | Google Chrome 158.0.8127.37, mode headless, piloté par le protocole DevTools (vrais clics souris et touches clavier) |
| Autre navigateur présent | Microsoft Edge 158 (non utilisé, voir §10) |
| Moteur | Stockfish 19 Lite WASM (`vendor/stockfish/`), dans un Web Worker ; dans Node pour les tests d'intégration |
| Serveur | `tools/server.js` (local, sans dépendance) |

## 3. Tests effectués

| Suite | Commande | Moteur | Contenu |
| --- | --- | --- | --- |
| Unitaires (existants) | `npm test` | vrai Stockfish (9 tests) + simulé | Règles, sélection, historique, captures, statut, résultats, client UCI, robot |
| Bout en bout (existant) | `npm run test:browser` | **vrai Stockfish** | Tous les écrans et toutes les phases 1–7, DNS externe bloqué |
| Responsive (**nouveau**) | `npm run test:responsive` | robot désactivé (mise en page seule) | 7 dimensions × menu, configuration, partie jouée, abandon, résultat |
| Hors ligne (**nouveau**) | `npm run test:offline` | **vrai Stockfish** | Origine des requêtes (page + Worker), puis navigateur sans Internet |
| Campagne (**nouveau**) | `npm run test:campaign` | **vrai Stockfish** | 4 promotions au clic, 2 nulles jusqu'au résultat, parties aux 3 niveaux |
| Lancement Windows | essai manuel par `cmd.exe` | — | `npm start` et `lancer.bat` depuis le dossier WSL |

Couverture de la liste demandée (A–F) :

| Domaine | Vérifié par |
| --- | --- |
| A. Menu, configuration, Blancs/Noirs, 3 niveaux, retour, Quitter | `test:browser` (phase 2), `test:responsive` |
| B. 64 cases, 32 pièces, orientations, sélection/désélection, coups légaux, captures, dernier coup, coups interdits, protection du roi | `test:browser` (phases 3–4), `npm test` (`game.test.js`, `board.test.js`) |
| C. Petit et grand roque, prise en passant | `test:browser`, `npm test` |
| C. Promotions dame / tour / fou / cavalier | `test:campaign` (les 4 au clic), `npm test` (les 4) |
| C. Échec, mat, pat, matériel insuffisant, répétition, 50 coups | `test:browser` (échec, mat, pat, 50 coups), `test:campaign` (répétition, matériel insuffisant jusqu'à l'écran de résultat), `npm test` (tous) |
| D. Chargement de Stockfish, robot automatique, robot en premier avec les Noirs, 3 niveaux, coups légaux, interface réactive, 5 s, panne du moteur | `test:browser` (phase 6), `test:campaign` (25 coups du robot vérifiés), `test:offline`, `npm test` (`engine`, `robot`) |
| E. Pause (tour du joueur / réflexion), reprise, coups tardifs, abandon (annuler / confirmer), résultats, recommencer, menu | `test:browser` (phase 7), `npm test` (`result.test.js`) |
| F. Ordre et notation de l'historique, captures par camp, avantage matériel, statuts, résultat et raison | `test:browser` (phases 5–7), `npm test` (`panels.test.js`) |

## 4. Résultats détaillés (dernière exécution complète)

| Suite | Résultat |
| --- | --- |
| `npm test` | **177/177 réussis** |
| `npm run test:browser` | **191/191 vérifications réussies** |
| `npm run test:responsive` | **86/86 vérifications réussies** |
| `npm run test:offline` | **14/14 vérifications réussies** |
| `npm run test:campaign` | **17/17 vérifications réussies** |

Mesures relevées :
- Robot (campagne, vrai Stockfish, parties entières) : Facile 12 coups, max 311 ms ; Moyen 8 coups, max 1026 ms ;
  Difficile 5 coups, max 3014 ms. Tous calculés par Stockfish, tous acceptés par Chess.js, échiquier toujours
  identique à la FEN.
- Hors ligne : 6 réponses de Stockfish, max 1023 ms.
- Aucune exception JavaScript, aucune erreur console, dans toutes les suites.

Calibration des niveaux : aucun problème nouveau constaté ; les temps restent ceux mesurés en phase 6. Les réglages
de difficulté n'ont pas été modifiés.

## 5. Anomalies découvertes

| # | Anomalie | Gravité | Comment elle a été trouvée |
| --- | --- | --- | --- |
| 1 | `lancer.bat` ne démarre pas le serveur lorsque le projet est dans un chemin réseau (`\\wsl.localhost\…`) : `cd /d` ne peut pas s'y placer | Élevée pour cette installation (lancement impossible par double-clic depuis le dossier WSL) | Journal npm : `npm start` du 08.12 en erreur ; reproduit : « Les chemins d'accès UNC ne sont pas pris en charge », recherche de `package.json` dans `C:\Windows` |
| 2 | Titre « Abandonner la partie ? » : le « ? » isolé sur une ligne à 390 px (espace ordinaire au lieu d'une espace insécable) | Faible (typographie) | Capture 390 × 844 |
| 3 | Pastille « Vous : Blancs · Niveau : Moyen » coupée en deux lignes à côté du titre à 390 px | Faible (lisibilité) | Capture 390 × 844 |

Observation **côté test, pas côté application** : le premier test hors ligne ne voyait pas le chargement du `.wasm`.
Ce fichier est demandé par le Web Worker, dont les requêtes ne remontent pas par défaut au protocole DevTools de la page.
Le socle de test s'attache désormais aux Workers.

`npm start` lancé depuis Windows dans le dossier WSL échoue pour la même raison que l'anomalie 1. Ce n'est pas un défaut
de ChessBot : `cmd.exe` ne gère pas les chemins réseau. C'est documenté dans le README (contournement).

## 6. Corrections apportées

| # | Correction | Fichier |
| --- | --- | --- |
| 1 | `cd /d "%~dp0"` remplacé par `pushd "%~dp0"` (Windows attribue une lettre de lecteur temporaire aux chemins réseau ; sans effet pour un dossier normal comme `C:\ChessBot`) | `lancer.bat` |
| 2 | Espaces insécables avant « ? » et « ! » (« Abandonner la partie&nbsp;? », « Merci d'avoir joué&nbsp;! ») | `index.html` |
| 3 | Sous 640 px, la pastille passe sous le titre sans se couper (`flex-wrap` du groupe titre, `white-space: nowrap` de la pastille) | `css/game.css` |

Vérification de la correction 1 : deux scripts identiques à `lancer.bat` (sans l'ouverture du navigateur), lancés par
leur chemin UNC complet comme un double-clic. Avec `cd /d`, le serveur ne répond pas (HTTP 000) ; avec `pushd`, il
répond (HTTP 200). `lancer.bat` lui-même n'a pas été double-cliqué (il ouvrirait le navigateur de l'utilisateur).

Vérification des corrections 2 et 3 : nouvelle exécution de `test:responsive` (86/86) et contrôle des captures 390 × 844.

Outillage ajouté (pas de changement fonctionnel) : `tests/browser/harness.mjs`, `responsive.mjs`, `offline.mjs`,
`campaign.mjs`, et trois scripts npm (`test:responsive`, `test:offline`, `test:campaign`).

## 7. Tests de non-régression

Après les corrections, les 5 suites ont été relancées l'une après l'autre : 177/177, 191/191, 86/86, 14/14, 17/17.
Aucun test existant n'a été supprimé ni modifié. `tests/browser/navigation.mjs` est inchangé.

## 8. Résultats des tests hors ligne

**Étape 1, navigateur normal** :
- 41 requêtes émises (page et Web Worker), **toutes vers le serveur local** ;
- ressources indispensables toutes chargées localement : 4 CSS, `main.js`, Chess.js, Stockfish (JS et WASM, ce
  dernier chargé par le Worker), police Inter, pièces SVG.

**Étape 2, navigateur sans accès Internet** : tout le trafic hors `localhost` est envoyé vers un proxy inexistant
(`127.0.0.1:9`), et aucun nom de domaine hors `localhost` ne peut être résolu.
- Blocage prouvé : `google.com`, `cdn.jsdelivr.net` et `example.com` sont tous inaccessibles depuis la page.
- Rechargement de l'application : le menu s'affiche et la police Inter est chargée.
- Partie Moyen avec les Blancs : 32 pièces SVG affichées ; 6 coups du joueur au clic et 6 réponses de Stockfish
  (toutes calculées par le moteur, max 1023 ms).
- Échiquier identique à l'état Chess.js, toutes les images affichées, aucune requête externe, aucune exception.

Capture : `docs/captures/phase-8-12-hors-ligne-partie.png`.

**Non effectué** : coupure de la connexion au niveau du système d'exploitation (carte réseau désactivée, mode avion).
Cela modifierait des réglages système et couperait aussi l'environnement de travail. Le blocage dans le navigateur
empêche tout accès à un serveur externe, mais pour une démonstration il est conseillé de refaire le test à la main :
1. Lancer `lancer.bat`.
2. Désactiver le Wi-Fi ou débrancher le câble réseau.
3. Recharger la page (F5) et jouer quelques coups.

## 9. Résultats des tests responsive

Mesures prises dans la page réelle après 6 tours joués (4 captures). Chaque dimension : 12 vérifications, toutes réussies.

| Dimension | Disposition | Échiquier (cases) | Pièces / coordonnées | Débordement horizontal | Statut visible sans défilement | Capture |
| --- | --- | --- | --- | --- | --- | --- |
| 1920 × 1080 | 3 colonnes, centrées | 560 px (70) | 62 px / 11,2 px | non | oui | `phase-8-1-partie-1920x1080.png` |
| 1440 × 900 | 3 colonnes | 560 px (70) | 62 / 11,2 | non | oui | `phase-8-2-partie-1440x900.png` |
| 1366 × 768 | 3 colonnes | 560 px (70) | 62 / 11,2 | non | oui | `phase-8-3-partie-1366x768.png` |
| 1280 × 720 | 3 colonnes, échiquier réduit à la hauteur | 530 px (66) | 58 / 10,6 | non | oui | `phase-8-4-partie-1280x720.png` |
| 1024 × 768 | 1 colonne (échiquier, statut, puis captures et historique) | 560 px (70) | 62 / 11,2 | non | oui | `phase-8-5-partie-1024x768.png` |
| 768 × 1024 | 1 colonne | 560 px (70) | 62 / 11,2 | non | oui | `phase-8-6-partie-768x1024.png` |
| 390 × 844 (mobile émulé) | 1 colonne, en-tête sur 3 lignes | 342 px (43) | 38 / 10 | non | oui | `phase-8-7-partie-390x844.png` |

Vérifié aussi à chaque dimension : boutons du menu visibles, carte de configuration dans la largeur, boutons Pause et
Abandonner visibles et sans chevauchement, panneaux qui ne recouvrent jamais l'échiquier, historique et captures
accessibles (en faisant défiler sur une colonne), dialogue d'abandon entièrement visible, carte et boutons de résultat
dans la largeur. Captures mobiles supplémentaires : configuration, abandon, résultat (`phase-8-8` à `phase-8-10`).

À 1024 × 768 et en dessous, l'historique et les captures sont sous l'échiquier et demandent un défilement :
c'est voulu, l'échiquier reste prioritaire et entièrement visible.

## 10. Limites et tests non effectués

- **Coupure réseau au niveau du système** : non faite (voir §8), à refaire à la main avant la présentation.
- **Double-clic réel sur `lancer.bat`** : non fait (ouvrirait le navigateur de l'utilisateur) ; mécanisme vérifié avec
  un script équivalent.
- **Firefox et Edge** : non testés (tests automatisés sous Chrome uniquement). Edge partage le moteur de Chrome.
- **Vrais appareils mobiles et écrans tactiles** : non testés ; 390 × 844 est une émulation dans Chrome (cible du
  projet : Windows).
- **Lecteur d'écran réel** : non testé (rôles ARIA et libellés présents et vérifiés par les tests).
- **Moteur introuvable au démarrage (erreur 404 du Worker)** : testé seulement avec un Worker simulé (tests unitaires) ;
  dans le navigateur, la panne testée est l'arrêt réel du Worker.
- **Force du niveau Facile** : il saisit souvent les pièces en prise (limite connue depuis la phase 6, Skill Level 0 étant
  le minimum de Stockfish). Ce n'est pas un défaut détecté par les tests ; non modifié.
- Le scénario `navigation.mjs` garde son propre code de pilotage, distinct du nouveau socle (laissé inchangé pour ne pas
  risquer de régression).

## 11. Conclusion sur l'état du projet

Toutes les exigences F01–F27 sont couvertes par au moins un test automatisé réussi, dont les critères de validation du
CDC :
- règles respectées et coups illégaux refusés ;
- robot qui ne joue que des coups légaux, en moins de 5 s ;
- parties complètes jusqu'à l'écran de résultat ;
- trois niveaux différenciés (phase 6) ;
- fonctionnement sans Internet, vérifié dans un navigateur réellement privé d'accès externe.

Les trois anomalies trouvées ont été corrigées, et les 485 vérifications des 5 suites passent. Avant la présentation,
il reste à faire deux contrôles à la main : la coupure réseau au niveau du système et le double-clic sur `lancer.bat`.

## Fichiers créés et modifiés

- Modifiés : `lancer.bat`, `index.html`, `css/game.css`, `package.json`, `README.md`, `docs/architecture.md`.
- Créés : `tests/browser/harness.mjs`, `tests/browser/responsive.mjs`, `tests/browser/offline.mjs`,
  `tests/browser/campaign.mjs`, `docs/rapport-phase-8.md`, 12 captures `docs/captures/phase-8-*.png`.
- Non modifiés : `package-lock.json`, `.gitignore`, tous les tests existants.

Aucun commit, aucun push.
