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
import { renderBoard, renderPieces } from './ui/board.js';
import { getInitialPieces } from './game/position.js';
import { checkRules, checkEngine } from './diagnostics.js';

const configForm = document.getElementById('config-form');
const abandonDialog = document.getElementById('dialog-abandon');
const boardElement = document.getElementById('board');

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
 * Démarre l'écran Partie avec les paramètres enregistrés : échiquier orienté
 * selon la couleur du joueur, pièces en position initiale.
 * Les coups (phase 4) et le robot (phase 6) seront branchés ici.
 */
function startGame() {
    const settings = getSettings();
    renderGameHeader(settings);
    renderBoard(boardElement, settings.playerColor);
    renderPieces(boardElement, getInitialPieces());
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
    onClick('btn-restart', startGame);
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

function init() {
    document.getElementById('app-version').textContent = APP_VERSION;
    bindEvents();
    showScreen('menu');
    runDiagnostics();
}

init();
