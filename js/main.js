/**
 * Point d'entrée de ChessBot : relie les boutons des écrans à la navigation et à l'état.
 *
 * Parcours (phase 2) :
 *   Menu ──Nouvelle partie──► Configuration ──Commencer──► Partie ──Abandonner (confirmé)──► Fin
 *     │                          │ Retour                                                 │
 *     └──Quitter──► Au revoir    └──► Menu        Fin ──Recommencer──► Partie / ──Menu principal──► Menu
 */
import { APP_VERSION } from './config.js';
import { getSettings, setSettings } from './state.js';
import { createAbandonResult } from './game/result.js';
import { showScreen } from './ui/screens.js';
import { fillConfigForm, readConfigForm, renderGameHeader, renderResult } from './ui/views.js';
import { renderBoard } from './ui/board.js';
import { createBoardController } from './ui/boardController.js';
import { renderGamePanels } from './ui/panels.js';
import { ChessGame } from './game/game.js';
import { checkRules, checkEngine } from './diagnostics.js';

const configForm = document.getElementById('config-form');
const abandonDialog = document.getElementById('dialog-abandon');
const boardElement = document.getElementById('board');
const boardController = createBoardController({
    board: boardElement,
    promotionDialog: document.getElementById('dialog-promotion'),
    onUpdate: renderGamePanels, // historique, captures, avantage matériel, statut
});

/** Associe une action au clic sur l'élément d'identifiant donné. */
function onClick(id, action) {
    document.getElementById(id).addEventListener('click', action);
}

/** Ouvre la configuration en présélectionnant les derniers choix. */
function openConfig() {
    fillConfigForm(configForm, getSettings());
    showScreen('config');
}

/**
 * Démarre une partie avec les paramètres enregistrés : nouvelle partie Chess.js,
 * échiquier orienté selon la couleur du joueur, pièces affichées depuis Chess.js.
 * Le robot (phase 6) sera branché ici.
 * @param {string} [fen] position de départ (uniquement pour les tests), sinon position initiale
 */
function startGame(fen) {
    const settings = getSettings();
    renderGameHeader(settings);
    renderBoard(boardElement, settings.playerColor);
    boardController.start(new ChessGame({ playerColor: settings.playerColor, fen }));
    showScreen('game');
}

function bindEvents() {
    // Menu principal
    onClick('btn-new-game', openConfig);
    onClick('btn-quit', () => showScreen('quit'));

    // Écran « Au revoir »
    onClick('btn-quit-back', () => showScreen('menu'));

    // Configuration : « Commencer » est le bouton d'envoi du formulaire
    onClick('btn-config-back', () => showScreen('menu'));
    configForm.addEventListener('submit', (event) => {
        event.preventDefault();
        setSettings(readConfigForm(configForm));
        startGame();
    });

    // Partie : confirmation d'abandon (dialogue natif <dialog>, Échap = Annuler)
    onClick('btn-abandon', () => abandonDialog.showModal());
    onClick('btn-abandon-cancel', () => abandonDialog.close());
    onClick('btn-abandon-confirm', () => {
        abandonDialog.close();
        renderResult(createAbandonResult(getSettings()));
        showScreen('end');
    });

    // Fin de partie
    onClick('btn-restart', () => startGame());
    onClick('btn-end-menu', () => showScreen('menu'));
}

/**
 * Vérifications des bibliothèques (phase 1), désormais affichées uniquement dans
 * la console afin que le menu corresponde exactement à la maquette.
 */
async function runDiagnostics() {
    try {
        console.info(`[ChessBot] ${checkRules()}`);
        console.info(`[ChessBot] ${await checkEngine()}`);
    } catch (error) {
        console.error(`[ChessBot] Échec de la vérification au démarrage : ${error.message}`);
    }
}

/**
 * Accès réservé aux tests automatisés, activé uniquement avec l'adresse « ?test ».
 * Sans robot (phase 6), il permet de jouer les coups de l'adversaire et de partir
 * d'une position précise (roque, prise en passant, promotion…). Inactif en utilisation normale.
 */
function exposeTestHooks() {
    if (!new URLSearchParams(window.location.search).has('test')) {
        return;
    }
    window.chessbotTest = {
        startFromFen: (fen) => startGame(fen),
        playOpponentMove: (move) => boardController.playOpponentMove(move),
        fen: () => boardController.getGame()?.chess.fen(),
    };
}

function init() {
    document.getElementById('app-version').textContent = APP_VERSION;
    bindEvents();
    exposeTestHooks();
    showScreen('menu');
    runDiagnostics();
}

init();
