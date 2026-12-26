// A portable design contains two raster layers and their placement. The source
// stays in IndexedDB, outside setup, replays and the network appearance packet.
export const WIDTH = 384, HEIGHT = 1971;
export const sides = ['top', 'base'];
const format = 'sidecut.board', version = 1, maxFile = 16 * 1024 * 1024;
export const layer = color => ({ color, image: '', x: 0, y: 0, scale: 1, turn: 0 });
export const canvas = (w = WIDTH, h = HEIGHT) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export function starter() {
  const board = { name: 'Last light', top: layer('#f4e7ce'), base: layer('#142337') };
  for (const side of sides) {
    const c = canvas(), g = c.getContext('2d'), top = side === 'top';
    g.fillStyle = board[side].color; g.fillRect(0, 0, WIDTH, HEIGHT);
    g.fillStyle = '#ff5727'; g.beginPath(); g.arc(201, 225, 118, 0, 2*Math.PI); g.fill();
    for (let i = 0; i < 9; i++) {
      g.fillStyle = (top ? ['#f5af61','#ec673e','#c83d2e','#273852','#142337'] : ['#f4e7ce','#ffc875','#ff7137','#f75022','#bd382b'])[Math.min(i,4)];
      g.beginPath(); g.moveTo(0, HEIGHT);
      for (let x = 0; x <= WIDTH; x += 4) {
        const y = 320 + i*163 + Math.sin(x*.014+i*1.8)*86 + Math.cos(x*.044+i)*18 + Math.sin(x*3+i)*7;
        g.lineTo(x, y);
      }
      g.lineTo(WIDTH, HEIGHT); g.fill();
    }
    g.translate(WIDTH/2, 1130); g.rotate(-Math.PI/2);
    g.fillStyle = '#fff2d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 220px Heros, Arial, sans-serif'; g.fillText('SIDECUT', 0, 12, 850);
    board[side].image = c.toDataURL('image/png');
  }
  return board;
}

export async function readImage(file) {
  if (!file || file.size > maxFile) throw Error('Choose an image under 16 MB.');
  const sig = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const tag = String.fromCharCode(...sig);
  if (!(tag.startsWith('\x89PNG\r\n\x1a\n') || tag.startsWith('\xff\xd8\xff') ||
    (tag.startsWith('RIFF') && tag.slice(8) === 'WEBP'))) throw Error('Choose a PNG, JPEG or WebP image.');
  // A fresh canvas strips metadata and animation. Never resolve URLs from a mod.
  const bitmap = await createImageBitmap(file).catch(() => { throw Error('This image could not be opened.'); });
  try {
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const c = canvas(Math.max(1, Math.round(bitmap.width*scale)), Math.max(1, Math.round(bitmap.height*scale)));
    c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', .95);
  } finally { bitmap.close(); }
}

export async function decodeImage(data) {
  if (!data) return null;
  if (typeof data !== 'string' || !/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(data)) throw Error('Invalid embedded image.');
  const header = atob(data.slice(data.indexOf(',') + 1, data.indexOf(',') + 25));
  if (!(header.startsWith('\x89PNG\r\n\x1a\n') || header.startsWith('\xff\xd8\xff') ||
    (header.startsWith('RIFF') && header.slice(8,12) === 'WEBP'))) throw Error('Invalid board image.');
  const img = new Image(); img.src = data;
  await img.decode();
  if (img.width > 2560 || img.height > 2560) throw Error('Board image is too large.');
  return img;
}
export function paint(c, a, img) {
  const g = c.getContext('2d');
  g.fillStyle = a.color; g.fillRect(0, 0, WIDTH, HEIGHT);
  if (!img) return;
  const w = a.turn % 2 ? img.height : img.width, h = a.turn % 2 ? img.width : img.height;
  const k = Math.max(WIDTH/w, HEIGHT/h) * a.scale;
  g.save(); g.translate(WIDTH*(.5 + a.x), HEIGHT*(.5 + a.y));
  g.rotate(a.turn*Math.PI/2); g.scale(k,k); g.imageSmoothingQuality = 'high';
  g.drawImage(img, -img.width/2, -img.height/2); g.restore();
}
export function atlas(faces) {
  const c = canvas(2*WIDTH), g = c.getContext('2d');
  sides.forEach((s,i) => g.drawImage(faces[s], i*WIDTH, 0));
  return c;
}

export function pack(board) {
  const { name, top, base } = board;
  const blob = new Blob([JSON.stringify({ format, version, name, top, base })], { type: 'application/json' });
  if (blob.size > 24*1024*1024) throw Error('Use smaller images before exporting.');
  return blob;
}
export async function unpack(file) {
  if (file.size > 24*1024*1024) throw Error('Board files must be under 24 MB.');
  const b = JSON.parse(await file.text());
  if (b?.format !== format || b.version !== version || typeof b.name !== 'string') throw Error('Choose a Sidecut board file (version 1).');
  const result = { name: b.name.trim().slice(0, 40) || 'Imported board' };
  for (const key of sides) {
    const a = b[key];
    if (!a || !/^#[\da-f]{6}$/i.test(a.color) || typeof a.color !== 'string' || typeof a.image !== 'string' ||
      ![a.x,a.y,a.scale,a.turn].every(Number.isFinite) || Math.abs(a.x)>100 || Math.abs(a.y)>100 ||
      a.scale < .00001 || a.scale > 8 || ![0,1,2,3].includes(a.turn)) throw Error('Invalid board settings.');
    result[key] = { color: a.color, image: a.image, x: a.x, y: a.y, scale: a.scale, turn: a.turn };
  }
  return result;
}

let opening;
function database() {
  return opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('sidecut.boards', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('boards', { keyPath: 'id' });
      store.createIndex('titles', ['name','id']);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function access(mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('boards', mode), store = tx.objectStore('boards');
    let value;
    run(store, result => { value = result; });
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error || Error('Could not save this design.'));
  });
}
export const library = {
  list: () => access('readonly', (store, done) => {
    const items = [], r = store.index('titles').openKeyCursor();
    r.onsuccess = () => {
      const cursor = r.result;
      if (!cursor) return done(items);
      items.push({ name: cursor.key[0], id: cursor.primaryKey }); cursor.continue();
    };
  }),
  get: id => access('readonly', (s, done) => { const r = s.get(id); r.onsuccess = () => done(r.result); }),
  save: b => access('readwrite', s => s.put(b)),
  remove: id => access('readwrite', s => s.delete(id)),
};

export function equip(mesh, board, faces) {
  mesh.design = board ? { name: board.name, id: board.id } : null;
  mesh.boardArt(board ? atlas(faces) : null);
  try {
    if (board) localStorage.setItem('sidecut.board', board.id);
    else localStorage.removeItem('sidecut.board');
  } catch { /* Storage disabled. The board still works this session. */ }
}
export async function restoreBoard(mesh) {
  try {
    const id = localStorage.getItem('sidecut.board');
    if (!id) return;
    const board = await library.get(id);
    if (!board) return;
    const faces = {};
    for (const s of sides) paint(faces[s] = canvas(), board[s], await decodeImage(board[s].image));
    if (mesh.design === undefined) equip(mesh, board, faces);
  } catch { /* A missing local design must never prevent a ride. */ }
}
