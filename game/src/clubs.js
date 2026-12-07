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

export const CLUBS = [
  { id: 'rio', name: 'Rio Voltage', short: 'RIO', country: 'Brazil', crest: '⚡', primary: '#00c853', secondary: '#ffd600', accent: '#0d47a1', style: 'Creative flair, dribbling and quick combinations.', attrs: { speed: 82, technique: 90, passing: 78, defense: 68, shooting: 80 }, traits: { dribble: 1.06, agility: 1.05 } },
  { id: 'eclipse', name: 'Buenos Aires Eclipse', short: 'ECL', country: 'Argentina', crest: '🌑', primary: '#29b6f6', secondary: '#ffffff', accent: '#0d1b4c', style: 'Technical close control and clever attacking moves.', attrs: { speed: 76, technique: 92, passing: 86, defense: 70, shooting: 82 }, traits: { control: 1.06, passing: 1.05 } },
  { id: 'ironhawks', name: 'London Ironhawks', short: 'IRN', country: 'England', crest: '🦅', primary: '#1e40af', secondary: '#ffffff', accent: '#dc2626', style: 'High pressing, fast transitions, direct attack.', attrs: { speed: 84, technique: 74, passing: 76, defense: 84, shooting: 78 }, traits: { pressing: 1.07, stamina: 1.05 } },
  { id: 'solstice', name: 'Barcelona Solstice', short: 'SOL', country: 'Spain', crest: '☀️', primary: '#b91c1c', secondary: '#fbbf24', accent: '#172554', style: 'Possession football, passing triangles, smart movement.', attrs: { speed: 74, technique: 88, passing: 92, defense: 76, shooting: 76 }, traits: { passing: 1.07, support: 1.05 } },
  { id: 'blitz', name: 'Berlin Blitz', short: 'BLZ', country: 'Germany', crest: '⛈️', primary: '#111827', secondary: '#ef4444', accent: '#fbbf24', style: 'Organised, disciplined, ruthless on the counter.', attrs: { speed: 80, technique: 76, passing: 80, defense: 88, shooting: 80 }, traits: { defense: 1.06, stamina: 1.06 } },
  { id: 'vipers', name: 'Milano Vipers', short: 'VIP', country: 'Italy', crest: '🐍', primary: '#059669', secondary: '#ffffff', accent: '#be123c', style: 'Defensive discipline, tactical shape, lethal counters.', attrs: { speed: 76, technique: 80, passing: 78, defense: 90, shooting: 76 }, traits: { defense: 1.08, intercept: 1.06 } },
  { id: 'nova', name: 'Paris Nova', short: 'NOV', country: 'France', crest: '✦', primary: '#172554', secondary: '#ffffff', accent: '#38bdf8', style: 'Explosive speed and dynamic individual play.', attrs: { speed: 92, technique: 82, passing: 76, defense: 70, shooting: 84 }, traits: { speed: 1.07, acceleration: 1.06 } },
  { id: 'orbit', name: 'Amsterdam Orbit', short: 'ORB', country: 'Netherlands', crest: '🪐', primary: '#f97316', secondary: '#ffffff', accent: '#172554', style: 'Positional play, space creation, team rotation.', attrs: { speed: 80, technique: 84, passing: 88, defense: 74, shooting: 78 }, traits: { movement: 1.06, passing: 1.05 } },
];

const FIRST = ['Leo', 'Kai', 'Marco', 'Dario', 'Felix', 'Ravi', 'Noah', 'Tomas', 'Ezra', 'Milo', 'Hugo', 'Iker', 'Sven', 'Luca', 'Omar', 'Rene'];
const LAST = ['Costa', 'Vega', 'Moreau', 'Silva', 'Keller', 'Rossi', 'Dubois', 'Larsen', 'Fontaine', 'Mendez', 'Okafor', 'Petrov', 'Nakamura', 'Ferrara', 'Berg', 'Duarte'];

// Deterministic-ish lineup names per club (seeded by club index, no network).
export function lineupFor(clubIndex) {
  return ROLES.map((role, i) => {
    const f = FIRST[(clubIndex * 5 + i * 3) % FIRST.length];
    const l = LAST[(clubIndex * 7 + i * 5 + 2) % LAST.length];
    return { role: role.key, roleName: role.name, number: role.number, name: `${f} ${l}`, ability: role.ability };
  });
}

export function clubById(id) { return CLUBS.find((c) => c.id === id) || CLUBS[0]; }
