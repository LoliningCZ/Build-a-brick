// The settings on the right for what the wall is made of. Built from the lists in finishes.js.
import { beamLines } from './beams.js';
import { BEAMS, FINISHES, defaultFinish } from './finishes.js';
import { findWall } from './model.js';

const SHAPE_ICONS = {
  vertical: 'M4 4h40v28H4zM12 4v28M20 4v28M28 4v28M36 4v28',
  horizontal: 'M4 4h40v28H4zM4 11h40M4 18h40M4 25h40M18 4v7M32 11v7M14 18v7M28 25v7',
  logs: 'M8 4h32a4.6 4.6 0 0 1 0 9.3H8A4.6 4.6 0 0 1 8 4zM8 13.3h32a4.6 4.6 0 0 1 0 9.3H8a4.6 4.6 0 0 1 0-9.3zM8 22.6h32a4.6 4.6 0 0 1 0 9.3H8a4.6 4.6 0 0 1 0-9.3z',
  shingles: 'M4 4h40v28H4zM4 13h40M4 22h40M12 4v9M22 4v9M33 4v9M8 13v9M17 13v9M28 13v9M38 13v9M13 22v10M23 22v10M34 22v10',
  diagonal: 'M4 4h40v28H4zM4 14 14 4M4 24 24 4M6 32 34 4M16 32 44 4M26 32 44 14M36 32l8-8',
  chevron: 'M4 4h40v28H4zM17.3 4v28M30.7 4v28M4 14l13.3-10M4 24l13.3-10 13.4 10L44 14M7 32l10.3-8 10.4 8M17.3 4l13.4 10L44 4M30.7 32 44 24',
  battens: 'M4 4h40v28H4zM13 4v28M16 4v28M23 4v28M26 4v28M33 4v28M36 4v28',
  clapboard: 'M4 4h40v28H4zM4 9.6h40M4 15.2h40M4 20.8h40M4 26.4h40',
  scales: 'M4 4h40v28H4zM4 11a5 5 0 0 0 10 0 5 5 0 0 0 10 0 5 5 0 0 0 10 0 5 5 0 0 0 10 0M9 20a5 5 0 0 0 10 0 5 5 0 0 0 10 0 5 5 0 0 0 10 0M4 27a5 5 0 0 0 10 0 5 5 0 0 0 10 0 5 5 0 0 0 10 0 5 5 0 0 0 10 0',
  wattle: 'M4 4h40v28H4zM14 4v28M24 4v28M34 4v28M4 10q5-4 10 0t10 0 10 0 10 0M4 18q5 4 10 0t10 0 10 0 10 0M4 26q5-4 10 0t10 0 10 0 10 0',
  fieldstone: 'M4 4h40v28H4zM10 7q6-2 8 2t-4 6-9-1 5-7zM26 7q8-2 9 2t-6 5-8-2 5-5zM38 14q5 0 5 5t-5 4-5-4 5-5zM21 17q8-1 9 4t-7 5-9-3 7-6zM8 19q5-1 6 4t-4 6-5-5 3-5zM36 26q7-1 7 2t-7 3-6-3 6-2zM18 28q5 0 6 2',
  rubble: 'M4 4h40v28H4zM4 13l10-2 3-7M14 11l5 7-6 4-9-1M19 18l10-3-1-11M29 15l9 3 6-4M13 22l2 10M38 18l-3 8 9 2M35 26l-10 1-6-9M25 27l1 5',
  drystone: 'M4 4h40v28H4zM4 9l18-1 22 1M4 13l14 1 26-1M4 18l22-1 18 1M4 23l12-1 28 1M4 28l24-1 16 1M22 4v4M14 9v4M33 9v4M25 13v5M12 18v4M35 18v5M24 23v4M9 28v4M34 28v4',
  rustic: 'M4 4h40v28H4zM4 18h40M24 4v14M14 18v14M34 18v14M8 8q6 2 12-1M9 14q5-2 10 0M28 8q6 3 11 0M29 14q5-3 10 0M18 23q6 2 12-1M19 28q5-2 9 0',
  herringbone: 'M4 4h40v28H4zM4 20 20 4M10 26 32 4M16 32l12-12M28 32l16-16M8 16l8 8M14 10l14 14M20 4l16 16M32 4l12 12M4 24l8 8',
  panels: 'M4 4h40v28H4zM17.3 4v28M30.7 4v28M7.5 8h6.5v20H7.5zM20.7 8h6.6v20h-6.6zM34 8h6.5v20H34zM24 14l2 4-2 4-2-4z',
  smooth: 'M4 4h40v28H4z',
  rough: 'M4 4h40v28H4zM10 9h1M18 12h1M27 8h1M36 11h1M13 18h1M22 20h1M31 17h1M39 21h1M9 26h1M18 28h1M28 26h1M36 28h1',
  swept: 'M4 4h40v28H4zM8 14q6-8 13-3M22 18q8-9 16-3M8 26q7-9 15-3M26 28q7-7 14-2',
  exposed: 'M4 4h40v28H4zM16 10l9-2 8 5-1 9-9 4-9-5zM15 15h17M14 20h18M24 9v6M20 15v5M28 15v5M24 20v5',
  large: 'M4 4h40v28H4zM4 18h40M24 4v14M14 18v14M34 18v14',
  small: 'M4 4h40v28H4zM4 11h40M4 18h40M4 25h40M14 4v7M24 4v7M34 4v7M9 11v7M19 11v7M29 11v7M39 11v7M14 18v7M24 18v7M34 18v7M9 25v7M19 25v7M29 25v7M39 25v7',
  mixed: 'M4 4h40v28H4zM4 14h26M30 4v18M30 20h14M16 14v18M16 24h28M36 24v8M14 4v10M4 23h12',
};

/** Draws a beam pattern as an icon, from the same lines as the real beams. */
function beamIcon(id) {
  if (id === 'none') return SHAPE_ICONS.smooth;
  const [w, h] = [3.8, 2.66];
  const at = ([x, y]) => `${(4 + (x / w) * 40).toFixed(1)} ${(32 - (y / h) * 28).toFixed(1)}`;
  return SHAPE_ICONS.smooth + beamLines(id, w, h).slice(0, -4).map(({ points }) => `M${points.map(at).join('L')}`).join('');
}

const TABS = [
  { id: 'shape', title: 'Shape' },
  { id: 'type', title: 'Type' },
  { id: 'beams', title: 'Beams' },
  { id: 'special', title: 'Special' },
];

export function createWallPanel({ model, commands, onClose }) {
  const panel = document.getElementById('wall-panel');
  // Going back to a material brings back what you last chose for it.
  const lastChoice = {};
  // Every special finish remembers how much of it you wanted.
  const amounts = {};
  let shown = '';
  let tab = 'shape';
  let wallId = null;
  const finishNow = () => findWall(model, wallId).finish;

  function option(key, { id, name, tints, color }, finish) {
    const path = key === 'shape' ? SHAPE_ICONS[id] : key === 'beams' ? beamIcon(id) : null;
    const icon = path
      ? `<svg viewBox="2 2 44 32"><clipPath id="inside"><path d="M3 3h42v30H3z" /></clipPath><path clip-path="url(#inside)" d="${path}" /></svg>`
      : `<i style="background:${tints ? `linear-gradient(135deg, ${tints[1]} 50%, ${tints[2]} 50%)` : color}"></i>`;
    return `<button data-key="${key}" data-value="${id}" aria-pressed="${id === finish[key]}">${key === 'material' ? '' : icon}<span>${name}</span></button>`;
  }

  const group = (key, title, list, finish) => `
    <div class="options ${key === 'shape' || key === 'beams' ? 'pictures' : ''}" role="group" aria-label="${title}">${list.map((o) => option(key, o, finish)).join('')}</div>`;

  function render(finish) {
    const options = FINISHES[finish.material];
    const type = options.types.find((t) => t.id === finish.type);
    const lists = { shape: options.shapes, type: options.types, beams: BEAMS, special: options.specials };
    const chosen = (id) => lists[id].find((o) => o.id === finish[id]).name;
    let content = '';
    if (tab === 'special') content = group('special', 'Special', options.specials.map((o) => (o.id === 'none' ? { ...o, color: type.tints[0] } : o)), finish);
    else content = group(tab, TABS.find((t) => t.id === tab).title, lists[tab], finish);
    if (tab === 'special' && finish.special !== 'none') {
      const percent = Math.round(finish.amount * 100);
      content += `<label class="amount"><span>How much</span><output>${percent}%</output>
        <input type="range" min="5" max="100" step="1" value="${percent}" style="--part:${percent}%"></label>`;
    }
    // Plaster has a timber ledge, so its beam wood matters even without a pattern.
    if (tab === 'beams' && (finish.beams !== 'none' || finish.material === 'plaster')) {
      const wood = FINISHES.wood.types.find((t) => t.id === finish.beamWood);
      const swatch = ({ id, name, tints }) => `<button data-key="beamWood" data-value="${id}" aria-pressed="${id === wood.id}" aria-label="${name}" title="${name}"><i style="background:linear-gradient(135deg, ${tints[1]} 50%, ${tints[2]} 50%)"></i></button>`;
      content += `<h3>Beam wood: ${wood.name}</h3><div class="swatches" role="group" aria-label="Beam wood">${FINISHES.wood.types.map(swatch).join('')}</div>`;
    }
    panel.innerHTML = `
      <header><h2>Wall</h2><button data-close aria-label="Close settings" title="Close (Esc)">
        <svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg></button></header>
      <div class="switch" role="group" aria-label="Material">${Object.entries(FINISHES).map(([id, { name }]) => option('material', { id, name }, finish)).join('')}</div>
      <div class="tabs" role="tablist">${TABS.map(({ id, title }) => `
        <button role="tab" data-tab="${id}" aria-selected="${id === tab}">${title}<small>${chosen(id)}</small></button>`).join('')}</div>
      <div class="content" role="tabpanel">${content}</div>`;
  }

  // Redrawing the wall takes a moment, so while the slider moves it happens once per frame at most.
  let waiting = 0;
  const showAmount = (percent) => {
    panel.querySelector('.amount output').textContent = `${percent}%`;
    panel.querySelector('.amount input').style.setProperty('--part', `${percent}%`);
  };
  const tryAmount = (input) => {
    cancelAnimationFrame(waiting);
    waiting = 0;
    commands.tryFinish(wallId, { ...finishNow(), amount: input.value / 100 });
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
    commands.keepFinish();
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
      panel.querySelector(`[data-tab="${tab}"]`).focus();
      return;
    }
    const { key, value } = button.dataset;
    const finish = finishNow();
    if (finish[key] === value) return;
    lastChoice[finish.material] = finish;
    if (key === 'material') {
      commands.setFinish(wallId, { ...(lastChoice[value] ?? defaultFinish(value)), special: finish.special, amount: finish.amount });
    } else {
      const amount = key === 'special' ? amounts[value] ?? 0.5 : finish.amount;
      commands.setFinish(wallId, { ...finish, [key]: value, amount });
    }
    // The panel was drawn again, so give the keyboard its place back.
    panel.querySelector(`[data-key="${key}"][data-value="${value}"]`)?.focus();
  });

  return {
    /** Shows the settings of a wall, or puts them away when there is none. */
    update(id) {
      const open = id !== null;
      if (id !== wallId) cancelAnimationFrame(waiting);
      if (id !== wallId) waiting = 0;
      wallId = id;
      panel.hidden = !open;
      if (!open) {
        shown = '';
        return;
      }
      // A new amount only moves the slider. Drawing the panel again would take it out of your hand.
      const { amount, ...look } = finishNow();
      const now = JSON.stringify([wallId, look]);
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
      render(finishNow());
      panel.querySelector('.content').scrollTop = place;
    },
  };
}
