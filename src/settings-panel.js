// A panel of settings on the right: materials on top, then tabs with choices. Walls and floors each have their own.

const TICK = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>';
const halves = (tints) => `linear-gradient(135deg, ${tints[1]} 50%, ${tints[2]} 50%)`;
/** A round sample of a colour, or of two. */
const sample = ({ tints, color }) => `<i style="background:${tints ? halves(tints) : color}"></i>`;

/** On an upright phone the panel covers the toolbar, so it has these buttons itself. ui.js makes them work. */
const TOOLS = ['undo', 'redo', 'remove'];
const tool = (id) => {
  const { innerHTML, title } = document.getElementById(id);
  return `<button class="mini" data-press="${id}" aria-label="${title}" title="${title}">${innerHTML}</button>`;
};

/** Most choices are one of a list. Where the value is a list itself, any of them can go together, and 'none' stands for none. */
const isChosen = (value, id) => (Array.isArray(value) ? (id === 'none' ? !value.length : value.includes(id)) : value === id);
const has = (finish, key, id) => isChosen(finish[key], id);

/** A row of small round samples with a title, for a choice that comes with another one. */
export function swatches(key, title, list, chosen) {
  const button = ({ id, name, tints }) => `<button data-key="${key}" data-value="${id}" aria-pressed="${id === chosen.id}" aria-label="${name}" title="${name}">${sample({ tints })}</button>`;
  return `<h3>${title}: ${chosen.name}</h3><div class="swatches" role="group" aria-label="${title}">${list.map(button).join('')}</div>`;
}

/** More choices with pictures below the others, with their own key. */
export function pictures(key, title, list, icon, chosen) {
  const button = ({ id, name }) => `<button data-key="${key}" data-value="${id}" aria-pressed="${isChosen(chosen, id)}">${icon(id)}<span>${name}</span></button>`;
  return `<h3>${title}</h3><div class="options pictures" role="group" aria-label="${title}">${list.map(button).join('')}</div>`;
}

/** A few words to choose from. */
export function words(key, title, list, chosen) {
  const button = ({ id, name }) => `<button data-key="${key}" data-value="${id}" aria-pressed="${id === chosen}">${name}</button>`;
  return `<h3>${title}</h3><div class="switch two" role="group" aria-label="${title}">${list.map(button).join('')}</div>`;
}

function choose(finish, key, id) {
  if (!Array.isArray(finish[key])) return id;
  if (id === 'none') return [];
  return has(finish, key, id) ? finish[key].filter((other) => other !== id) : [...finish[key], id].sort();
}

/**
 * panel is the element to fill. tabs are { id, title }, and tabOf(tab, finish) gives { list, icon, more } for one:
 * its choices, a function that draws a picture for each of them, and more HTML to go below.
 * read(id) gives the finish of a wall or floor, and set and tryOut change it. adjust(finish, key, value) works out
 * the new finish after a choice.
 */
export function createSettingsPanel({ panel, title, materials, tabs, tabOf, read, set, tryOut, keep, first, adjust, onClose }) {
  // Going back to a material brings back what you last chose for it.
  const lastChoice = {};
  // Every special finish remembers how much of it you wanted.
  const amounts = {};
  let shown = '';
  let tab = tabs[0].id;
  let shownId = null;
  const finishNow = () => read(shownId);

  const option = (key, { id, name }, picture, finish) => `<button data-key="${key}" data-value="${id}" aria-pressed="${has(finish, key, id)}">${picture}<span>${name}</span></button>`;

  function render(finish) {
    const { list, icon, more = '' } = tabOf(tab, finish);
    let content = `<div class="options ${icon ? 'pictures' : ''}" role="group" aria-label="${tabs.find((t) => t.id === tab).title}">${list.map((o) => option(tab, o, icon ? icon(o.id) : sample(o), finish)).join('')}</div>${more}`;
    if (tab === 'special' && finish.special !== 'none') {
      const percent = Math.round(finish.amount * 100);
      content += `<label class="amount"><span>How much</span><output>${percent}%</output>
        <input type="range" min="5" max="100" step="1" value="${percent}" style="--part:${percent}%"></label>`;
    }
    const chosen = (id) => tabOf(id, finish).list.filter((o) => has(finish, id, o.id)).map(({ name }) => name).join(', ');
    const names = Object.entries(materials);
    panel.innerHTML = `
      <header><h2>${title}</h2>${TOOLS.map(tool).join('')}<button data-close aria-label="Close settings" title="Close (Esc)">${TICK}</button></header>
      <div class="switch ${{ 2: 'two', 5: 'five' }[names.length] ?? ''}" role="group" aria-label="Material">${names.map(([id, { name }]) => option('material', { id, name }, '', finish)).join('')}</div>
      <div class="tabs" role="tablist">${tabs.map((t) => `
        <button role="tab" data-tab="${t.id}" aria-selected="${t.id === tab}">${t.title}<small>${chosen(t.id)}</small></button>`).join('')}</div>
      <div class="content" role="tabpanel">${content}</div>`;
  }

  /** On an upright phone the choices are in rows. Each stays where it was, unless the chosen one is out of sight. */
  function showChosen(places = []) {
    panel.querySelectorAll('.options').forEach((row, i) => showChosenIn(row, places[i] ?? 0));
  }
  function showChosenIn(row, along) {
    const chosen = row.querySelector('[aria-pressed="true"]');
    row.scrollLeft = along;
    if (!chosen || row.scrollWidth <= row.clientWidth) return;
    const [here, there] = [row.getBoundingClientRect(), chosen.getBoundingClientRect()];
    if (there.left < here.left || there.right > here.right) row.scrollLeft += (there.left + there.right - here.left - here.right) / 2;
  }

  // Building takes a moment, so while the slider moves it happens once per frame at most.
  let waiting = 0;
  const showAmount = (percent) => {
    panel.querySelector('.amount output').textContent = `${percent}%`;
    panel.querySelector('.amount input').style.setProperty('--part', `${percent}%`);
  };
  const tryAmount = (input) => {
    cancelAnimationFrame(waiting);
    waiting = 0;
    tryOut(shownId, { ...finishNow(), amount: input.value / 100 });
  };
  panel.addEventListener('input', ({ target }) => {
    if (target.type !== 'range') return;
    showAmount(target.value);
    if (!waiting) waiting = requestAnimationFrame(() => tryAmount(target));
  });
  panel.addEventListener('change', ({ target }) => {
    if (target.type !== 'range') return;
    tryAmount(target);
    amounts[finishNow().special] = finishNow().amount;
    keep();
  });

  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if ('close' in button.dataset) {
      onClose();
      return;
    }
    if (button.dataset.tab) {
      tab = button.dataset.tab;
      render(finishNow());
      showChosen();
      panel.querySelector(`[data-tab="${tab}"]`).focus();
      return;
    }
    const { key, value } = button.dataset;
    const finish = finishNow();
    if (!Array.isArray(finish[key]) && String(finish[key]) === value) return;
    lastChoice[finish.material] = finish;
    if (key === 'material') {
      set(shownId, adjust({ ...(lastChoice[value] ?? first(value)), special: finish.special, amount: finish.amount }, key, value));
    } else {
      const amount = key === 'special' ? amounts[value] ?? 0.5 : finish.amount;
      set(shownId, adjust({ ...finish, [key]: choose(finish, key, value), amount }, key, value));
    }
    // The panel was drawn again, so give the keyboard its place back.
    panel.querySelector(`[data-key="${key}"][data-value="${value}"]`)?.focus();
  });

  return {
    /** Shows the settings of a wall or floor, or puts them away when there is none. */
    update(id) {
      const open = id !== null;
      if (id !== shownId) {
        cancelAnimationFrame(waiting);
        waiting = 0;
      }
      shownId = id;
      panel.hidden = !open;
      if (!open) {
        shown = '';
        return;
      }
      // A new amount only moves the slider. Drawing the panel again would take it out of your hand.
      const { amount, ...look } = finishNow();
      const now = JSON.stringify([shownId, look]);
      const slider = panel.querySelector('.amount input');
      if (now === shown) {
        const percent = Math.round(amount * 100);
        if (slider && !waiting && Number(slider.value) !== percent) {
          slider.value = percent;
          showAmount(percent);
        }
        return;
      }
      shown = now;
      const place = panel.querySelector('.content')?.scrollTop ?? 0;
      const along = [...panel.querySelectorAll('.options')].map((row) => row.scrollLeft);
      render(finishNow());
      panel.querySelector('.content').scrollTop = place;
      showChosen(along);
    },
  };
}
