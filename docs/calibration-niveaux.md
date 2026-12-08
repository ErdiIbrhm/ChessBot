# Calibration des niveaux — résultats mesurés

Moteur : **Stockfish 19 Lite WASM** (fichier embarqué `vendor/stockfish/`), lancé dans Node par
`tools/stockfish-node.cjs`, avec exactement les réglages de l'application (`js/config.js`).
Script : `tools/calibrate-levels.mjs`.

> **Origine des résultats.** La calibration complète a été lancée le 30.11.2026 et interrompue par une coupure
> de courant pendant la dernière partie. Son journal se trouvait dans un dossier temporaire effacé au redémarrage.
> Les résultats **A** et les trois premières parties de **C** ont été récupérés de la sortie affichée pendant la
> session. Les résultats **B** et la 4e partie de **C** ont été mesurés à nouveau le 08.12.2026 avec les options
> partielles du script (`--times`, `--game=hard-medium:black`), sans relancer le reste.

## Réglages testés

| Niveau | Skill Level | Temps de recherche |
| --- | --- | --- |
| Facile | 0 | 300 ms |
| Moyen | 6 | 1000 ms |
| Difficile | 20 | 3000 ms |

## A. Positions tactiques — bon coup trouvé sur 5 essais (30.11.2026)

| Position | Facile | Moyen | Difficile |
| --- | --- | --- | --- |
| Mat du couloir (Blancs) | 5 | 5 | 5 |
| Mat du couloir (Noirs) | 5 | 5 | 5 |
| Mat avec la dame | 5 | 5 | 5 |
| Mat du berger | 5 | 5 | 5 |
| Dame gratuite (tour) | 4 | 5 | 5 |
| Dame gratuite (Noirs) | 5 | 5 | 5 |
| Cavalier gratuit (fou) | 0 | 2 | 5 |
| Tour gratuite (roi) | 5 | 5 | 5 |
| **Total (sur 40)** | **34** | **37** | **40** |

Chaque position a au moins une solution, vérifiée avec Chess.js avant le lancement.

## B. Temps de réponse — 1 essai par position et par niveau, 8 mesures (08.12.2026)

| Niveau | min | moyenne | max |
| --- | --- | --- | --- |
| Facile | 9 ms | 264 ms | 303 ms |
| Moyen | 17 ms | 880 ms | 1008 ms |
| Difficile | 19 ms | 1511 ms | 3001 ms |

Les minima très bas correspondent aux positions où Stockfish est certain de son coup (mat trouvé, coup forcé) et
s'arrête avant le temps demandé. Le maximum mesuré (3001 ms) reste loin de la limite de 5 s.

## C. Mini-matchs — couleurs alternées, limite 120 demi-coups

| Partie | Résultat | Date |
| --- | --- | --- |
| Moyen (Blancs) – Facile | Moyen gagne | 30.11.2026 (récupéré) |
| Moyen (Noirs) – Facile | Moyen gagne | 30.11.2026 (récupéré) |
| Difficile (Blancs) – Moyen | Difficile gagne | 30.11.2026 (récupéré) |
| Difficile (Noirs) – Moyen | Difficile gagne par mat en 60 demi-coups | 08.12.2026 (relancé) |

| Rencontre | Victoires du plus fort | Victoires du plus faible | Nulles |
| --- | --- | --- | --- |
| Moyen – Facile | 2 | 0 | 0 |
| Difficile – Moyen | 2 | 0 | 0 |

La raison et la durée des trois premières parties n'ont pas été conservées (seul le vainqueur était affiché à l'époque).

## Conclusion et limites

- **Les trois niveaux sont différenciés et ordonnés** : Difficile > Moyen > Facile en partie (4 victoires sur 4
  pour le niveau supérieur) ; Facile et Moyen manquent des gains de matériel que Difficile trouve toujours ; les temps
  de réponse sont croissants et toujours sous 5 s.
- **Limites statistiques** : 2 parties par paire ne permettent pas de mesurer un écart précis (une estimation en Elo
  demanderait des dizaines de parties). Elles montrent seulement que l'ordre des niveaux est respecté.
- Les positions tactiques sont des coups uniques et évidents : même Facile en trouve la plupart (34/40).
  `Skill Level 0` est le minimum proposé par Stockfish ; Facile reste donc un adversaire qui saisit souvent les pièces
  laissées en prise. Rendre Facile encore plus faible demanderait d'ajouter des coups volontairement mauvais en dehors
  de Stockfish, ce qui n'a pas été fait.
