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
    let source = null, motion = [], closing = false, cycle = 0;
    let downOutside = false;

    function artworkRect() {
        const logo = source.querySelector("img");
        const box = logo.getBoundingClientRect();
        const ratio = (logo.naturalWidth || Number(logo.getAttribute("width")) || box.width) /
            (logo.naturalHeight || Number(logo.getAttribute("height")) || box.height);
        const width = Math.min(box.width, box.height * ratio);
        const height = width / ratio;
        return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height, ratio };
    }

    function animate(opening, startFrames = null, duration = 430) {
        const [{ left, top, width, height }, box, stage] = [
            source.getBoundingClientRect(), panel.getBoundingClientRect(), launchDialog.getBoundingClientRect()
        ];
        if (!stage.width || !stage.height || !box.width || !box.height || !width || !height) return [];
        const thumb = artworkRect();
        const coverWidth = Math.max(stage.width, stage.height * thumb.ratio);
        const coverHeight = coverWidth / thumb.ratio;
        const coverX = (stage.width - coverWidth) / 2;
        const coverY = (stage.height - coverHeight) / 2;
        Object.assign(art.style, { width: coverWidth + "px", height: coverHeight + "px", left: coverX + "px", top: coverY + "px" });
        const x = thumb.left - stage.left - coverX, y = thumb.top - stage.top - coverY;
        const fromArt = {
            transform: "translate(" + x + "px," + y + "px) scale(" + thumb.width / coverWidth + ")",
            opacity: 1
        };
        const fromPanel = {
            transform: 'translate(' + (left + width / 2 - box.left - box.width / 2) + 'px,' +
                (top + height / 2 - box.top - box.height / 2) + 'px) scale(' +
                Math.min(0.82, width / box.width) + ',' + Math.min(0.82, height / box.height) + ')',
            opacity: 0
        };
        const time = { duration, fill: 'both', easing: opening ? 'cubic-bezier(.19,.8,.24,1)' : 'cubic-bezier(.48,0,.54,1)' };
        const run = (element, from, to, index) => element.animate(opening ? [from, to] : [startFrames?.[index] || to, from], time);
        return [
            run(art, fromArt, { transform: 'none', opacity: 0.48 }, 0),
            run(shade, { opacity: 0 }, { opacity: 1 }, 1),
            run(panel, fromPanel, { transform: 'none', opacity: 1 }, 2)
        ];
    }

    function resetPreview() {
        ++cycle;
        [art, shade, panel].forEach((element) => element.getAnimations().forEach((a) => a.cancel()));
        motion = [];
        closing = false;
        downOutside = false;
        source?.classList.remove("launch-source");
        document.body.classList.remove("game-preview-active");
    }

    function finishClose() {
        // Reset synchronously: the native close event is queued and may arrive after a reopen.
        const card = source;
        resetPreview();
        source = null;
        launchDialog.close();
        card?.focus({ preventScroll: true });
    }

    function closePreview() {
        if (!launchDialog.open || closing) return;
        if (reduced.matches || !motion.length) {
            finishClose();
            return;
        }
        closing = true;
        document.body.classList.remove("game-preview-active");
        const currentCycle = cycle;
        // Start at the rendered frame, even if Back was pressed before the opening animation painted.
        const progress = Math.min(430, Math.max(0, Number(motion[0].currentTime ?? 0)));
        const frame = progress < 430 ? [art, shade, panel].map((element) => {
            const style = getComputedStyle(element);
            return { transform: style.transform, opacity: style.opacity };
        }) : null;
        motion.forEach((a) => a.cancel());
        motion = animate(false, frame, Math.max(80, progress));
        const settle = () => {
            if (cycle === currentCycle && closing && launchDialog.open) finishClose();
        };
        // A suspended tab or a same-frame open/close can defer animation events.
        const timer = setTimeout(settle, Math.max(80, progress) + 70);
        Promise.allSettled(motion.map((a) => a.finished)).then(() => {
            clearTimeout(timer);
            settle();
        });
    }

    document.querySelectorAll('.game-card[data-game-type]').forEach((card) => {
        card.setAttribute('aria-haspopup', 'dialog');
        card.setAttribute('aria-controls', launchDialog.id);
        card.addEventListener('click', (event) => {
            event.preventDefault();
            if (launchDialog.open) return;
            resetPreview();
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
            document.body.classList.add('game-preview-active');
            if (!reduced.matches && typeof art.animate === 'function') {
                motion = animate(true);
                if (motion.length) source.classList.add('launch-source');
            } else {
                art.removeAttribute('style');
            }
        });
    });
    launchDialog.addEventListener('close', () => {
        if (!launchDialog.open && source) {
            resetPreview();
            source = null;
        }
    });
    back.addEventListener('click', closePreview);
    launchDialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        closePreview();
    });
    launchDialog.addEventListener('pointerdown', (event) => {
        downOutside = !panel.contains(event.target);
    });
    launchDialog.addEventListener('click', (event) => {
        if (downOutside && !panel.contains(event.target)) closePreview();
        downOutside = false;
    });
    fields.play.addEventListener('click', (event) => {
        if (closing) {
            event.preventDefault();
            return;
        }
        if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) finishClose();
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

// These categories describe how a game can be played and may overlap.
const gameFilter = document.getElementById("game-filter");
if (gameFilter) {
    const items = document.querySelectorAll("#arcade-games > li[data-game-filters]");
    const applyFilter = () => {
        const selected = gameFilter.value;
        for (const item of items) {
            item.hidden = selected !== "all" && !item.dataset.gameFilters.split(/\s+/).includes(selected);
        }
    };
    gameFilter.addEventListener("change", applyFilter);
    window.addEventListener("pageshow", applyFilter);
    applyFilter();
    gameFilter.closest(".catalog-filter").hidden = false;
}
