// Clubs, roles and lineups — all fictional. Trait modifiers stay within +/-8%.
// Each club: id, name, country, colours, crest glyph, style blurb, 5 attributes (0-100),
// trait modifiers applied to base stats (speed, technique, passing, defense, shooting).
export const ROLES = [
  { key: 'GK', name: 'Goalkeeper', number: 1, ability: 'Reflex Save', abilityDesc: 'Faster reactions, longer save reach' },
  { key: 'ANCHOR', name: 'Anchor', number: 4, ability: 'Shield & Intercept', abilityDesc: 'Protects the ball, wider interception' },
  { key: 'PLAYMAKER', name: 'Playmaker', number: 8, ability: 'Precision Pass', abilityDesc: 'Sharper, more accurate passes' },
  { key: 'WINGER', name: 'Winger', number: 7, ability: 'Burst Sprint', abilityDesc: 'Short speed burst, costs stamina' },
  { key: 'STRIKER', name: 'Striker', number: 9, ability: 'Power Shot', abilityDesc: 'Harder, faster shots' },
];

// R5 item 8 — FORMATIONS: per-role kick-off/anchor offsets along the team's
// attack direction (x only; GK never moves — his line is sacred). Balanced is
// exactly the old shape (all offsets 0), so the default match is unchanged.
export const FORMATIONS = [
  { key: 'balanced', name: 'Balanced', shape: '1-2-1', desc: 'Even shape — the default line-up.', offsets: {} },
  { key: 'defensive', name: 'Defensive', shape: '2-1-1', desc: 'Two deep, one up — hard to break down.', offsets: { ANCHOR: { x: -3 }, PLAYMAKER: { x: -3 }, WINGER: { x: -4 }, STRIKER: { x: -2 } } },
  { key: 'attacking', name: 'Attacking', shape: '1-1-2', desc: 'Push up — wingers and striker high.', offsets: { ANCHOR: { x: 2 }, PLAYMAKER: { x: 3 }, WINGER: { x: 3 }, STRIKER: { x: 3 } } },
];
export function formationByKey(k) { return FORMATIONS.find((f) => f.key === k) || FORMATIONS[0]; }

// R5 item 8 — STRATEGIES: team instructions that steer decideAI (ai.js).
// Balanced is exactly the old behaviour.
export const STRATEGIES = [
  { key: 'balanced', name: 'Balanced', desc: 'Even press, even shape.' },
  { key: 'attacking', name: 'Attacking', desc: 'High press, early shots, forward runs.' },
  { key: 'defensive', name: 'Defensive', desc: 'Deep shape, tight marking, patient build-up.' },
];
export function strategyByKey(k) { return STRATEGIES.find((s) => s.key === k) || STRATEGIES[0]; }

// R5 item 8 — PER-PLAYER STATS: club attrs +/- role delta, clamped 60-96.
// The club card still shows club attrs; the lineup shows each player's own
// numbers, and topSpeed in main.js is derived from stats.speed.
const ROLE_STAT_DELTA = {
  GK: { speed: -4, technique: -2, passing: -4, defense: 8, shooting: -10 },
  ANCHOR: { speed: 0, technique: 0, passing: 2, defense: 6, shooting: -4 },
  PLAYMAKER: { speed: 0, technique: 6, passing: 6, defense: -2, shooting: 0 },
  WINGER: { speed: 6, technique: 2, passing: 0, defense: -4, shooting: 2 },
  STRIKER: { speed: 2, technique: 0, passing: -2, defense: -6, shooting: 8 },
};
export function playerStats(club, roleKey) {
  const d = ROLE_STAT_DELTA[roleKey] || {};
  const out = {};
  for (const a of ['speed', 'technique', 'passing', 'defense', 'shooting']) {
    out[a] = Math.max(60, Math.min(96, club.attrs[a] + (d[a] || 0)));
  }
  return out;
}

export const CLUBS = [
  { id: 'rio', name: 'Rio Voltage', short: 'RIO', country: 'Brazil', crest: '⚡', primary: '#00c853', secondary: '#ffd600', accent: '#0d47a1', style: 'Creative flair, dribbling and quick combinations.', attrs: { speed: 82, technique: 84, passing: 78, defense: 76, shooting: 80 }, traits: { dribble: 1.06, agility: 1.05 } },
  { id: 'eclipse', name: 'Buenos Aires Eclipse', short: 'ECL', country: 'Argentina', crest: '🌑', primary: '#29b6f6', secondary: '#ffffff', accent: '#0d1b4c', style: 'Technical close control and clever attacking moves.', attrs: { speed: 76, technique: 84, passing: 84, defense: 76, shooting: 82 }, traits: { control: 1.06, passing: 1.05 } },
  { id: 'ironhawks', name: 'London Ironhawks', short: 'IRN', country: 'England', crest: '🦅', primary: '#1e40af', secondary: '#ffffff', accent: '#dc2626', style: 'High pressing, fast transitions, direct attack.', attrs: { speed: 84, technique: 76, passing: 76, defense: 84, shooting: 78 }, traits: { pressing: 1.07, stamina: 1.05 } },
  { id: 'solstice', name: 'Barcelona Solstice', short: 'SOL', country: 'Spain', crest: '☀️', primary: '#b91c1c', secondary: '#fbbf24', accent: '#172554', style: 'Possession football, passing triangles, smart movement.', attrs: { speed: 76, technique: 84, passing: 84, defense: 76, shooting: 76 }, traits: { passing: 1.07, support: 1.05 } },
  { id: 'blitz', name: 'Berlin Blitz', short: 'BLZ', country: 'Germany', crest: '⛈️', primary: '#111827', secondary: '#ef4444', accent: '#fbbf24', style: 'Organised, disciplined, ruthless on the counter.', attrs: { speed: 80, technique: 76, passing: 80, defense: 84, shooting: 80 }, traits: { defense: 1.06, stamina: 1.06 } },
  { id: 'vipers', name: 'Milano Vipers', short: 'VIP', country: 'Italy', crest: '🐍', primary: '#059669', secondary: '#ffffff', accent: '#be123c', style: 'Defensive discipline, tactical shape, lethal counters.', attrs: { speed: 76, technique: 80, passing: 78, defense: 84, shooting: 76 }, traits: { defense: 1.08, intercept: 1.06 } },
  { id: 'nova', name: 'Paris Nova', short: 'NOV', country: 'France', crest: '✦', primary: '#172554', secondary: '#ffffff', accent: '#38bdf8', style: 'Explosive speed and dynamic individual play.', attrs: { speed: 84, technique: 82, passing: 76, defense: 76, shooting: 84 }, traits: { speed: 1.07, acceleration: 1.06 } },
  { id: 'orbit', name: 'Amsterdam Orbit', short: 'ORB', country: 'Netherlands', crest: '🪐', primary: '#f97316', secondary: '#ffffff', accent: '#172554', style: 'Positional play, space creation, team rotation.', attrs: { speed: 80, technique: 84, passing: 84, defense: 76, shooting: 78 }, traits: { movement: 1.06, passing: 1.05 } },
];

const FIRST = ['Leo', 'Kai', 'Marco', 'Dario', 'Felix', 'Ravi', 'Noah', 'Tomas', 'Ezra', 'Milo', 'Hugo', 'Iker', 'Sven', 'Luca', 'Omar', 'Rene'];
const LAST = ['Costa', 'Vega', 'Moreau', 'Silva', 'Keller', 'Rossi', 'Dubois', 'Larsen', 'Fontaine', 'Mendez', 'Okafor', 'Petrov', 'Nakamura', 'Ferrara', 'Berg', 'Duarte'];

// Deterministic-ish lineup names per club (seeded by club index, no network).
// R5 item 8: each slot now also carries its own stats + a starting condition
// of 100 (FIT) — shown in the select lineup and live in the HUD.
export function lineupFor(clubIndex) {
  const club = CLUBS[clubIndex];
  return ROLES.map((role, i) => {
    const f = FIRST[(clubIndex * 5 + i * 3) % FIRST.length];
    const l = LAST[(clubIndex * 7 + i * 5 + 2) % LAST.length];
    return { role: role.key, roleName: role.name, number: role.number, name: `${f} ${l}`, ability: role.ability, stats: playerStats(club, role.key), condition: 100 };
  });
}

export function clubById(id) { return CLUBS.find((c) => c.id === id) || CLUBS[0]; }
