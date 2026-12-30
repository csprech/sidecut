import { h } from './ui.js';
import { DYE, OUTFITS, gearColors, wearing } from './render/clothes.js';
import { BOARDS } from './render/boardMesh.js';
import { saveOpt } from './store.js';
import { clamp } from './util.js';

const presets = {
  Rust: '#b8321d', Ochre: '#c98a1e', Yellow: '#d6c23a', Moss: '#3f6b2f', Spruce: '#1f4a40',
  Lake: '#2c6f8f', Navy: '#24405f', Purple: '#5b3a8c', Berry: '#a8456b', 'Off-white': '#e4e1d8',
  Grey: '#7a7f86', Brown: '#3b2d24', Black: '#17181b'
};

const hexOf = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
const rgbOf = hex => hex.slice(1).match(/../g).map(v => parseInt(v, 16));
function fromHSV(hue, sat, value) {
  return [5, 3, 1].map(offset => {
    const k = (offset + hue / 60) % 6;
    return Math.round(255 * value * (1 - sat * clamp(Math.min(k, 4 - k))));
  });
}

// Keep the hue while crossing grey, and saturation along the black edge.
function toHSV([r, g, b], hue, sat) {
  const max = Math.max(r, g, b), span = max - Math.min(r, g, b);
  if (span) {
    const sector = max === r ? (g - b) / span : max === g ? 2 + (b - r) / span : 4 + (r - g) / span;
    hue = (sector * 60 + 360) % 360;
  }
  return [hue, max ? span / max : sat, max / 255];
}

export function colorLink(ui) {
  const colors = h('span');
  const button = h('button.colorLink', { 'aria-label': 'Gear colors', onclick: () => ui.open('colors') }, 'Gear colors', colors, '\u2197');
  button.sync = () => {
    const { c, head, body } = wearing(ui.app.opt.setup);
    colors.replaceChildren(...[0, 1, 3, head === 1 ? DYE.beanie : 4, ...(body === 1 ? [DYE.hair] : []), 5, 7, 8].map(i => h('i', { style: { background: c[i] } })));
  };
  button.sync();
  return button;
}

// Where the accessory color can be seen best, if anywhere
export const accentView = w => w.audio || w.cam === 1 && w.head !== 2 ? 'Goggles' : w.carry && w.pack ? 'Backpack' : w.clip === 2 || w.cam ? 'Chest' : w.nose ? 'Board' : w.leash ? 'Bindings' : w.hip === 1 ? w.pack ? 'Chest' : 'Hips' : null;

export function gearEditor(ui) {
  const app = ui.app, o = app.opt.setup, worn = wearing(o), w = { ...worn, accent: accentView(worn) };
  const art = BOARDS[o.boardGfx] || BOARDS[4], stock = key => key === 'wall' && art.k !== 4 ? '#2b2b2d' : art.c;
  const parts = [
    ['jacket', 'Jacket'], ['pants', 'Pants'],
    ['gloves', w.hands ? 'Gloves' : 'Mitts', 'Gloves'], ['neck', 'Neck warmer', 'Neck'],
    w.head === 0 && ['helmet', 'Helmet', 'Goggles'], w.head === 1 && ['beanie', 'Beanie', 'Goggles'],
    w.body === 1 && ['hair', 'Hair', 'Goggles'],
    ['lens', 'Goggle lens', 'Goggles'], ['frame', 'Goggle frame', 'Goggles'], ['strap', 'Goggle strap', 'Goggles'],
    w.accent && ['extra', 'Accessories', w.accent], w.hip === 1 && ['hip', 'Hip pack', w.pack ? 'Chest' : 'Hips'], w.clip === 3 && ['bib', 'Race bib', 'Chest'],
    ['boots', 'Boots', 'Boots'], ['trim', 'Boot trim', 'Boots'], ['bindings', 'Bindings', 'Bindings'], ['wall', 'Sidewall', 'Board'], w.stomp < 4 && ['stomp', 'Stomp pad', 'Board'],
    w.pack && ['pack', 'Backpack', 'Backpack'], (!w.pack || w.head === 2) && ['hood', 'Hood', 'Backpack'],
    w.top === 2 && ['cord', 'Drawcord'], (w.pat || w.legs) && ['pattern', 'Pattern']
  ].filter(Boolean);
  let active = 0, rgb, hue = 0, sat = 0, value = 0;
  const buttons = parts.map(([, label], i) => h('button', {
    onclick: () => select(i), 'aria-label': label
  }, h('i'), label));
  const title = h('b'), chip = h('i'), hex = h('input', { type: 'text', maxLength: 7, 'aria-label': 'Hex color',
    spellcheck: false, onfocus: e => e.target.select(),
    oninput: () => { if (/^#?[0-9a-f]{6}$/i.test(hex.value)) apply(rgbOf('#' + hex.value.slice(-6)), hex); },
    onblur: () => { hex.value = hexOf(rgb); }
  });
  const marker = h('i');
  const field = h('.dyeField', { 'aria-label': 'Saturation and brightness', role: 'img',
    onpointerdown: e => { field.setPointerCapture(e.pointerId); drag(e); },
    onpointermove: e => { if (field.hasPointerCapture(e.pointerId)) drag(e); }
  }, marker);
  function drag(e) {
    const rect = field.getBoundingClientRect();
    sat = clamp((e.clientX - rect.left) / rect.width);
    value = clamp(1 - (e.clientY - rect.top) / rect.height);
    apply(fromHSV(hue, sat, value), field);
  }
  const spectrum = h('input.dyeHue', { type: 'range', min: 0, max: 360, step: 1, 'aria-label': 'Hue',
    oninput: () => { hue = +spectrum.value; apply(fromHSV(hue, sat, value), spectrum); }
  });
  const channels = ['Red', 'Green', 'Blue'].map((label, i) => {
    function change(input) {
      if (input.value === '') return;
      const next = rgb.slice();
      next[i] = Math.round(clamp(+input.value, 0, 255));
      apply(next, input);
    }
    const bar = h('input', { type: 'range', min: 0, max: 255, step: 1, 'aria-label': label + ' slider', oninput: () => change(bar) });
    const num = h('input', { type: 'number', min: 0, max: 255, inputMode: 'numeric', 'aria-label': label,
      oninput: () => change(num), onfocus: () => num.select(), onblur: () => { num.value = rgb[i]; } });
    return { bar, num, el: h('.dyeChannel', {}, label[0], bar, num) };
  });
  const palette = h('.dyePalette', {}, Object.entries(presets).map(([name, color]) =>
    h('button', { title: name, 'aria-label': name, style: { background: color }, onclick: () => apply(rgbOf(color)) })));
  const reset = h('button.btn.sm', { onclick: () => {
    save(null);
    select(active);
  } }, 'Reset color');

  function save(color) {
    const defaults = (OUTFITS[o.outfit] || OUTFITS[0]).c, i = DYE[parts[active][0]];
    const colors = [...(o.colors || defaults)];
    colors[i] = color ?? defaults[i] ?? null;
    o.colors = colors.some((c, k) => c && c !== defaults[k]) ? colors : null;
    o.tint = null; // older saves kept a second copy for the preset selector
    app.game.setup();
    saveOpt(app.opt);
  }
  function apply(next, source) {
    rgb = next;
    save(hexOf(rgb));
    render(source);
  }
  function select(i) {
    active = i;
    const [key, name, camera] = parts[i];
    title.textContent = name;
    app.game.inspectGear = camera || null;
    rgb = rgbOf(gearColors(o)[DYE[key]] ?? stock(key));
    render();
  }
  function render(source) {
    const color = hexOf(rgb);
    if (source !== field && source !== spectrum) [hue, sat, value] = toHSV(rgb, hue, sat);
    field.style.backgroundColor = 'hsl(' + hue + ' 100% 50%)';
    marker.style.left = sat * 100 + '%';
    marker.style.top = (1 - value) * 100 + '%';
    chip.style.background = marker.style.background = color;
    spectrum.value = hue;
    if (source !== hex) hex.value = color;
    channels.forEach(({ bar, num }, i) => {
      const end = v => hexOf(rgb.map((x, j) => i === j ? v : x));
      bar.style.background = 'linear-gradient(to right,' + end(0) + ',' + end(255) + ')';
      bar.value = rgb[i];
      if (source !== num) num.value = rgb[i];
    });
    const c = gearColors(o);
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', i === active);
      button.firstChild.style.background = c[DYE[parts[i][0]]] ?? stock(parts[i][0]);
    });
  }
  select(0);
  const panel = h('.index.dye', {}, ...ui.header('Colors', 'Select gear to preview its color.'),
    h('.dyeParts', {}, buttons), h('.dyeCurrent', {}, chip, title, hex), field, spectrum,
    channels.map(channel => channel.el), palette, reset);
  panel.append(ui.foot(panel));
  return h('.home.rd', {}, panel, h('.stage'));
}
