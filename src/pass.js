// The Island Pass. Fill in `checkout` with your payment page to start selling.
// laterPrice and ends are shown only when they are set, so the page never promises a deadline that is not real.
export const PASS = {
  price: 12,          // USD, one payment
  checkout: '',       // e.g. 'https://yourstore.lemonsqueezy.com/buy/...'
  laterPrice: null,   // the price it will really go up to, e.g. 29
  ends: null,         // the real last day of this price, e.g. '2027-01-31'
};
// Preview while developing: add ?unlock=pass to the address. A real purchase must be checked on a server.
const unlock = (new URLSearchParams(location.search).get('unlock') || '').split(',');
export const hasPass = unlock.includes('pass');
export const previewIslands = unlock;
export const PERKS = [
  ['🌉', 'All 4 other islands', 'Bridges rise from the sea to Lantern Atoll, Frost Peaks, Bamboo Reach and Ember Cove. Explore them today. Building on them is in the works.'],
  ['🗺️', 'Unlimited worlds', 'Start as many islands as you like and switch between them. The free game keeps one.'],
  ['✏️', 'Create your own islands', 'Shape the size, mountains, coastline and lagoon, see it on a map, then live on it.'],
  ['🗼', 'Two landmarks', 'Build the five-storey Pagoda and the Gold hall.'],
  ['📸', 'Photo mode', 'Hide everything on screen and save a clean picture of your town.'],
  ['♾️', 'Lifetime access', 'Pay once. No subscription, no ads.'],
];
