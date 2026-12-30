import { h } from './ui.js';
import { WIDTH, HEIGHT, sides, canvas, layer, starter, readImage, decodeImage, paint, library, pack, unpack, equip } from './boardArt.js';
import { boardHalf } from './render/boardMesh.js';

// These masks are preview-only. Neither the steel edge nor the stance guides
// are baked into the print, which stays attached to the flexing board.
function outline() {
  const points = [];
  for (const sign of [1,-1]) for (let i = 0; i <= 100; i++) {
    const t = (1 - sign*Math.cos(i*Math.PI/100))/2;
    points.push((50 + sign*boardHalf(1.54*t-.77)*100/.30) + '% ' + t*100 + '%');
  }
  return 'polygon(' + points.join(',') + ')';
}
const clamp = (v, a, b) => Math.max(a, Math.min(v,b));
const reset = a => Object.assign(a, { scale: 1, x: 0, y: 0 });

export function boardStudio(ui) {
  const mesh = ui.app.game.mesh, design = mesh.design;
  let board, face = 'top', images, busy = false, dirty = false;
  const status = h('p.bsStatus', { role: 'status' }), panel = h('fieldset'), saved = h('.bsList');
  const faces = { top: canvas(), base: canvas() }, masks = {}, controls = {};
  // Overlay the actual footprint from the player's binding geometry. It never
  // enters the texture or the exported design.
  const guide = canvas(), ctx = guide.getContext('2d');
  guide.hidden = true; guide.style.clipPath = outline();
  const geometry = mesh.board.geometry, pos = geometry.attributes.position;
  const indices = geometry.index.array, kind = geometry.attributes.rm2;
  ctx.fillStyle = '#101417';
  for (let i = 0; i < indices.length; i += 3) {
    if (kind.getX(indices[i]) < 10) continue;
    ctx.beginPath();
    for (let j = 0; j < 3; j++) {
      const index = indices[i+j];
      ctx.lineTo(WIDTH*(.5 + pos.getX(index)/.30), HEIGHT*(.5 + pos.getZ(index)/1.54));
    }
    ctx.fill();
  }
  const btn = (text, action, extra = '') => h('button.btn' + extra, { type: 'button', onclick: action }, text);
  const message = (s = '') => { status.textContent = s; };
  const run = async fn => {
    if (busy) return;
    busy = panel.disabled = true;
    try { await fn(); }
    catch (e) { message(e instanceof SyntaxError ? 'Invalid board file.' : e.message || 'Could not load the design.'); }
    finally { busy = panel.disabled = false; }
  };
  const instead = fn => dirty ? ui.dialog('Discard edits?', h('p', {}, 'Your saved boards will stay in the library.'), [['Keep editing'], ['Discard', fn]]) : fn();
  const name = h('input', { type: 'text', maxLength: 40, 'aria-label': 'Design name', oninput: () => { dirty = true; } });
  const a = () => board[face];
  function redraw() { dirty = true; paint(faces[face], a(), images[face]); message(); }
  const color = h('input', { type: 'color', 'aria-label': 'Background', oninput: () => { a().color = color.value; redraw(); } });
  const zoom = h('input', { type: 'range', min: -4, max: 3, step: .01, 'aria-label': 'Image size',
    oninput: () => { a().scale = Math.max(.00001, 2 ** +zoom.value); redraw(); showScale(); } });
  const amount = h('output');
  function showScale() { zoom.style.setProperty('--v', ((+zoom.value - +zoom.min)*100/(3 - +zoom.min)) + '%'); amount.textContent = +(a().scale*100).toFixed(2) + '%'; }
  function select(key) {
    face = key;
    for (const k of sides) {
      controls[k].setAttribute('aria-pressed', k === key);
      masks[k].setAttribute('aria-pressed', k === key);
    }
    color.value = a().color;
    zoom.min = Math.min(-4, Math.floor(Math.log2(a().scale)));
    zoom.value = Math.log2(a().scale); showScale();
    adjust.disabled = !images[key];
    remove.disabled = !images[key];
    copy.textContent = key === 'top' ? 'Copy to base' : 'Copy to top';
  }
  function edit(fn) { fn(a()); redraw(); select(face); }
  async function load(b) {
    const decoded = {};
    for (const k of sides) decoded[k] = await decodeImage(b[k].image);
    board = b; images = decoded; name.value = b.name;
    for (const k of sides) paint(faces[k], b[k], images[k]);
    select('top'); dirty = false; message();
  }
  async function accept(file, side) {
    if (!file || busy) return;
    if (/\.sidecut-board$/i.test(file.name)) {
      instead(() => run(async () => { await load(await unpack(file)); dirty = true; message('Imported. Save to add this copy to your library.'); }));
    } else await run(async () => {
      const image = await readImage(file), img = await decodeImage(image);
      select(side); images[side] = img;
      edit(a => reset(Object.assign(a, { image, turn: 0 })));
      if (!board.id && name.value === 'Last light') name.value = file.name.replace(/\.[^.]+$/, '').slice(0,40);
    });
  }
  function fileButton(label, acceptTypes) {
    const input = h('input', { type: 'file', hidden: true, accept: acceptTypes, onchange: () => {
      const file = input.files[0]; input.value = ''; accept(file, face);
    } });
    return [input, btn(label, () => input.click())];
  }
  function preview(key) {
    const c = faces[key]; c.style.clipPath = outline();
    let drag;
    const hit = h('button.bsFace', { 'aria-label': 'Edit ' + key, onclick: () => !busy && select(key),
      onpointerdown: e => {
        if (busy || !board || e.button) return;
        select(key); if (!images[key]) return;
        drag = { x:e.clientX, y:e.clientY, a:a().x, b:a().y, box:c.getBoundingClientRect() };
        hit.setPointerCapture(e.pointerId);
      },
      onpointermove: e => {
        if (!drag || !hit.hasPointerCapture(e.pointerId) || busy || face !== key) return;
        a().x = clamp(drag.a + (e.clientX-drag.x)/drag.box.width, -100,100);
        a().y = clamp(drag.b + (e.clientY-drag.y)/drag.box.height, -100,100);
        redraw();
      },
      onlostpointercapture: () => { drag = null; },
      ondrop: e => { e.preventDefault(); e.stopPropagation(); accept(e.dataTransfer.files[0], key); }
    }, h('span', {}, key), h('.bsPrint', {}, c, key === 'top' && guide));
    masks[key] = hit;
    return hit;
  }
  function current() { return { ...board, name: name.value.trim() || 'Untitled' }; }
  async function list() {
    const items = await library.list();
    saved.replaceChildren(...items.map(b => h('div', {},
      btn(b.name, () => instead(() => run(async () => { await load(await library.get(b.id)); message('Save and equip to ride this board.'); }))),
      btn('Delete', () => ui.dialog('Delete ' + b.name + '?', h('p', {}, 'This removes the local copy.'), [
        ['Cancel'], ['Delete', () => run(async () => {
          await library.remove(b.id);
          if (mesh.design?.id === b.id) equip(mesh, null);
          if (board.id === b.id) delete board.id;
          await list(); message('Board deleted.');
        })]
      ]), '.sm'))));
    if (!items.length) saved.append(h('p.dim', {}, 'Your saved designs will appear here.'));
  }
  const save = duplicate => run(async () => {
    const b = current();
    if (duplicate || !b.id) b.id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2,'0')).join('');
    await library.save(b); board = b; name.value = b.name; dirty = false;
    equip(mesh, b, faces);
    await list(); message(b.name + ' saved and equipped.');
  });
  function download() {
    try {
      const b = current(), url = URL.createObjectURL(pack(b));
      h('a', { href: url, download: b.name.replace(/[^a-zA-Z0-9 _-]/g,'_') + '.sidecut-board' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      message('Export includes both images, including areas outside the board.');
    } catch (e) { message(e.message); }
  }
  const adjust = h('fieldset.bsAdjust', {}, h('label', {}, 'Image size', amount), zoom,
    h('.row', {}, btn('Fill', () => edit(reset)), btn('Fit', () => edit(a => {
      const img = images[face], ratio = a.turn%2 ? img.height/img.width : img.width/img.height;
      reset(a); a.scale = Math.max(.00001, Math.min(ratio*HEIGHT/WIDTH, WIDTH/HEIGHT/ratio));
    })), btn('Rotate 90°', () => edit(a => { a.turn = (a.turn+1)%4; reset(a); }))));
  const remove = btn('Clear image', () => edit(a => { images[face] = null; Object.assign(a, layer(a.color)); }));
  const copy = btn('Copy to base', () => {
    const other = face === 'top' ? 'base' : 'top';
    board[other] = { ...a() }; images[other] = images[face]; select(other); redraw();
  });
  panel.append(
    h('label.bsName', {}, 'Design name', name),
    h('.row.bsTabs', {}, sides.map(k => controls[k] = btn(k, () => select(k)))),
    h('.row.bsImage', {}, fileButton('Choose image', 'image/png,image/jpeg,image/webp'), remove),
    h('p.dim', {}, 'PNG, JPG or WebP up to 16 MB. Drag on the board to position.'),
    adjust, h('.bsLine', {}, h('label', {}, 'Background', color), copy),
    h('.row.bsSave', {}, btn('Save and equip', () => save(false), '.go'), btn('Save a copy', () => save(true))),
    status, h('h3', {}, 'My boards'), saved,
    h('.row', {}, btn('New', () => instead(() => run(() => load({ name:'', top:layer('#f3efe7'), base:layer('#191c23') })))),
      fileButton('Import board', '.sidecut-board'), btn('Export', download)),
    h('p.dim', {}, 'Saved in this browser. Other riders see your stock graphic. Exports include both images, even outside the crop. Only share artwork you have permission to use.'));
  const screen = h('.boardStudio', { ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); accept(e.dataTransfer.files[0], face); } },
    h('section', {}, h('.bsHeader', {}, h('h2', {}, 'Board studio'), btn('Back', () => ui.back())), panel),
    h('.bsPreview', {}, h('div.bsRail', {}, 'Sidecut', h('span', {}, '154 cm')), sides.map(preview), h('div.bsRail', {}, 'Twin', h('button', { 'aria-pressed': 'false', onclick: e => {
      guide.hidden = !guide.hidden;
      e.currentTarget.textContent = guide.hidden ? 'Show bindings' : 'Hide bindings';
      e.currentTarget.setAttribute('aria-pressed', !guide.hidden);
    } }, 'Show bindings'), h('span', {}, '24.8 cm waist'))));
  screen.firstChild.append(ui.foot(panel));
  screen.beforeBack = () => {
    if (busy) return false;
    if (!dirty) return true;
    instead(() => { dirty = false; setTimeout(() => { if (ui.active === screen) ui.back(); }); });
    return false;
  };
  run(async () => {
    await load(starter());
    if (design) { const b = await library.get(design.id); if (b) await load(b); }
    await list();
  });
  return screen;
}
