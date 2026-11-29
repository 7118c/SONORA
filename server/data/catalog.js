/**
 * SONORA demo catalog — original works.
 *
 * All artists, albums, tracks and lyrics in this file are fictional and were
 * written for SONORA. The audio is synthesized locally by
 * `server/scripts/generate-audio.mjs` (see docs/AUDIO.md), so nothing here
 * depends on third-party copyrighted material.
 *
 * Each track carries the "recipe" used by the synthesizer: tempo, key, mode,
 * chord progression and a style preset. Metadata and audio stay in sync
 * because both come from this single source of truth.
 */

export const genres = [
  'Synthwave', 'Electronic', 'Indie Pop', 'Lo-Fi', 'Ambient', 'Cinematic',
  'Jazz', 'Neo-Soul', 'Deep House', 'Acoustic', 'Dream Pop', 'Downtempo',
  'Modern Classical',
];

export const artists = [
  {
    id: 'neon-harbor',
    name: 'Neon Harbor',
    genres: ['Synthwave', 'Electronic'],
    accent: '#22d3ee',
    bio: 'Analog synths, midnight highways and chrome reflections. Neon Harbor records live to tape in a converted shipping container on the coast.',
  },
  {
    id: 'kaito-mori',
    name: 'Kaito Mori',
    genres: ['Lo-Fi', 'Downtempo'],
    accent: '#a3e635',
    bio: 'Bedroom producer sampling rain, tape hiss and half-remembered piano lessons. Records between 1am and 4am.',
  },
  {
    id: 'vela-drift',
    name: 'Vela Drift',
    genres: ['Ambient', 'Cinematic'],
    accent: '#818cf8',
    bio: 'Slow-moving soundscapes built from bowed guitar and long reverb tails. Music for planetariums and long train rides.',
  },
  {
    id: 'paper-lanterns',
    name: 'Paper Lanterns',
    genres: ['Indie Pop', 'Dream Pop'],
    accent: '#fbbf24',
    bio: 'Four friends, one very small rehearsal room, and a shared love of warm choruses.',
  },
  {
    id: 'sable-sun',
    name: 'Sable Sun',
    genres: ['Deep House', 'Electronic'],
    accent: '#f472b6',
    bio: 'Sunrise terrace sets and patient, rolling grooves. Sable Sun has been DJing since the cassette era.',
  },
  {
    id: 'basalt-club',
    name: 'The Basalt Club',
    genres: ['Jazz', 'Neo-Soul'],
    accent: '#fb923c',
    bio: 'A rotating quartet playing late sets in a basement with excellent acoustics and terrible chairs.',
  },
  {
    id: 'marisol-vega',
    name: 'Marisol Vega',
    genres: ['Acoustic', 'Indie Pop'],
    accent: '#f87171',
    bio: 'Songwriter with a nylon-string guitar and a notebook full of letters she never sent.',
  },
  {
    id: 'static-bloom',
    name: 'Static Bloom',
    genres: ['Dream Pop', 'Electronic'],
    accent: '#c084fc',
    bio: 'Guitars through seven pedals, vocals buried exactly where they should be.',
  },
  {
    id: 'orbit-theory',
    name: 'Orbit Theory',
    genres: ['Downtempo', 'Electronic'],
    accent: '#34d399',
    bio: 'Beat-driven instrumentals assembled from field recordings and broken drum machines.',
  },
  {
    id: 'lumen-fields',
    name: 'Lumen Fields',
    genres: ['Modern Classical', 'Ambient'],
    accent: '#e2e8f0',
    bio: 'Solo piano pieces written for empty rooms and the people who sit in them.',
  },
];

export const albums = [
  { id: 'midnight-motors', title: 'Midnight Motors', artistId: 'neon-harbor', genre: 'Synthwave', year: 2024, style: 'synthwave', accent: '#0ea5e9' },
  { id: 'afterglow-drive', title: 'Afterglow Drive', artistId: 'neon-harbor', genre: 'Synthwave', year: 2025, style: 'synthwave2', accent: '#22d3ee' },
  { id: 'rain-window', title: 'Rain Window', artistId: 'kaito-mori', genre: 'Lo-Fi', year: 2024, style: 'lofi', accent: '#84cc16' },
  { id: 'rooftop-sessions', title: 'Rooftop Sessions', artistId: 'kaito-mori', genre: 'Lo-Fi', year: 2025, style: 'lofi', accent: '#65a30d' },
  { id: 'weightless', title: 'Weightless', artistId: 'vela-drift', genre: 'Ambient', year: 2023, style: 'ambient', accent: '#6366f1' },
  { id: 'aurora-field', title: 'Aurora Field', artistId: 'vela-drift', genre: 'Cinematic', year: 2025, style: 'cinematic', accent: '#818cf8' },
  { id: 'slow-light', title: 'Slow Light', artistId: 'paper-lanterns', genre: 'Indie Pop', year: 2025, style: 'indie', accent: '#f59e0b' },
  { id: 'terrace', title: 'Terrace', artistId: 'sable-sun', genre: 'Deep House', year: 2024, style: 'house', accent: '#ec4899' },
  { id: 'deep-current', title: 'Deep Current', artistId: 'sable-sun', genre: 'Deep House', year: 2026, style: 'house', accent: '#db2777' },
  { id: 'blue-hour', title: 'Blue Hour', artistId: 'basalt-club', genre: 'Jazz', year: 2023, style: 'jazz', accent: '#ea580c' },
  { id: 'late-set', title: 'Late Set', artistId: 'basalt-club', genre: 'Neo-Soul', year: 2025, style: 'jazz', accent: '#f97316' },
  { id: 'cartas-del-sur', title: 'Cartas del Sur', artistId: 'marisol-vega', genre: 'Acoustic', year: 2024, style: 'acoustic', accent: '#dc2626' },
  { id: 'static-bloom-lp', title: 'Static Bloom', artistId: 'static-bloom', genre: 'Dream Pop', year: 2025, style: 'dreampop', accent: '#a855f7' },
  { id: 'peripheral', title: 'Peripheral', artistId: 'orbit-theory', genre: 'Downtempo', year: 2024, style: 'downtempo', accent: '#10b981' },
  { id: 'paper-rooms', title: 'Paper Rooms', artistId: 'lumen-fields', genre: 'Modern Classical', year: 2026, style: 'classical', accent: '#cbd5e1' },
];

/**
 * Track recipes.
 * bpm / key / mode / prog drive the synthesizer; durationBars shapes length.
 */
export const tracks = [
  // Neon Harbor — Midnight Motors
  { id: 'chrome-highway', title: 'Chrome Highway', albumId: 'midnight-motors', bpm: 108, key: 'A', mode: 'minor', prog: 'minorPop', bars: 32, seed: 1001, popularity: 92, lyrics: true },
  { id: 'tail-light-ghost', title: 'Tail Light Ghost', albumId: 'midnight-motors', bpm: 100, key: 'D', mode: 'minor', prog: 'minorEpic', bars: 32, seed: 1002, popularity: 78 },
  { id: 'signal-fade', title: 'Signal Fade', albumId: 'midnight-motors', bpm: 116, key: 'F', mode: 'dorian', prog: 'modal', bars: 32, seed: 1003, popularity: 64 },
  { id: 'carbon-dawn', title: 'Carbon Dawn', albumId: 'afterglow-drive', bpm: 104, key: 'C', mode: 'minor', prog: 'minorPop', bars: 34, seed: 1004, popularity: 88, lyrics: true },
  { id: 'sunset-interchange', title: 'Sunset Interchange', albumId: 'afterglow-drive', bpm: 112, key: 'G', mode: 'mixolydian', prog: 'majorUplift', bars: 32, seed: 1005, popularity: 71 },
  { id: 'afterglow', title: 'Afterglow', albumId: 'afterglow-drive', bpm: 96, key: 'E', mode: 'minor', prog: 'minorEpic', bars: 34, seed: 1006, popularity: 95, releasedDaysAgo: 6 },

  // Kaito Mori — Rain Window / Rooftop Sessions
  { id: 'rain-on-glass', title: 'Rain on Glass', albumId: 'rain-window', bpm: 74, key: 'E', mode: 'minor', prog: 'lofi', bars: 28, seed: 2001, popularity: 90, lyrics: true },
  { id: 'three-am-study', title: '3AM Study', albumId: 'rain-window', bpm: 78, key: 'A', mode: 'dorian', prog: 'jazz', bars: 28, seed: 2002, popularity: 84 },
  { id: 'paper-cup', title: 'Paper Cup', albumId: 'rain-window', bpm: 72, key: 'B', mode: 'minor', prog: 'lofi', bars: 26, seed: 2003, popularity: 58 },
  { id: 'rooftop-tape', title: 'Rooftop Tape', albumId: 'rooftop-sessions', bpm: 80, key: 'D', mode: 'minor', prog: 'lofi', bars: 28, seed: 2004, popularity: 82 },
  { id: 'laundry-day', title: 'Laundry Day', albumId: 'rooftop-sessions', bpm: 76, key: 'G', mode: 'major', prog: 'majorUplift', bars: 26, seed: 2005, popularity: 61, releasedDaysAgo: 13 },

  // Vela Drift — Weightless / Aurora Field
  { id: 'weightless-pt1', title: 'Weightless, Pt. I', albumId: 'weightless', bpm: 60, key: 'C', mode: 'lydian', prog: 'modal', bars: 20, seed: 3001, popularity: 74 },
  { id: 'drift-compass', title: 'Drift Compass', albumId: 'weightless', bpm: 64, key: 'F', mode: 'major', prog: 'modal', bars: 20, seed: 3002, popularity: 55 },
  { id: 'aurora-field-i', title: 'Aurora Field I', albumId: 'aurora-field', bpm: 68, key: 'A', mode: 'lydian', prog: 'majorUplift', bars: 24, seed: 3003, popularity: 87, lyrics: true },
  { id: 'solar-wind', title: 'Solar Wind', albumId: 'aurora-field', bpm: 72, key: 'D', mode: 'minor', prog: 'minorEpic', bars: 26, seed: 3004, popularity: 69, releasedDaysAgo: 21 },

  // Paper Lanterns — Slow Light
  { id: 'slow-light', title: 'Slow Light', albumId: 'slow-light', bpm: 102, key: 'G', mode: 'major', prog: 'majorUplift', bars: 32, seed: 4001, popularity: 93, lyrics: true },
  { id: 'kitchen-disco', title: 'Kitchen Disco', albumId: 'slow-light', bpm: 118, key: 'C', mode: 'major', prog: 'majorUplift', bars: 30, seed: 4002, popularity: 76 },
  { id: 'borrowed-jacket', title: 'Borrowed Jacket', albumId: 'slow-light', bpm: 94, key: 'E', mode: 'mixolydian', prog: 'majorUplift', bars: 30, seed: 4003, popularity: 67 },
  { id: 'golden-hour', title: 'Golden Hour', albumId: 'slow-light', bpm: 88, key: 'A', mode: 'major', prog: 'majorUplift', bars: 30, seed: 4004, popularity: 81, releasedDaysAgo: 3 },

  // Sable Sun — Terrace / Deep Current
  { id: 'terrace-morning', title: 'Terrace Morning', albumId: 'terrace', bpm: 122, key: 'F', mode: 'minor', prog: 'minorPop', bars: 34, seed: 5001, popularity: 89 },
  { id: 'glass-of-water', title: 'Glass of Water', albumId: 'terrace', bpm: 124, key: 'A', mode: 'dorian', prog: 'modal', bars: 34, seed: 5002, popularity: 72 },
  { id: 'deep-current', title: 'Deep Current', albumId: 'deep-current', bpm: 120, key: 'D', mode: 'minor', prog: 'minorPop', bars: 36, seed: 5003, popularity: 85, releasedDaysAgo: 9 },
  { id: 'undertow', title: 'Undertow', albumId: 'deep-current', bpm: 126, key: 'G', mode: 'minor', prog: 'minorEpic', bars: 34, seed: 5004, popularity: 63 },

  // The Basalt Club — Blue Hour / Late Set
  { id: 'blue-hour-waltz', title: 'Blue Hour Waltz', albumId: 'blue-hour', bpm: 132, key: 'C', mode: 'minor', prog: 'jazz', bars: 30, seed: 6001, popularity: 70 },
  { id: 'smoke-ring', title: 'Smoke Ring', albumId: 'blue-hour', bpm: 96, key: 'F', mode: 'dorian', prog: 'jazz', bars: 30, seed: 6002, popularity: 59 },
  { id: 'last-call', title: 'Last Call', albumId: 'late-set', bpm: 88, key: 'Bb', mode: 'major', prog: 'jazz', bars: 28, seed: 6003, popularity: 77, lyrics: true, releasedDaysAgo: 27 },
  { id: 'velvet-hours', title: 'Velvet Hours', albumId: 'late-set', bpm: 92, key: 'Eb', mode: 'dorian', prog: 'jazz', bars: 30, seed: 6004, popularity: 66 },

  // Marisol Vega — Cartas del Sur
  { id: 'cartas-del-sur', title: 'Cartas del Sur', albumId: 'cartas-del-sur', bpm: 84, key: 'A', mode: 'minor', prog: 'minorPop', bars: 28, seed: 7001, popularity: 86, lyrics: true },
  { id: 'mar-abierto', title: 'Mar Abierto', albumId: 'cartas-del-sur', bpm: 78, key: 'D', mode: 'major', prog: 'majorUplift', bars: 28, seed: 7002, popularity: 73 },
  { id: 'nylon-summer', title: 'Nylon Summer', albumId: 'cartas-del-sur', bpm: 90, key: 'G', mode: 'major', prog: 'majorUplift', bars: 26, seed: 7003, popularity: 52 },

  // Static Bloom
  { id: 'hologram', title: 'Hologram', albumId: 'static-bloom-lp', bpm: 110, key: 'E', mode: 'minor', prog: 'minorEpic', bars: 32, seed: 8001, popularity: 91, lyrics: true },
  { id: 'soft-static', title: 'Soft Static', albumId: 'static-bloom-lp', bpm: 104, key: 'A', mode: 'dorian', prog: 'modal', bars: 32, seed: 8002, popularity: 68 },
  { id: 'violet-noise', title: 'Violet Noise', albumId: 'static-bloom-lp', bpm: 98, key: 'C', mode: 'minor', prog: 'minorPop', bars: 30, seed: 8003, popularity: 60, releasedDaysAgo: 17 },

  // Orbit Theory — Peripheral
  { id: 'peripheral', title: 'Peripheral', albumId: 'peripheral', bpm: 90, key: 'D', mode: 'dorian', prog: 'lofi', bars: 30, seed: 9001, popularity: 80 },
  { id: 'low-orbit', title: 'Low Orbit', albumId: 'peripheral', bpm: 86, key: 'F', mode: 'minor', prog: 'modal', bars: 30, seed: 9002, popularity: 65 },
  { id: 'satellite-rain', title: 'Satellite Rain', albumId: 'peripheral', bpm: 82, key: 'B', mode: 'minor', prog: 'lofi', bars: 28, seed: 9003, popularity: 57, releasedDaysAgo: 30 },

  // Lumen Fields — Paper Rooms
  { id: 'paper-rooms', title: 'Paper Rooms', albumId: 'paper-rooms', bpm: 66, key: 'A', mode: 'minor', prog: 'modal', bars: 22, seed: 1101, popularity: 79 },
  { id: 'window-seat', title: 'Window Seat', albumId: 'paper-rooms', bpm: 70, key: 'C', mode: 'major', prog: 'majorUplift', bars: 22, seed: 1102, popularity: 62, releasedDaysAgo: 2 },
  { id: 'small-hours', title: 'Small Hours', albumId: 'paper-rooms', bpm: 62, key: 'E', mode: 'minor', prog: 'modal', bars: 20, seed: 1103, popularity: 54 },
];

/** Timed lyrics (seconds → line) for tracks flagged with `lyrics: true`. */
export const lyrics = {
  'chrome-highway': [
    [0.0, 'Chrome highway, sodium light'],
    [7.5, 'Counting exits in the night'],
    [15.0, 'Every mirror holds a town'],
    [22.5, "I'm not slowing down"],
    [30.0, 'Headlights writing on the glass'],
    [37.5, 'All the miles that we let pass'],
    [45.0, 'Radio is mostly rain'],
    [52.5, "I'd do it all again"],
  ],
  'carbon-dawn': [
    [0.0, 'Carbon dawn on the overpass'],
    [8.0, 'Coffee cooling in the dash'],
    [16.0, 'You said the future felt too near'],
    [24.0, 'I said, drive until it clears'],
    [32.0, 'Afterglow, afterglow'],
    [40.0, 'Tell me where the cold winds go'],
  ],
  'afterglow': [
    [0.0, 'Afterglow, stay a little longer'],
    [8.0, 'Let the night get a little stronger'],
    [16.0, 'Every light is a low refrain'],
    [24.0, 'Turning circles in the rain'],
    [32.0, 'Afterglow, afterglow'],
  ],
  'rain-on-glass': [
    [0.0, 'Rain on glass, a slow refrain'],
    [6.5, 'The kettle sighs and starts again'],
    [13.0, 'Somewhere a train forgets its line'],
    [19.5, 'And everything is fine'],
    [26.0, 'Nothing here needs fixing now'],
    [32.5, 'Just the hum and the window, somehow'],
  ],
  'aurora-field-i': [
    [0.0, 'Green light walking on the snow'],
    [9.0, 'Nothing here is in a hurry'],
    [18.0, 'Hold the cold a moment more'],
    [27.0, 'Let it blur the edges of the story'],
  ],
  'slow-light': [
    [0.0, 'Slow light through the kitchen door'],
    [7.0, 'Dust is dancing on the floor'],
    [14.0, 'You hum a song you barely know'],
    [21.0, 'And I let the morning go'],
    [28.0, 'Slow light, slow light'],
    [35.0, 'Stay with me a little longer tonight'],
    [42.0, 'We were never in a rush'],
    [49.0, 'Just the quiet, just the hush'],
  ],
  'last-call': [
    [0.0, 'Last call, the glasses ring'],
    [8.0, 'The band is packing up the strings'],
    [16.0, 'One more tune before the door'],
    [24.0, 'One more reason to ignore'],
    [32.0, 'That the evening had to end'],
  ],
  'cartas-del-sur': [
    [0.0, 'Escribo cartas del sur'],
    [8.0, 'Con tinta de un verano azul'],
    [16.0, 'Y en cada línea que no envié'],
    [24.0, 'Guardé un pedazo de tu piel'],
    [32.0, 'Mar abierto, llévame'],
  ],
  'hologram': [
    [0.0, 'You are a hologram of someone I knew'],
    [8.0, 'Flickering softly in a blue-lit room'],
    [16.0, 'I keep the volume low so I can hear'],
    [24.0, 'The static where you used to appear'],
    [32.0, 'Soft static, soft static'],
  ],
  'golden-hour': [
    [0.0, 'Golden hour on the avenue'],
    [7.0, 'Every window turning gold'],
    [14.0, "If I'm going to be somebody's news"],
    [21.0, "Let it be somebody's old"],
  ],
};

export const playlists = [
  {
    id: 'late-night-drive',
    title: 'Late Night Drive',
    description: 'Sodium lights, empty lanes, and a synth that never sleeps.',
    owner: 'SONORA',
    featured: true,
    accent: '#0ea5e9',
    tracks: ['chrome-highway', 'carbon-dawn', 'afterglow', 'sunset-interchange', 'tail-light-ghost', 'hologram', 'deep-current'],
  },
  {
    id: 'focus-flow',
    title: 'Focus Flow',
    description: 'Low-key instrumentals for deep work. No vocals, no drama.',
    owner: 'SONORA',
    featured: true,
    accent: '#84cc16',
    tracks: ['rain-on-glass', 'three-am-study', 'rooftop-tape', 'peripheral', 'paper-rooms', 'window-seat', 'low-orbit'],
  },
  {
    id: 'sunrise-terrace',
    title: 'Sunrise Terrace',
    description: 'Patient house grooves for the first coffee of the day.',
    owner: 'SONORA',
    featured: true,
    accent: '#f472b6',
    tracks: ['terrace-morning', 'glass-of-water', 'deep-current', 'undertow', 'kitchen-disco'],
  },
  {
    id: 'slow-sunday',
    title: 'Slow Sunday',
    description: 'Acoustic warmth, nylon strings and unhurried mornings.',
    owner: 'SONORA',
    featured: true,
    accent: '#fbbf24',
    tracks: ['cartas-del-sur', 'mar-abierto', 'nylon-summer', 'slow-light', 'borrowed-jacket', 'golden-hour'],
  },
  {
    id: 'after-hours-jazz',
    title: 'After Hours Jazz',
    description: 'Basement clubs, brushed drums, last call.',
    owner: 'SONORA',
    featured: false,
    accent: '#fb923c',
    tracks: ['blue-hour-waltz', 'smoke-ring', 'last-call', 'velvet-hours'],
  },
  {
    id: 'ambient-drift',
    title: 'Ambient Drift',
    description: 'Long reverb tails for staring out of windows.',
    owner: 'SONORA',
    featured: true,
    accent: '#818cf8',
    tracks: ['weightless-pt1', 'drift-compass', 'aurora-field-i', 'solar-wind', 'small-hours'],
  },
];

export const featuredAlbumIds = ['afterglow-drive', 'slow-light', 'deep-current', 'paper-rooms', 'aurora-field'];

export function albumTracks(albumId) {
  return tracks.filter((t) => t.albumId === albumId);
}

export function resolveTrack(track) {
  const album = albums.find((a) => a.id === track.albumId);
  const artist = artists.find((a) => a.id === album.artistId);
  return { track, album, artist };
}

export function releaseDateFor(track, album) {
  const base = new Date(Date.UTC(album.year, 2, 14));
  if (track.releasedDaysAgo != null) {
    base.setTime(Date.UTC(album.year, 10, 20));
    base.setUTCDate(base.getUTCDate() - track.releasedDaysAgo);
  } else {
    const hash = [...track.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    base.setUTCDate(base.getUTCDate() + (hash % 120));
  }
  return base.toISOString().slice(0, 10);
}
