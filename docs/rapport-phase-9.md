# Rapport — Phase 9 : documentation finale et préparation de la présentation

Date : 08.12.2026 · Planning du CDC : jour 9 (« Finalisation, préparation de la documentation et présentation »).
État Git initial : `main` = `origin/main` = `8dc9cb6` (phase 8 commitée et poussée), working tree propre.

## 1. Documents créés et modifiés

| Document | Statut | Contenu |
| --- | --- | --- |
| `docs/manuel-utilisateur.md` | **créé** | 18 sections pour le joueur : installation, menu, configuration, coups, coups spéciaux, statut, pause, abandon, résultats, hors ligne, dépannage ; 10 captures réelles |
| `docs/documentation-technique.md` | **créé** | Sections A à I : présentation, architecture (fichiers et fonctions), règles, IA (Worker, UCI, niveaux, 5 s, erreurs), interface, hors ligne, tests (5 suites), limites, conclusion |
| `docs/presentation-orale.md` | **créé** | 12 parties sur 13 minutes (affichage, texte oral, durée), scénario de démonstration minuté avec plan B, check-list avant le jour J |
| `docs/questions-jury.md` | **créé** | 36 questions et réponses (dont 5 difficiles ★), avec renvoi au code ou au document qui les justifie |
| `docs/rapport-phase-9.md` | **créé** | Ce rapport |
| `docs/captures/phase-9-1-abandon.png` | **créé** | Boîte d'abandon de l'interface finale, en mode normal (voir §3) |
| `README.md` | **modifié** | Restructuré : fonctionnalités, technologies, prérequis, lancement, hors ligne, tableau des tests avec résultats, structure, liens vers toute la documentation, licences |

Aucun fichier de code de l'application n'a été modifié. Ne sont pas modifiés non plus : `docs/architecture.md`,
le cahier des charges et les documents de `docs/reference/`, les tests, `package-lock.json`, `.gitignore`.

## 2. Vérifications effectuées

| Vérification | Méthode | Résultat |
| --- | --- | --- |
| Chemins de fichiers cités dans les 5 documents | Extraction automatique et test d'existence | Tous existent (sauf ce rapport au moment du contrôle, créé ensuite) |
| Fonctions, classes et constantes citées | Recherche par mot entier dans `js/` | Les 55 noms existent |
| Valeurs documentées (niveaux, délais) | Lecture de `config.js`, `robot.js`, `engine.js` | Conformes : 0/300, 6/1000, 20/3000 ; 4300, 4800, 150, 1500 et 15 000 ms |
| Libellés de l'interface cités dans le manuel | Recherche dans `index.html`, `js/`, `lancer.bat` | Les 36 libellés existent |
| Nombre de tests unitaires par fichier | Exécution de chaque fichier | 4 + 8 + 12 + 52 + 45 + 16 + 18 + 22 = 177, comme le rapport de phase 8 |
| Résultats des tests cités | Comparaison entre les documents et le rapport de phase 8 | 177/177, 191/191, 86/86, 14/14, 17/17 et 485 au total : identiques partout |
| Scénario navigateur avant la rédaction | `navigation.mjs` relancé (pour produire des captures à jour) | 191/191 |
| Images du manuel | Test d'existence des 10 fichiers référencés | Toutes présentes |
| Formulations périmées (« pas encore disponible », « phase 7 », Firefox annoncé) | Recherche dans les documents | Aucune restante |
| Fonctionnalités hors périmètre | Relecture | Aucune annoncée (multijoueur, comptes, sauvegarde explicitement exclus) |

## 3. Incohérences corrigées

1. **README** : il annonçait « Chrome, Edge, Firefox » comme navigateurs pris en charge, alors que seul Chrome a été
   testé. Remplacé par « testé avec Google Chrome ; Edge, Firefox et mobiles non testés ». Il indiquait aussi encore
   « État actuel : phase 7 » : remplacé par une présentation finale.
2. **Capture de la boîte d'abandon** : la seule capture archivée en format bureau (`phase-2-5-abandon.png`) montrait
   l'emplacement provisoire de l'échiquier de la phase 2. Celle produite par le scénario de test affichait
   « robot désactivé (mode test) ». Une capture propre a été prise en **mode normal** (sans `?test`) :
   `phase-9-1-abandon.png`, avec le statut « À votre tour ». Cette prise a aussi confirmé que l'accès de test
   `window.chessbotTest` n'existe pas en utilisation normale (`undefined`).

## 4. Observations sur le code (non corrigées)

Conformément à la consigne de ne pas modifier le code pendant cette phase, deux points mineurs sont seulement documentés
(documentation technique, §H) :
- `MAX_THINK_TIME_MS` (`js/config.js`) est défini mais jamais utilisé : la limite réelle est portée par
  `ENGINE_STOP_AFTER_MS`, `ENGINE_GIVE_UP_AFTER_MS` et le délai global du robot ;
- `getCurrentScreen()` (`js/ui/screens.js`) est exporté mais jamais appelé.

Les supprimer est sans risque, mais c'est un changement de code : à décider par toi.

## 5. Points restant à préparer manuellement

- [ ] **Diapositives** : aucun support n'a été produit ; `docs/presentation-orale.md` donne le contenu et l'ordre.
- [ ] **Double-clic réel sur `lancer.bat`** sur le PC de démonstration (jamais fait de manière automatisée).
- [ ] **Coupure réelle d'Internet** (Wi-Fi ou câble), puis recharger et jouer : le test automatisé bloque Internet dans
  le navigateur seulement.
- [ ] **Répétition chronométrée** de la présentation et de la démonstration (le robot ne joue pas toujours les mêmes coups).
- [ ] Copier le projet dans un dossier Windows (ex. `C:\ChessBot`) et vérifier que Node.js est installé sur le PC.
- [ ] Relire `docs/questions-jury.md` et s'assurer de pouvoir expliquer chaque réponse avec ses propres mots.
- [ ] Facultatif : compléter `docs/reference/ChessBotJournalDeBord.docx` à partir des résumés « journal de bord » des
  rapports 1 à 8 (le document original n'a pas été modifié).

## 6. État final du projet

- Application : toutes les exigences F01–F27 réalisées et testées ; aucune modification de code dans cette phase.
- Tests (phase 8, inchangés) : 485 vérifications réussies sur 5 suites.
- Documentation disponible :
  - pour le joueur : `docs/manuel-utilisateur.md` ;
  - pour comprendre le code : `docs/documentation-technique.md` (synthèse) et `docs/architecture.md` (détail) ;
  - pour l'historique du projet : `docs/rapport-phase-1.md` à `rapport-phase-9.md` et `docs/calibration-niveaux.md` ;
  - pour l'oral : `docs/presentation-orale.md` et `docs/questions-jury.md`.
- Git : branche `main`, basée sur `8dc9cb6` ; modifications **non commitées** (README modifié, 5 documents et 1 capture
  créés). Aucun commit, aucun push.
