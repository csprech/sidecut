// What phones and tablets get instead of the game: that it needs a computer, what it is, and a way to send the link there. index.html decides who gets it, before anything of the game is asked for.
// Adding ?desktop to the address starts the game anyway.
const LIST = [
  ['Two sticks', 'sticks', 'Rider in the air above a kicker, with two circles in the corner that show both sticks', 'The left stick is your feet and the board. The right stick is your shoulders. Made for a controller, and a keyboard works too.'],
  ['No canned tricks', 'tricks', 'Rider upside down in a cork above the park', 'How far and which way you throw your shoulders decides the trick. The physics carry it out, and the landing counts.'],
  ['Rails without magnets', 'rails', 'Rider balancing across a red steel rail', 'You have to jump onto them. Then the balance is yours.'],
  ['50 real places', 'mountains', 'Rider on a steep snow face high above a glacier in Alaska', 'From Mt. Hood to Annapurna, shaped after real survey data. Pick a line on the map, or let the helicopter drop you at the top.'],
  ['Slabs that break', 'slab', 'Cracks run through the snow around the rider', 'In Simulation, wind loads the steep slopes and a hard turn can set them off. Ride out to the side.'],
  ['Build your own', 'build', 'The mountain editor with jumps, rails and a slope', 'Place jumps, rails and trees, shape the snow, then drop in. Or take a shovel out on the slope.'],
  ['First light to storm', 'light', 'Rider in low golden light with a helicopter behind', 'Choose the hour and the weather. Your tracks stay in the snow.'],
  ['Off the board', 'sled', 'Rider on an orange snowmobile among fir trees', 'Unstrap and walk, or call a snowmobile and drive back up.'],
];
const h = (t, a = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v); e.append(...c); return e; }, pic = n => new URL(`../assets/phone/${n}.webp`, import.meta.url).href;
const room = /^#room=[A-Za-z0-9]{8}$/.test(location.hash), here = /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname), link = here ? location.origin + location.pathname + (room ? location.hash : '') : 'https://playsidecut.com/', site = new URL(link).host;
// share where the phone can do it, else copy, else show the address to read off
function send() {
  const say = h('output'), copy = async () => { try { await navigator.clipboard.writeText(link); say.textContent = 'Copied. Send it to yourself and open it on your computer.'; } catch { say.textContent = link; } };
  const share = async () => { try { await navigator.share({ title: 'Sidecut', url: link }); } catch (e) { if (e.name !== 'AbortError') await copy(); } }, can = !!navigator.share;
  return h('div', { class: 'pp-do' }, ...(can ? [h('button', { type: 'button', class: 'first', onclick: share }, 'Send to my computer')] : []), h('button', { type: 'button', class: can ? '' : 'first', onclick: copy }, 'Copy the link'), say);
}
const page = h('main', { class: 'phonepage' },
  h('section', { class: 'pp-top' }, h('div', { class: 'pp-pic' }, h('img', { src: pic('hero'), alt: 'Snowboarder in a red jacket on a ridge high above the mountains', width: '960', height: '1200' }), h('h1', {}, 'Sidecut')),
    h('div', { class: 'pp-say' }, h('h2', {}, room ? 'Your friend is on the mountain' : 'Made for desktop'), h('p', {}, room ? 'This link leads into a room where you ride together. The game is too heavy for a phone, so send the link to your computer and open it there.' : 'This snowboarding game is too heavy for a phone. Open it on a laptop or desktop computer, in Chrome or Edge.'), send())),
  h('section', { class: 'pp-list' }, h('h2', {}, 'What is waiting there'), h('ol', {}, ...LIST.map(([t, n, alt, s]) => h('li', {}, h('h3', {}, t), h('img', { src: pic(n), alt, width: '960', height: '720', loading: 'lazy', decoding: 'async' }), h('p', {}, s))))),
  h('section', { class: 'pp-end' }, h('h2', {}, 'See you on the big screen'), h('p', {}, `${site}. In the browser, nothing to install.`), send()));
document.body.append(page);
