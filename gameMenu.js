// Native dialog provides focus trapping and leaves ordinary links usable without JS.
const launchDialog = document.getElementById('game-launch');
if (launchDialog && typeof launchDialog.showModal === 'function') {
    const panel = launchDialog.querySelector('.launch-panel');
    const art = launchDialog.querySelector('.launch-art');
    const image = art.querySelector('img');
    const shade = launchDialog.querySelector('.launch-shade');
    const back = panel.querySelector('.launch-back');
    const fields = Object.fromEntries(['title', 'type', 'curve', 'players', 'players-row', 'play']
        .map((key) => [key, document.getElementById('launch-' + key)]));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let source = null, motion = [], closing = false;

    function animate(opening) {
        const [{ left, top, width, height }, box, stage] = [
            source.getBoundingClientRect(), panel.getBoundingClientRect(), launchDialog.getBoundingClientRect()
        ];
        if (!stage.width || !stage.height || !box.width || !box.height || !width || !height) return [];
        const x = left - stage.left, y = top - stage.top;
        const fromArt = {
            transform: 'translate(' + x + 'px,' + y + 'px) scale(' + width / stage.width + ',' + height / stage.height + ')',
            opacity: 1
        };
        const fromPanel = {
            transform: 'translate(' + (left + width / 2 - box.left - box.width / 2) + 'px,' +
                (top + height / 2 - box.top - box.height / 2) + 'px) scale(' +
                Math.min(0.82, width / box.width) + ',' + Math.min(0.82, height / box.height) + ')',
            opacity: 0
        };
        const time = { duration: 430, fill: 'both', easing: opening ? 'cubic-bezier(.19,.8,.24,1)' : 'cubic-bezier(.48,0,.54,1)' };
        const run = (element, from, to) => element.animate(opening ? [from, to] : [to, from], time);
        return [
            run(art, fromArt, { transform: 'none', opacity: 0.48 }),
            run(shade, { opacity: 0 }, { opacity: 1 }),
            run(panel, fromPanel, { transform: 'none', opacity: 1 })
        ];
    }

    function closePreview() {
        if (!launchDialog.open || closing) return;
        if (reduced.matches || !motion.length) {
            launchDialog.close();
            return;
        }
        closing = true;
        // If Back is tapped mid-open, retrace the current path without a jump.
        if (motion.some((a) => a.playState === 'running' || a.pending)) {
            motion.forEach((a) => a.reverse());
        } else {
            motion.forEach((a) => a.cancel());
            motion = animate(false);
        }
        Promise.allSettled(motion.map((a) => a.finished)).then(() => {
            if (closing && launchDialog.open) launchDialog.close();
        });
    }

    document.querySelectorAll('.game-card[data-game-type]').forEach((card) => {
        card.setAttribute('aria-haspopup', 'dialog');
        card.setAttribute('aria-controls', launchDialog.id);
        card.addEventListener('click', (event) => {
            event.preventDefault();
            if (launchDialog.open) return;
            source = card;
            const { gameType, learningCurve, players } = card.dataset;
            const logo = card.querySelector('img');
            fields.title.textContent = logo.alt;
            fields.type.textContent = gameType;
            fields.curve.textContent = learningCurve;
            fields.players.textContent = players || '';
            fields['players-row'].hidden = !players;
            fields.play.href = card.href;
            image.src = logo.currentSrc || logo.src;
            launchDialog.showModal();
            if (!reduced.matches && typeof art.animate === 'function') motion = animate(true);
        });
    });
    back.addEventListener('click', closePreview);
    launchDialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        closePreview();
    });
    let downOutside = false;
    launchDialog.addEventListener('pointerdown', (event) => {
        downOutside = !panel.contains(event.target);
    });
    launchDialog.addEventListener('click', (event) => {
        if (downOutside && !panel.contains(event.target)) closePreview();
        downOutside = false;
    });
    launchDialog.addEventListener('close', () => {
        motion.forEach((a) => a.cancel());
        motion = [];
        closing = false;
        downOutside = false;
        source?.focus({ preventScroll: true });
        source = null;
    });
    fields.play.addEventListener('click', (event) => {
        if (closing) {
            event.preventDefault();
            return;
        }
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) launchDialog.close();
    });
}

document.querySelectorAll('button.game-card[aria-controls]').forEach((card) => {
    const dialog = document.getElementById(card.getAttribute('aria-controls'));
    if (!dialog || typeof dialog.showModal !== 'function') return;
    card.addEventListener('click', () => dialog.showModal());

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
        if (startedOnBackdrop && event.target === dialog && isOutside(event)) dialog.close();
        startedOnBackdrop = false;
    });
});
