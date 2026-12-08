# ChessBot — Manuel utilisateur

Version 1.0 · Ce manuel s'adresse aux joueurs. Aucune connaissance en informatique ou en programmation n'est nécessaire.

---

## 1. Présentation de ChessBot

ChessBot est un jeu d'échecs dans lequel vous affrontez un **robot**. Le robot est un vrai programme d'échecs
(Stockfish), intégré à l'application. Vous choisissez votre couleur et le niveau du robot, puis vous jouez une partie
complète avec toutes les règles officielles.

ChessBot fonctionne dans votre navigateur Internet, mais **sans connexion Internet** : tout est installé sur votre
ordinateur.

## 2. Configuration minimale requise

- Un ordinateur sous **Windows** (testé sous Windows 11).
- Un **navigateur moderne** : Google Chrome (testé) ou Microsoft Edge.
- **Node.js** installé (gratuit, sur nodejs.org ; testé avec la version 22). Il sert seulement à faire fonctionner le
  petit serveur local qui affiche ChessBot dans le navigateur.
- Une souris (ou un pavé tactile). Le clavier peut aussi être utilisé sur l'échiquier (voir §8).
- Écran conseillé : 1280 × 720 ou plus. L'interface s'adapte aussi aux écrans plus petits.

## 3. Installation et lancement sous Windows

**Installation** : copiez le dossier `ChessBot` à l'endroit de votre choix (par exemple `C:\ChessBot`). Il n'y a rien
d'autre à installer que Node.js.

**Lancement** :
1. Ouvrez le dossier `ChessBot`.
2. Double-cliquez sur **`lancer.bat`**.
3. Une fenêtre noire s'ouvre (c'est le serveur local) et votre navigateur affiche ChessBot à l'adresse
   `http://localhost:8080`.
4. **Laissez la fenêtre noire ouverte** pendant que vous jouez.

**Arrêt** : fermez l'onglet du navigateur, puis la fenêtre noire.

> Pourquoi ne pas ouvrir directement le fichier `index.html` ? Les navigateurs bloquent alors une partie de
> l'application (notamment le robot). `lancer.bat` démarre le serveur local qui évite ce blocage.

## 4. Le menu principal

![Menu principal](captures/phase-2-1-menu.png)

Le menu propose deux boutons :
- **Nouvelle partie** : ouvre l'écran de configuration ;
- **Quitter** : affiche un message de fin. Un navigateur n'autorise pas une page à fermer elle-même son onglet : il
  suffit de fermer l'onglet, puis la fenêtre noire du serveur. Le bouton **Retour au menu** permet de revenir au menu.

La mention « Fonctionne hors ligne · version 1.0 » rappelle que ChessBot n'a pas besoin d'Internet.

## 5. Création d'une nouvelle partie

![Écran de configuration](captures/phase-2-2-configuration.png)

Après **Nouvelle partie**, choisissez votre couleur et le niveau du robot, puis cliquez sur **Commencer**.
Le bouton **Retour** revient au menu **sans enregistrer** les choix en cours.

Le choix sélectionné est encadré en or. Par défaut : **Blancs** et **Moyen**. ChessBot retient vos derniers choix pour
la partie suivante.

## 6. Choix de la couleur

- **Blancs** : vous commencez la partie. Vos pièces sont en bas de l'échiquier.
- **Noirs** : le robot (avec les Blancs) joue **automatiquement le premier coup**. L'échiquier est retourné : vos
  pièces noires sont en bas.

## 7. Choix du niveau de difficulté

| Niveau | Description affichée | Comportement du robot |
| --- | --- | --- |
| **Facile** | Réflexion légère | Réfléchit environ 0,3 seconde et choisit volontairement des coups moins bons |
| **Moyen** | Réflexion moyenne | Réfléchit environ 1 seconde, avec des imprécisions |
| **Difficile** | Réflexion profonde | Réfléchit environ 3 secondes, à pleine force |

Le niveau reste le même pendant toute la partie. Le robot ne réfléchit jamais plus de 5 secondes par coup.

> Même en Facile, le robot profite souvent des pièces laissées sans protection : protégez vos pièces !

## 8. Déplacements des pièces

**À la souris** :
1. Cliquez sur une de vos pièces : sa case devient jaune.
2. Cliquez sur une case de destination proposée : la pièce se déplace.

- Cliquer à nouveau sur la même pièce la désélectionne.
- Cliquer sur une autre de vos pièces change la sélection.
- Cliquer sur une case non autorisée annule la sélection : aucun coup illégal n'est possible.

**Au clavier** : cliquez une fois sur l'échiquier (ou atteignez-le avec la touche Tab), déplacez-vous avec les
**flèches**, puis appuyez sur **Entrée** ou **Espace** pour sélectionner une pièce puis sa destination.

**Coups spéciaux** (toutes les règles officielles sont appliquées automatiquement) :
- **Roque** : sélectionnez le roi et cliquez sur la case d'arrivée du roi (deux cases à côté) ; la tour se déplace seule.
- **Prise en passant** : proposée automatiquement quand elle est permise (juste après l'avance de deux cases d'un pion adverse).
- **Promotion** : quand un pion atteint la dernière rangée, une fenêtre vous demande de choisir **Dame, Tour, Fou ou
  Cavalier**. « Annuler le coup » (ou la touche Échap) annule le déplacement : le pion reste sélectionné.

![Choix de la promotion](captures/phase-4-4-promotion.png)

## 9. Coups possibles et captures

![Coups possibles et capture possible](captures/phase-4-2-capture-possible.png)

Quand une pièce est sélectionnée :
- un **point vert** indique une case où elle peut aller ;
- un **anneau rouge** indique une pièce adverse qu'elle peut prendre.

Le **dernier coup joué** (par vous ou par le robot) est surligné en jaune clair : case de départ et case d'arrivée.
Quand un roi est **en échec**, sa case est entourée d'un halo rouge.

Les lettres a à h et les chiffres 1 à 8 sur le bord de l'échiquier sont les coordonnées des cases.

## 10. Historique des coups et pièces capturées

![Historique et pièces capturées en fin de partie](captures/phase-5-1-partie-opera.png)

**Historique** (à droite) : chaque ligne correspond à un tour, avec le numéro, le coup des Blancs puis celui des Noirs.
Les coups sont écrits en notation française : la lettre de la pièce, la case de départ puis la case d'arrivée.

| Lettre | Pièce | Exemple |
| --- | --- | --- |
| (aucune) | pion | `e2-e4` |
| C | cavalier | `Cg1-f3` |
| F | fou | `Ff1-c4` |
| T | tour | `Ta1-a5` |
| D | dame | `Dd1-e2` |
| R | roi | `Re1-f1` |

`x` signale une prise (`e4xd5`), `+` un échec, `#` un échec et mat, `O-O` / `O-O-O` le petit / grand roque,
`=D` une promotion (en dame ici) et `e.p.` une prise en passant. Dans une longue partie, l'historique défile : le
dernier coup reste visible.

**Pièces capturées** (à gauche) : « Capturées par le robot » et « Capturées par le joueur ». En dessous, l'**avantage
matériel** additionne la valeur des pièces prises (pion 1, cavalier 3, fou 3, tour 5, dame 9) : « +3 » signifie que ce
camp a pris 3 points de plus que l'autre. C'est un simple décompte, pas une évaluation de la partie.

## 11. Statut du joueur et du robot

La barre sous l'échiquier indique toujours la situation :

| Statut | Signification |
| --- | --- |
| ● vert **À votre tour** | Vous pouvez jouer |
| ● or **Le robot réfléchit…** | Le robot calcule son coup (le voyant clignote). Vous ne pouvez pas jouer pendant ce temps |
| ● rouge **Échec ! À votre tour** | Votre roi est attaqué : seuls les coups qui le protègent sont possibles |
| **Partie en pause** | Voir §12 |
| **Échec et mat — …** / **Partie terminée : …** | La partie est finie (voir §14) |

![Le robot réfléchit](captures/phase-6-1-robot-reflechit.png)

## 12. Pause et reprise

![Partie en pause](captures/phase-7-1-pause.png)

- Cliquez sur **Pause** (en haut à droite). L'échiquier est voilé, « Partie en pause » s'affiche et aucun coup n'est
  possible, ni pour vous ni pour le robot.
- Cliquez sur **Reprendre** (dans l'en-tête ou au centre de l'échiquier) : la partie continue exactement là où elle en
  était.

Si le robot réfléchissait au moment de la pause, il recommence sa réflexion à la reprise.

## 13. Abandon d'une partie

![Confirmation d'abandon](captures/phase-9-1-abandon.png)

Cliquez sur **Abandonner**. ChessBot demande une confirmation :
- **Annuler** (ou la touche Échap) : la partie continue ;
- **Abandonner** : la partie est perdue et l'écran de résultat s'affiche.

## 14. Fin de partie et résultats

La partie se termine par :
- **échec et mat** (victoire ou défaite) ;
- **pat** (le joueur au trait n'a aucun coup possible sans être en échec) : match nul ;
- **matériel insuffisant** (plus assez de pièces pour faire mat) : match nul ;
- **répétition** de la même position trois fois : match nul ;
- **règle des 50 coups** (50 coups de chaque camp sans prise ni coup de pion) : match nul ;
- **abandon** : défaite.

Après un mat ou une nulle, la position finale reste visible environ une seconde et demie, puis l'écran de résultat
s'affiche. Pendant ce temps, les boutons Pause et Abandonner sont désactivés.

| | |
| --- | --- |
| ![Victoire](captures/phase-7-4-victoire.png) | ![Défaite](captures/phase-7-3-defaite-mat.png) |

L'écran de résultat indique **VICTOIRE**, **DÉFAITE** ou **MATCH NUL**, le gagnant, la **raison** de la fin, le
**résultat** officiel (1 – 0 si les Blancs gagnent, 0 – 1 si les Noirs gagnent, ½ – ½ pour une nulle) et votre
niveau et votre couleur.

## 15. Recommencer une partie

Sur l'écran de résultat, **Recommencer** lance aussitôt une nouvelle partie avec **la même couleur et le même niveau**.
Tout repart de zéro : échiquier, historique, pièces capturées.

## 16. Retour au menu principal

Sur l'écran de résultat, **Menu principal** revient au menu. Depuis le menu, **Nouvelle partie** permet de changer de
couleur ou de niveau.

## 17. Fonctionnement hors ligne

ChessBot n'utilise **aucun service Internet** : le robot, les règles du jeu, les images des pièces et la police
d'écriture sont tous dans le dossier `ChessBot`. Une fois Node.js installé, vous pouvez jouer sans aucune connexion.
Les parties ne sont pas enregistrées : fermer ou recharger la page efface la partie en cours.

## 18. Résolution des problèmes courants

| Problème | Solution |
| --- | --- |
| La fenêtre noire affiche « Node.js est introuvable » | Installez Node.js (nodejs.org), puis relancez `lancer.bat` |
| Le navigateur affiche « Impossible d'accéder au site » | La fenêtre noire a été fermée : relancez `lancer.bat`. Si elle s'est fermée tout de suite, un autre programme utilise peut-être déjà le port 8080 : fermez l'autre fenêtre ChessBot ouverte |
| Le navigateur ne s'ouvre pas tout seul | Ouvrez-le et allez à l'adresse `http://localhost:8080` (la fenêtre noire doit rester ouverte) |
| La page reste blanche ou le robot ne joue pas | Vous avez peut-être ouvert `index.html` directement : utilisez `lancer.bat` |
| Le statut indique « moteur indisponible, coup de secours joué » | Le moteur du robot a rencontré un problème ; le robot a joué un coup légal au hasard pour ne pas bloquer la partie. Commencez une nouvelle partie : le moteur est relancé |
| Je n'arrive pas à déplacer une pièce | Vérifiez que le statut indique « À votre tour » (pas « Le robot réfléchit… » ni « Partie en pause ») et que la pièce est de votre couleur. En échec, seuls les coups qui protègent le roi sont possibles |
| La fenêtre de promotion est apparue par erreur | Cliquez sur « Annuler le coup » ou appuyez sur Échap |
| Le bouton Quitter ne ferme pas l'onglet | C'est normal (voir §4) : fermez l'onglet vous-même |
