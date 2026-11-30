# Rapport — Phase 1 : analyse, architecture et initialisation

Date : 30.11.2026 · Durée prévue au CDC : jour 1 (« Analyse du mandat, préparation de l'architecture et création du projet »).

## 1. État initial du projet

- Dossier `/var/www/html/AWEB/ChessBot` (WSL2 / Ubuntu sous Windows) : **vide**.
- **Pas de dépôt Git** dans ce dossier (`git status` → « not a git repository »), donc **aucun lien avec GitHub**.
  Git 2.43 est installé et l'identité Git est configurée.
- Documents de référence **absents du dossier**, trouvés dans `C:\Users\Admin\Downloads`.
  Deux versions du cahier des charges y existent (voir §13).
- Maquettes PNG trouvées dans `C:\Users\Admin\Desktop\MaquetteChessBot` (5 écrans).
- Outils : Node.js v22.18.0 et npm 10.9.3 installés **côté Windows** (pas dans WSL), Python 3.12,
  Chrome et Edge côté Windows. Pas de `gh` (CLI GitHub).

## 2. Analyse des documents

Documents lus : `Cahier_des_charges_ChessBot.docx` (version du 30.11, avec nom de l'auteur),
`RéponsesProjetChessBot.pdf` (49 questions/réponses), `ChessBotJournalDeBord.docx` (entrées du 02.11 au 16.11).

**Exigences fonctionnelles** : F01–F27 du CDC (menu, configuration, échiquier, coups possibles, dernier coup,
captures, historique, IA à 3 niveaux, statut du robot, toutes les règles officielles, pause/reprise/abandon/
redémarrage, écran de résultat). Actions utilisateur U01–U15.

**Exigences non fonctionnelles** : hors ligne complet (§11.2, Q41) ; Windows + navigateur moderne (§11.1, Q38) ;
lancement simple et documenté (§11.3, Q40) ; robot ≤ 5 s par coup et interface utilisable pendant la réflexion
(§11.4, Q10) ; interface moderne sans que le graphisme gêne le jeu (Q20).

**Contraintes** : 9 jours ; pas de BD, backend, comptes, sauvegarde, statistiques, annulation de coup,
multijoueur, adaptation automatique du niveau (Q6, Q12, Q33–Q36) ; temps de réflexion non configurable par le joueur (Q11).

**Choix techniques documentés** : solution A (HTML/CSS/JS + Chess.js + Stockfish.js en Web Worker), justifiée au §5.4.

**Priorités (§8.1)** : 1) échiquier fonctionnel, 2) règles, 3) robot qui joue, 4) niveaux + limite de temps,
5) gestion de partie et résultats, 6) finitions, tests, documentation.

**Critères de validation (§9.5, Q45)** : règles respectées, robot uniquement légal, partie complète possible,
3 niveaux observablement différents, captures pertinentes / protection du roi, ≤ 5 s, hors ligne.

## 3. Analyse des maquettes Figma

Le fichier Figma a été **consulté avec succès** (lecture seule) : structure, couleurs, typographie et
dimensions extraites des frames. 5 écrans de 1280 × 800 :

| Écran Figma | Contenu | Lien CDC |
| --- | --- | --- |
| 1 · Menu principal | Cavalier or, « ChessBot », « Jouez contre l'IA », boutons Nouvelle partie / Quitter, mention hors ligne | F01 |
| 2 · Configuration | Carte : choix couleur (Blancs/Noirs), difficulté (Facile/Moyen/Difficile avec sous-titres), Retour / Commencer | F02, F03 |
| 3 · Partie en cours | En-tête (logo, pastille « Vous : Blancs · Niveau : Moyen », Pause, Abandonner) ; gauche : captures robot/joueur + avantage matériel ; centre : échiquier 560 px + statut ; droite : historique en notation française | F04–F10, F14, F23, F25 |
| 4 · Fin de partie | Carte « PARTIE TERMINÉE », couronne, VICTOIRE, raison / résultat 1–0 / niveau, Recommencer / Menu principal | F27 |
| 5 · Confirmation d'abandon | Voile sombre + dialogue « Abandonner la partie ? », Annuler / Abandonner | F25 |

Navigation : Menu → Configuration → Partie → (Abandon → confirmation) → Fin → Recommencer / Menu.

États visuels repérés : option sélectionnée (bordure or 2 px), dernier coup (jaune translucide), pièce
sélectionnée (jaune plus opaque), coups possibles (points verts), capture possible (anneau rouge),
ligne d'historique courante (fond `#3a322c`), bouton danger (bordure/texte rouge).

Jetons de design : voir `docs/architecture.md` §8 et `css/tokens.css`.

## 4. Architecture retenue

Application web statique à page unique, modules ES sans framework ni étape de build, Stockfish dans
un Web Worker, bibliothèques embarquées. Détail, schémas et fichiers prévus : `docs/architecture.md`.

## 5. Justification des choix techniques

| Choix | Raison |
| --- | --- |
| Modules ES natifs, sans framework ni bundler | Conforme au CDC, rien à compiler, code facile à expliquer |
| Bibliothèques copiées dans `vendor/` (pas de `node_modules` au lancement) | Hors ligne garanti, l'utilisateur n'installe rien via npm |
| Chess.js 1.4.0 (build ESM) | Dernière version, gère toutes les règles demandées, licence BSD permissive |
| Stockfish 19 *lite single-thread* | 1,9 Mo au lieu de 94 Mo, aucun en-tête serveur spécial, reste bien plus fort qu'un humain |
| Serveur local Node sans dépendance | Les navigateurs bloquent Workers et modules en `file://` ; Node est déjà installé |
| `lancer.bat` | Lancement Windows en un double-clic (§11.3) |
| Police Inter locale (woff2, latin) | Police de la maquette, disponible hors ligne |
| Tests avec `node:test` | Intégré à Node, aucune dépendance |
| `js/diagnostics.js` séparé | Code temporaire isolé, facile à supprimer |

## 6. Structure des fichiers créée

```
ChessBot/
├── .gitattributes          fins de ligne CRLF pour .bat, binaires déclarés
├── .gitignore
├── README.md
├── index.html
├── lancer.bat
├── package.json
├── css/tokens.css, css/main.css
├── js/main.js, js/config.js, js/diagnostics.js
├── fonts/inter-latin-wght-normal.woff2, fonts/Inter-LICENSE.txt
├── vendor/chess.js/{chess.js, LICENSE}
├── vendor/stockfish/{stockfish-19-lite-single.js, stockfish-19-lite-single.wasm, Copying.txt}
├── tools/server.js
├── tests/setup.test.js
└── docs/
    ├── architecture.md, rapport-phase-1.md
    ├── captures/phase-1-menu.png
    └── reference/ (copies non modifiées : CDC, réponses, journal, maquettes/*.png)
```

## 7. Dépendances

| Dépendance | Version | Licence | Source | Taille |
| --- | --- | --- | --- | --- |
| chess.js | 1.4.0 | BSD-2-Clause | registre npm, `dist/esm/chess.js` | 116 Ko |
| stockfish (Stockfish.js) | 19.0.1, variante lite-single | GPL-3.0 | registre npm, `bin/` | 1,9 Mo |
| @fontsource-variable/inter | 5.3.0 (sous-ensemble latin) | OFL-1.1 | registre npm | 48 Ko |

Aucune dépendance npm déclarée dans `package.json` : rien à installer.

## 8. Git et GitHub

Lors de la phase 1, le dossier n'était pas un dépôt Git et l'URL du dépôt n'était pas connue :
aucune opération Git n'a été faite à ce moment-là. La connexion a été réalisée ensuite — voir
l'**addendum** en fin de document.

## 9. Tests réalisés

1. `npm test` (Node v22, `node:test`) — 4 tests : présence des fichiers indispensables ; 20 coups légaux
   initiaux ; refus d'un coup illégal (`e5` pour les Blancs) ; détection du mat du berger.
2. Serveur local (`curl.exe` depuis Windows) : codes HTTP et types MIME de la page, CSS, JS, moteur JS, WASM,
   police ; 404 pour un fichier inexistant ; 403 pour une tentative de sortie du dossier (`/..%2f..%2fpackage.json`).
3. Navigateur réel : Chrome headless piloté par le protocole DevTools, fenêtre 1280 × 800, **en temps réel** :
   résultat du diagnostic, chargement de la police, console, requêtes réseau, capture d'écran.
4. Comparaison visuelle de la capture avec la maquette « 1 · Menu principal ».

## 10. Résultats des tests

| Test | Résultat |
| --- | --- |
| `npm test` | **4/4 réussis** |
| Types MIME (dont `application/wasm`) | Corrects |
| Protection contre la sortie du dossier | 403 renvoyé |
| Chess.js dans le navigateur | OK — 20 coups légaux |
| Stockfish dans un Web Worker | OK — « Stockfish 19 Lite WASM » répond `uciok` puis `readyok` (résultat en ≈ 0,3 s) |
| Police Inter locale | Chargée |
| Erreurs console | Aucune |
| Requêtes hors localhost | **0** |
| Rendu du menu | Conforme à la maquette (capture `docs/captures/phase-1-menu.png`) |

**Non testé** : le test avec le réseau réellement coupé (prévu phase 8) ; `lancer.bat` en double-clic
(script écrit, à essayer depuis l'Explorateur Windows) ; Firefox.

## 11. Difficultés rencontrées

1. Documents de référence et maquettes hors du dossier du projet.
2. Deux versions différentes du cahier des charges.
3. Node.js absent de WSL (installé seulement sous Windows).
4. `node --test tests/` échoue avec Node 22 (un dossier n'est pas accepté comme argument).
5. Extension Claude in Chrome non connectée : impossible de piloter le navigateur visible.
6. Edge headless avec `--virtual-time-budget` : le délai de 10 s du diagnostic expire en « temps virtuel »
   avant la fin du chargement du WASM → faux échec de Stockfish.
7. Le serveur lancé par Node Windows n'est pas joignable depuis `curl` dans WSL (réseau NAT de WSL2).

## 12. Solutions apportées

1. Copie (sans modification) dans `docs/reference/`.
2. Version la plus récente retenue, renommée `Cahier_des_charges_ChessBot.docx` — à confirmer (§13).
3. Utilisation de `node.exe` Windows depuis WSL.
4. Script `test` remplacé par le motif `"tests/**/*.test.js"`.
5. et 6. Pilotage direct de Chrome headless via le protocole DevTools, sans temps virtuel → résultat réel.
7. Tests HTTP faits avec `curl.exe` (Windows).

## 13. Points à clarifier ou risques

> **Mise à jour du 30.11.2026 :** les points 1, 3, 4, 5 et 6 ont été tranchés — voir l'addendum
> en fin de document et `docs/architecture.md` §7.

**À décider par toi :**
1. **URL du dépôt GitHub** (et s'il contient déjà des fichiers).
2. **Version du CDC** : la version du 30.11 a supprimé l'annexe « Points à confirmer » (navigateur cible,
   licences, réglages des niveaux, moteur embarqué). Ces points restent ouverts ; licences et moteur local sont
   maintenant vérifiés.
3. **Historique : notation** — la maquette affiche la notation algébrique abrégée française (`Cf3`, `Rxf7`),
   alors que F09 et Q5 demandent la pièce **et les cases de départ et d'arrivée**. Proposition : notation
   longue française (`Cg1-f3`) ou abrégée + info au survol. Chess.js produit la notation anglaise (`Nf3`) :
   une conversion C/F/T/D/R sera faite.
4. **Bouton « Quitter »** : un navigateur interdit à une page de fermer un onglet ouvert par l'utilisateur.
   Proposition : écran « Vous pouvez fermer cet onglet » (+ arrêt du serveur local éventuel).
5. **Pièces** : la maquette utilise des caractères Unicode (♞) dont le dessin dépend des polices du système.
   Pour un rendu identique partout et hors ligne, proposition : jeu de pièces SVG local (licence libre).
6. **Lancement** : `lancer.bat` exige Node.js sur le PC. Alternative sans prérequis : petit serveur PowerShell.
7. **« Score »** (F26/F27) : sans statistiques conservées, interprété comme le résultat de la partie (« 1 – 0 »),
   comme dans la maquette.
8. **« Avantage matériel »** : présent dans la maquette, pas dans le CDC — prévu car peu coûteux.

**Incohérences relevées dans les documents** (pour information) : page de garde du CDC avec « Client / Mandant »
et « Développeur » « À compléter » ; deux entrées du journal datées du 16.11.2026 ; le journal mentionne la
création du dépôt GitHub, mais le dossier local n'y est pas relié.

**Risques techniques :**
- Niveau Facile trop fort : Stockfish joue bien même bridé → calibrage par tests en phase 6.
- Mise en page fixe de 1280 × 800 : sur un portable 1366 × 768, la zone visible fait ≈ 650 px de haut →
  l'échiquier devra s'adapter à la hauteur de la fenêtre.
- Licence GPL-3.0 de Stockfish : sans conséquence pour un projet scolaire ; en cas de diffusion publique,
  le projet devrait être distribué sous une licence compatible GPL.
- Synchronisation pause / réflexion du robot (ignorer un `bestmove` arrivé après la pause).

## 14. Travail restant

Toutes les fonctionnalités de jeu (F01–F27) sauf l'affichage statique du menu ; connexion Git/GitHub ;
décisions ci-dessus ; suppression de `js/diagnostics.js` quand le jeu sera en place.

## 15. Prochaine phase recommandée

**Phase 2 (jour 2 du CDC) : menu principal, configuration et navigation.**
`js/ui/screens.js`, écran Configuration fidèle à la maquette (sélection couleur / difficulté), comportement
de « Quitter », structure HTML des écrans Partie et Fin de partie, base de l'état de partie (couleur, niveau).

Planning prévu (9 jours, conforme au CDC §8) :

| Jour | Travail | Dépend de |
| --- | --- | --- |
| 1 | Analyse, architecture, initialisation ✅ | — |
| 2 | Menu, configuration, navigation, design général | 1 |
| 3 | Échiquier 8×8 et pièces, orientation selon la couleur | 2 |
| 4 | Chess.js : sélection, coups légaux, captures, promotion, règles + tests des règles | 3 |
| 5 | Historique, captures, dernier coup, statut, échec | 4 |
| 6 | Stockfish : client du Worker, 3 niveaux, limite 5 s, robot joue en premier avec les Noirs | 4 |
| 7 | Pause, reprise, abandon, fins de partie, écran de résultat, recommencer | 5, 6 |
| 8 | Tests complets (pièces, règles spéciales, IA, hors ligne), corrections, adaptation à l'écran | 7 |
| 9 | Documentation, manuel utilisateur, préparation de la présentation | 8 |

Indispensables d'abord : jours 3, 4 et 6 (critères de validation). Le jour 6 ne dépend que du jour 4 et peut
avancer si le jour 5 prend du retard.

## 16. Résumé destiné au journal de bord

**Date** : 30.11.2026
**Objectif de la journée** : analyser le projet, définir l'architecture et initialiser le projet ChessBot.
**Terminé** :
- Analyse du cahier des charges, des réponses du mandant, du journal et des 5 maquettes Figma.
- Choix de l'architecture : application web à page unique, Chess.js pour les règles, Stockfish 19 (version lite)
  dans un Web Worker pour l'IA, tout embarqué localement pour fonctionner hors ligne.
- Création de la structure du projet, de la page d'accueil fidèle à la maquette, d'un serveur local,
  d'un lanceur Windows, du README et de la documentation d'architecture.
- Tests : 4 tests automatiques réussis ; Chess.js et Stockfish fonctionnent dans le navigateur ; aucune requête Internet.
**Difficultés rencontrées** : documents hors du dossier ; deux versions du cahier des charges ; navigateurs et
Workers refusent les pages ouvertes en `file://` ; Node.js disponible seulement côté Windows.
**Solutions apportées** : copie des documents dans `docs/reference` ; serveur local sans dépendance + `lancer.bat` ;
utilisation de Node Windows depuis WSL.
**Reste à terminer** : relier le dossier au dépôt GitHub ; décider de la notation de l'historique, du bouton
Quitter et du style des pièces.
**Prochaine étape** : phase 2 — menu, écran de configuration et navigation entre les écrans.

---

## Addendum (30.11.2026) — connexion GitHub et décisions validées

### Connexion au dépôt GitHub

- Dépôt officiel : <https://github.com/ErdiIbrhm/ChessBot> (public).
- État du dépôt avant intervention (vérifié par `git ls-remote` et l'API GitHub) : **vide** — aucun commit,
  aucune branche, ni README ni licence ; branche par défaut déclarée `main`.
- Opérations : `git init -b main`, `git remote add origin …`, `git fetch origin` (rien à récupérer),
  premier commit de la phase 1 puis `git push -u origin main`. Aucune réécriture d'historique, aucun
  `push --force`, aucun fichier supprimé.
- Le hash du commit est consultable avec `git log` (il ne peut pas figurer dans le commit lui-même).

### Décisions validées

| Point | Décision | Détail |
| --- | --- | --- |
| Historique | Notation française longue : `Cg1-f3`, `Fc4xf7`, `e7-e8=D`, `O-O` | `docs/architecture.md` §7.1 |
| Quitter | Écran « vous pouvez fermer cet onglet », aucune fermeture forcée | §7.2 |
| Pièces | Jeu SVG « cburnett » (Colin M.L. Burnett, GPLv2+), ajouté dans `assets/pieces/cburnett/` | §7.3 |
| Lancement | Lanceur Node.js conservé après analyse | §7.4 |

### Vérifications réalisées pour cet addendum

- Licence des pièces vérifiée dans `COPYING.md` du dépôt Lichess ; texte GPLv2 et attribution inclus.
- Les 12 SVG ne contiennent ni script, ni lien externe, ni gestionnaire d'événement.
- Aperçu de l'échiquier initial avec les pièces sur les couleurs de la maquette (Chrome headless) : rendu conforme au style de la maquette.
- `npm test` : 4/4 réussis (le test de présence des fichiers couvre maintenant les 12 pièces).
- Les pièces ne sont pas encore affichées dans l'application : ce sera fait en phase 3.
