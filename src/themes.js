// The five islands. Each one has its own land, plants, weather, light and music; the town works the same on all of them.
// land: ground colours. shape: how the island is formed. season: null follows the calendar. grade: final colour tint (shadows, highlights).
export const THEMES = {
  sakura: {
    name: 'Sakura Isle', season: null, weather: null, petals: 1, mist: 0.35, fireflies: 0.6, fog: null, fogK: 1, styles: ['europe', 'us', 'med', 'japan', 'india'],
    land: {}, rock: '#8b867c', moss: '#5f7d3e', tree: null, grade: ['#ffffff', '#ffffff'],
    facts: { Climate: 'Four seasons', Land: 'Gentle hills', Good: 'Farming', Level: 'Easy' },
    music: { root: 50, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-5, -1, 2, 7], [-7, -3, 0, 4]], scale: [0, 2, 4, 7, 9, 11], beat: 0.92, lead: 'felt', pad: 'warm', busy: 0.5 },
  },
  lantern: {
    name: 'Lantern Atoll', sea: '#1fb0a8', seaK: 0.8, season: 1, weather: { clear: 0.75, cloudy: 0.15 }, petals: 0, mist: 0.15, fireflies: 1, fog: '#ffcfa0', fogK: 0.9, styles: ['med', 'india', 'med'],
    shape: { size: 1.05, hills: 1, height: 0.7, coast: 1.35, lagoon: true }, land: { lush: '#5b8a34', fresh: '#83a648', dry: '#c2b26a', dark: '#48752c', sand: '#f3e0b4', wet: '#cdb684', rock: '#9b8b76' }, rock: '#a39480', moss: '#6f8f45',
    tree: { name: 'Palm', icon: '🌴', color: '#8fc06a', tip: 'A coconut palm. It grows in and sways by the water.' }, grade: ['#fff4ea', '#fff0dc'],
    facts: { Climate: 'Warm all year', Land: 'Ring of reefs and a lagoon', Good: 'Docks and trade', Level: 'Easy' },
    music: { root: 53, chords: [[0, 4, 7, 9], [-7, -3, 0, 4], [-5, -1, 2, 5], [-3, 0, 4, 7]], scale: [0, 2, 4, 7, 9], beat: 0.7, lead: 'kalimba', pad: 'warm', busy: 0.72 },
  },
  frost: {
    name: 'Frost Peaks', sea: '#6fb4cc', seaK: 0.55, season: 3, weather: { clear: 0.45, cloudy: 0.2, snow: 0.35 }, petals: 0, mist: 0.6, fireflies: 0, fog: '#dbe9f5', fogK: 1.2, snow: 0.8, styles: ['nordic', 'europe', 'nordic'],
    shape: { size: 1.0, hills: 5, height: 1.3, coast: 0.95 }, land: { lush: '#6f8a72', fresh: '#8fa58c', dry: '#a9b0a0', dark: '#5a7462', sand: '#d5dde2', wet: '#a9b8c2', rock: '#7e8890', rockDark: '#59636c', soil: '#8a8f8c' }, rock: '#8d98a2', moss: '#eaf1f6',
    tree: { name: 'Spruce', icon: '🌲', color: '#7fb0a0', tip: 'A tall spruce. It holds snow on every branch.' }, grade: ['#eef6ff', '#f7fbff'],
    facts: { Climate: 'Snow all year', Land: 'High mountains', Good: 'Stone and mining', Level: 'Hard' },
    music: { root: 48, chords: [[0, 7, 11, 14], [2, 6, 9, 14], [-3, 4, 7, 12], [-5, 2, 7, 11]], scale: [0, 2, 4, 6, 7, 11], beat: 1.25, lead: 'glass', pad: 'air', busy: 0.38 },
  },
  bamboo: {
    name: 'Bamboo Reach', sea: '#2f8f78', seaK: 0.6, season: 1, weather: { clear: 0.45, cloudy: 0.3, rain: 0.25 }, petals: 0.12, mist: 1, fireflies: 1, fog: '#d5e6d6', fogK: 1.75, styles: ['india', 'europe', 'us'],
    shape: { size: 1.0, hills: 4, height: 0.95, coast: 1.2 }, land: { lush: '#3f7a30', fresh: '#5f9a3e', dry: '#86a04a', dark: '#2f6128', sand: '#dccb9c', rock: '#7a7566', rockDark: '#55523f' }, rock: '#7f7b6a', moss: '#4f8436',
    tree: { name: 'Bamboo', icon: '🎋', color: '#9fcf6a', tip: 'A stand of bamboo. It grows fast and rustles in the wind.' }, grade: ['#f0fff2', '#f8fff0'],
    facts: { Climate: 'Misty and mild', Land: 'Green valleys', Good: 'Rice and food', Level: 'Medium' },
    music: { root: 55, chords: [[0, 7, 12, 16], [-3, 4, 9, 12], [-7, 0, 5, 9], [-5, 2, 7, 11]], scale: [0, 2, 4, 7, 9], beat: 1.05, lead: 'flute', pad: 'air', busy: 0.42 },
  },
  ember: {
    name: 'Ember Cove', sea: '#1c5f72', seaK: 0.6, season: 2, weather: { clear: 0.7, cloudy: 0.3 }, petals: 0.8, mist: 0.3, fireflies: 0.3, fog: '#f0b088', fogK: 1.25, styles: ['med', 'europe', 'modern'],
    shape: { size: 1.0, hills: 1, height: 0.7, coast: 1.1, volcano: true }, land: { lush: '#5c6a30', fresh: '#7d8038', dry: '#97824a', dark: '#474f28', sand: '#4a4442', wet: '#332f2f', rock: '#4c4644', rockDark: '#322d2c', soil: '#4a3a30' }, rock: '#4a4543', moss: '#7a5a34',
    tree: { name: 'Red maple', icon: '🍁', color: '#e0705a', tip: 'A maple that glows red all year round.' }, grade: ['#fff0ea', '#ffeedd'],
    facts: { Climate: 'Long warm autumn', Land: 'Black sand and a volcano', Good: 'Stone and crafts', Level: 'Medium' },
    music: { root: 45, chords: [[0, 7, 10, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [0, 7, 12, 15]], scale: [0, 2, 3, 5, 7, 10], beat: 1.0, lead: 'cello', pad: 'deep', busy: 0.4 },
  },
};
for (const [id, t] of Object.entries(THEMES)) t.id = id;
export let theme = THEMES.sakura;
export const useTheme = id => (theme = THEMES[id] || THEMES.sakura);
