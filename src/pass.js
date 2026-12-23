// The Island Pass. Fill in `checkout` with your payment page to start selling.
// laterPrice and ends are shown only when they are set, so the page never promises a deadline that is not real.
export const PASS = {
  price: 12,          // USD, one payment
  checkout: '',       // e.g. 'https://yourstore.lemonsqueezy.com/buy/...'
  laterPrice: null,   // the price it will really go up to, e.g. 29
  ends: null,         // the real last day of this price, e.g. '2027-01-31'
};
// Tester mode: a private link (#tester=...) opens everything on the maker's own devices. Only the key's fingerprint is here.
// It keeps the link private, it is not a payment check. A real purchase must be checked on a server.
const TESTER = '6f961ea1e793f2391bc5f5e2075056c62999daf82244d03321efeecf45b2b4de';
const mem = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const given = new URLSearchParams(location.hash.slice(1)).get('tester');
if (given !== null) history.replaceState(null, '', location.pathname + location.search);
async function isTester(key) {
  if (!key || !crypto.subtle) return false;
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('') === TESTER;
}
export const tester = await isTester(given || mem.get('tidetown.tester'));
if (tester && given) mem.set('tidetown.tester', given);
export const testAsFree = tester && mem.get('tidetown.testerfree') === '1';
export const setTestAsFree = v => mem.set('tidetown.testerfree', v ? '1' : null);
export const leaveTester = () => { mem.set('tidetown.tester', null); mem.set('tidetown.testerfree', null); };
// Testers build for free from the start, on every island, until they switch it off themselves.
export const testFree = () => openAll && mem.get('tidetown.testerpays') !== '1';
export const setTestFree = on => { if (openAll) mem.set('tidetown.testerpays', on ? null : '1'); };
// On your own computer (npm run dev) ?unlock=pass or ?unlock=frost,ember works too.
const local = ['localhost', '127.0.0.1'].includes(location.hostname), unlock = local ? (new URLSearchParams(location.search).get('unlock') || '').split(',') : [];
export const openAll = tester && !testAsFree;
export const hasPass = openAll || unlock.includes('pass');
export const previewIslands = unlock;
export const PERKS = [
  ['🏰', '15 exclusive buildings', 'A castle, a lighthouse with a turning beam, a Ferris wheel, a balloon, stilt houses, a hot spring bath and more. They work on every island.'],
  ['♾️', 'Free build', 'Switch it on and nothing costs coins or stone, and every building is open. Switch it off to play the normal game.'],
  ['🌉', 'All 4 other islands', 'Start a town on Lantern Atoll, Frost Peaks, Bamboo Reach or Ember Cove. Each has its own land, plants, weather and music. Bridges to your neighbours open too.'],
  ['🗺️', 'Unlimited worlds', 'Start as many islands as you like and switch between them. The free game keeps one.'],
  ['✏️', 'Create your own islands', 'Shape the size, mountains, coastline and lagoon, see it on a map, then live on it.'],
  ['📸', 'Photo mode', 'Hide everything on screen and save a clean picture of your town.'],
  ['✨', 'Lifetime access', 'Pay once. No subscription, no ads.'],
];
