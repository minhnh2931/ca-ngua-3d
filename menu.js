// Lobby and dialogs: segmented controls over the selects, closing, and the rules button.
const $ = (id) => document.getElementById(id);

/** The lobby can only be closed when there is a game behind it to return to. */
export function openLobby(canClose) {
  $('lobby-close').hidden = !canClose;
  if (!$('lobby').open) $('lobby').showModal();
}

export function createMenu(hasGame) {
  // the selects stay the source of truth, the buttons only show and set them
  for (const select of document.querySelectorAll('select.seg')) {
    const group = document.createElement('div');
    group.className = 'segmented';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', select.labels[0].textContent);
    const paint = () => [...group.children].forEach((button, i) => {
      button.setAttribute('aria-pressed', i === select.selectedIndex);
      button.disabled = select.disabled;
    });
    for (const option of select.options) {
      group.append(Object.assign(document.createElement('button'), {
        type: 'button',
        textContent: option.textContent,
        onclick: () => {
          if (select.value === option.value) return;
          select.value = option.value;
          select.dispatchEvent(new Event('change'));
          paint();
        },
      }));
    }
    new MutationObserver(paint).observe(select, { attributes: true, attributeFilter: ['disabled'] });
    select.hidden = true;
    select.after(group);
    paint();
  }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelectorAll('[data-close]').forEach((button) => { button.onclick = () => dialog.close(); });
    // a click on the darkened table closes it, the lobby excepted
    if (dialog.id !== 'lobby') dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  }
  // a mouse or finger tap leaves no focus behind (nor for a dialog to hand back), so space still throws;
  // the keyboard keeps its place (detail is 0 there)
  document.addEventListener('click', (e) => { if (e.detail) e.target.closest('button')?.blur(); }, true);
  $('lobby').addEventListener('cancel', (e) => { if (!hasGame()) e.preventDefault(); });
  $('open-lobby').onclick = () => openLobby(hasGame());
  $('open-rules').onclick = () => $('rules').showModal();
}
