// Keep the game URLs usable as ordinary links if JavaScript or dialog support is unavailable.
const launchDialog = document.getElementById('game-launch');
if (launchDialog && typeof launchDialog.showModal === 'function') {
    const fields = Object.fromEntries(['title', 'type', 'curve', 'players', 'players-row', 'play']
        .map((key) => [key, document.getElementById('launch-' + key)]));
    document.querySelectorAll('.game-card[data-game-type]').forEach((card) => {
        card.setAttribute('aria-haspopup', 'dialog');
        card.setAttribute('aria-controls', launchDialog.id);
        card.addEventListener('click', (event) => {
            event.preventDefault();
            const { gameType, learningCurve, players } = card.dataset;
            fields.title.textContent = card.querySelector('img').alt;
            fields.type.textContent = gameType;
            fields.curve.textContent = learningCurve;
            fields.players.textContent = players || '';
            fields['players-row'].hidden = !players;
            fields.play.href = card.href;
            if (!launchDialog.open) launchDialog.showModal();
        });
    });
}

const dialogs = new Set();
document.querySelectorAll('button.game-card[aria-controls]').forEach((card) => {
    const dialog = document.getElementById(card.getAttribute('aria-controls'));
    if (!dialog || typeof dialog.showModal !== 'function') return;
    card.addEventListener('click', () => dialog.showModal());
    dialogs.add(dialog);
});
if (launchDialog) dialogs.add(launchDialog);

dialogs.forEach((dialog) => {
    // Only dismiss a backdrop click when both ends of the gesture are outside.
    let startedOnBackdrop = false;
    const isOutside = (event) => {
        const bounds = dialog.getBoundingClientRect();
        return event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom;
    };
    dialog.addEventListener('pointerdown', (event) => {
        startedOnBackdrop = event.target === dialog && isOutside(event);
    });
    dialog.addEventListener('click', (event) => {
        if (startedOnBackdrop && event.target === dialog && isOutside(event)) {
            dialog.close();
        }
        startedOnBackdrop = false;
    });
});
