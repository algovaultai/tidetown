// Town levels. Building, new people, harvests, deliveries, trains and flights all earn experience.
export const LEVELS = [
  { name: 'First footsteps', xp: 0 }, { name: 'Hamlet', xp: 140 }, { name: 'Village', xp: 420 }, { name: 'Market town', xp: 950 }, { name: 'Harbour town', xp: 1800 },
  { name: 'Small city', xp: 3000 }, { name: 'City', xp: 4800 }, { name: 'Island capital', xp: 7500 }, { name: 'Garden metropolis', xp: 11500 }, { name: 'Island of legends', xp: 17000 },
];
export const levelOf = xp => { let l = 1; for (let k = 1; k < LEVELS.length; k++) if (xp >= LEVELS[k].xp) l = k + 1; return l; };
export const progress = xp => { const l = levelOf(xp), a = LEVELS[l - 1].xp, b = LEVELS[l]?.xp; return b ? { l, t: (xp - a) / (b - a), left: Math.ceil(b - xp) } : { l, t: 1, left: 0 }; };
export const reward = l => 1500 + l * 1500;
