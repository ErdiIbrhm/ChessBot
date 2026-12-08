/**
 * Tests de l'état de configuration (js/state.js) et du résultat d'abandon (js/game/result.js).
 * (Les autres fins de partie sont testées dans tests/result.test.js.)
 * Ces modules ne dépendent pas du DOM : ils sont testés directement avec Node.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getSettings, setSettings, resetSettings, describeSettings } from '../js/state.js';
import { createResult, describeLevel } from '../js/game/result.js';
import { ChessGame } from '../js/game/game.js';

/** Partie dans laquelle le joueur abandonne aussitôt. */
function resignedGame(playerColor) {
    const game = new ChessGame({ playerColor });
    game.resign();
    return game;
}

beforeEach(() => resetSettings());

test('paramètres par défaut : Blancs, Moyen (comme la maquette)', () => {
    assert.deepEqual(getSettings(), { playerColor: 'w', difficulty: 'medium' });
});

test('les 6 combinaisons couleur × difficulté sont acceptées', () => {
    for (const playerColor of ['w', 'b']) {
        for (const difficulty of ['easy', 'medium', 'hard']) {
            assert.deepEqual(setSettings({ playerColor, difficulty }), { playerColor, difficulty });
        }
    }
});

test('une valeur inconnue est refusée et l\'état précédent est conservé', () => {
    setSettings({ playerColor: 'b', difficulty: 'hard' });
    assert.throws(() => setSettings({ playerColor: 'rouge', difficulty: 'easy' }), /Couleur inconnue/);
    assert.throws(() => setSettings({ playerColor: 'w', difficulty: 'expert' }), /Difficulté inconnue/);
    assert.throws(() => setSettings({ playerColor: null, difficulty: null }));
    assert.deepEqual(getSettings(), { playerColor: 'b', difficulty: 'hard' });
});

test('getSettings renvoie une copie (l\'état ne peut pas être modifié de l\'extérieur)', () => {
    const copy = getSettings();
    copy.playerColor = 'b';
    assert.equal(getSettings().playerColor, 'w');
});

test('texte de la pastille de l\'écran Partie', () => {
    assert.equal(describeSettings({ playerColor: 'w', difficulty: 'medium' }), 'Vous : Blancs · Niveau : Moyen');
    assert.equal(describeSettings({ playerColor: 'b', difficulty: 'easy' }), 'Vous : Noirs · Niveau : Facile');
});

test('abandon avec les Blancs : défaite, résultat 0 – 1', () => {
    assert.deepEqual(createResult(resignedGame('w'), { playerColor: 'w', difficulty: 'medium' }), {
        outcome: 'defeat',
        reasonCode: 'resignation',
        reason: 'Abandon du joueur',
        winnerLine: 'Le robot a gagné',
        score: '0 – 1',
        levelLine: 'Moyen · vous jouiez les Blancs',
    });
});

test('abandon avec les Noirs : défaite, résultat 1 – 0', () => {
    const result = createResult(resignedGame('b'), { playerColor: 'b', difficulty: 'hard' });
    assert.equal(result.outcome, 'defeat');
    assert.equal(result.score, '1 – 0');
    assert.equal(result.levelLine, 'Difficile · vous jouiez les Noirs');
});

test('ligne « Niveau » de l\'écran de fin', () => {
    assert.equal(describeLevel({ playerColor: 'w', difficulty: 'easy' }), 'Facile · vous jouiez les Blancs');
});
