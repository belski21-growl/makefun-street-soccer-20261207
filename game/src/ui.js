// DOM UI: screens, club selection cards, HUD updates, minimap, banners, toasts.
import { CLUBS, lineupFor, FORMATIONS, STRATEGIES } from './clubs.js';

const $ = (id) => document.getElementById(id);

// Pick a text colour readable on the dark scoreboard: the club primary unless
// it is too dark, in which case fall back to the secondary.
function readableOnDark(primary, secondary) {
  const hex = primary.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.28 ? primary : secondary;
}

// G1: drawn club crest — shield canvas per club (shield + symbol + initials),
// replacing the single emoji glyph on the select cards. No external assets.
function crestDataURL(club) {
  const c = document.createElement('canvas'); c.width = 96; c.height = 112;
  const g = c.getContext('2d');
  // shield outline
  g.beginPath();
  g.moveTo(8, 6); g.lineTo(88, 6); g.lineTo(88, 58);
  g.quadraticCurveTo(88, 92, 48, 106); g.quadraticCurveTo(8, 92, 8, 58);
  g.closePath();
  g.fillStyle = club.primary; g.fill();
  g.lineWidth = 5; g.strokeStyle = club.secondary; g.stroke();
  g.save(); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, 0, 96, 30);
  // symbol per club (simple drawn shapes, all original)
  g.fillStyle = club.secondary; g.strokeStyle = club.secondary; g.lineWidth = 4;
  const cx = 48, cy = 46;
  if (club.id === 'rio') { // lightning bolt
    g.beginPath(); g.moveTo(56, 14); g.lineTo(34, 52); g.lineTo(46, 52); g.lineTo(40, 80); g.lineTo(64, 42); g.lineTo(51, 42); g.closePath(); g.fill();
  } else if (club.id === 'eclipse') { // dark disc + crescent light
    g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.fillStyle = '#0d1b4c'; g.fill();
    g.beginPath(); g.arc(cx + 9, cy - 7, 18, 0, Math.PI * 2); g.fillStyle = club.primary; g.fill();
  } else if (club.id === 'ironhawks') { // hawk wings + head
    g.beginPath(); g.moveTo(cx, 30); g.lineTo(16, 58); g.lineTo(40, 54); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(cx, 30); g.lineTo(80, 58); g.lineTo(56, 54); g.closePath(); g.fill();
    g.beginPath(); g.arc(cx, 38, 9, 0, Math.PI * 2); g.fillStyle = club.accent; g.fill();
  } else if (club.id === 'solstice') { // sun + rays
    g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * 21, cy + Math.sin(a) * 21);
      g.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); g.stroke();
    }
  } else if (club.id === 'blitz') { // storm cloud + bolt
    g.fillStyle = '#dfe6ee';
    g.beginPath(); g.arc(36, 42, 12, 0, Math.PI * 2); g.arc(52, 36, 14, 0, Math.PI * 2); g.arc(64, 44, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbbf24';
    g.beginPath(); g.moveTo(54, 50); g.lineTo(42, 72); g.lineTo(50, 72); g.lineTo(46, 86); g.lineTo(60, 62); g.lineTo(52, 62); g.closePath(); g.fill();
  } else if (club.id === 'vipers') { // serpent S-curve
    g.strokeStyle = club.secondary; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(34, 20); g.bezierCurveTo(66, 30, 30, 48, 62, 62); g.bezierCurveTo(70, 66, 62, 74, 54, 74); g.stroke();
    g.fillStyle = club.accent; g.beginPath(); g.arc(34, 20, 6, 0, Math.PI * 2); g.fill();
  } else if (club.id === 'nova') { // four-point star
    g.beginPath();
    g.moveTo(cx, 14); g.quadraticCurveTo(cx + 5, cy - 5, 82, cy); g.quadraticCurveTo(cx + 5, cy + 5, cx, 78);
    g.quadraticCurveTo(cx - 5, cy + 5, 14, cy); g.quadraticCurveTo(cx - 5, cy - 5, cx, 14);
    g.closePath(); g.fill();
  } else { // orbit: planet + ring
    g.beginPath(); g.arc(cx, cy, 15, 0, Math.PI * 2); g.fill();
    g.strokeStyle = club.secondary; g.lineWidth = 4;
    g.beginPath(); g.ellipse(cx, cy, 30, 9, -0.4, 0, Math.PI * 2); g.stroke();
  }
  // initials at the foot of the shield
  g.fillStyle = '#ffffff'; g.font = '900 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 4; g.strokeText(club.short, cx, 92); g.fillText(club.short, cx, 92);
  g.restore();
  return c.toDataURL();
}

export class UI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.homePick = null; this.awayPick = null;
    // R5 item 8: your club's tactics — formation + strategy, picked here.
    this.formation = 'balanced'; this.strategy = 'balanced';
    this.buildClubGrid();
    this.buildTactics();
    $('btn-play').onclick = () => { this.cb.onSound('click'); this.show('select'); };
    $('btn-howto').onclick = () => { this.cb.onSound('click'); this.show('howto'); };
    $('btn-settings').onclick = () => { this.cb.onSound('click'); this.show('settings'); };
    $('btn-credits').onclick = () => { this.cb.onSound('click'); this.show('credits'); };
    $('btn-howto-back').onclick = () => { this.cb.onSound('click'); this.show('menu'); };
    $('btn-settings-back').onclick = () => { this.cb.onSound('click'); this.show('menu'); };
    $('btn-credits-back').onclick = () => { this.cb.onSound('click'); this.show('menu'); };
    $('btn-back-menu').onclick = () => { this.cb.onSound('click'); this.show('menu'); };
    $('btn-start-match').onclick = () => { this.cb.onSound('click'); this.cb.onStartMatch(this.homePick, this.awayPick); };
    $('btn-resume').onclick = () => { this.cb.onSound('click'); this.cb.onResume(); };
    $('btn-quit-menu').onclick = () => { this.cb.onSound('click'); this.cb.onQuitToMenu(); };
    $('btn-rematch').onclick = () => { this.cb.onSound('click'); this.cb.onRematch(); };
    $('btn-results-menu').onclick = () => { this.cb.onSound('click'); this.show('select'); this.cb.onQuitToMenu(true); };
    $('set-master').oninput = (e) => this.cb.onVolume('master', e.target.value / 100);
    $('set-sfx').oninput = (e) => this.cb.onVolume('sfx', e.target.value / 100);
    $('set-crowd').oninput = (e) => this.cb.onVolume('crowd', e.target.value / 100);
    $('set-quality').onchange = (e) => this.cb.onQuality(e.target.value);
    $('set-autodemo').onchange = (e) => this.cb.onAutoDemo(e.target.checked);
  }
  show(name) {
    for (const id of ['menu', 'select', 'howto', 'settings', 'credits', 'pause', 'results']) $(id).classList.add('hidden');
    if (name) $(name).classList.remove('hidden');
    $('hud').classList.toggle('hidden', !(name === null || name === 'pause'));
    if (name === 'select') this.refreshPicks();
  }
  // R5 item 8: formation + strategy pickers on the select screen. Buttons
  // carry title tooltips with the shape/desc; the picked one gets .sel.
  buildTactics() {
    const mkRow = (rowId, list, current, onPick) => {
      const row = $(rowId);
      list.forEach((item) => {
        const b = document.createElement('button');
        b.className = 'tac-btn' + (item.key === current ? ' sel' : '');
        b.dataset.key = item.key;
        b.textContent = item.shape ? `${item.name} ${item.shape}` : item.name;
        b.title = item.desc;
        b.onclick = () => {
          this.cb.onSound('click');
          onPick(item.key);
          row.querySelectorAll('.tac-btn').forEach((x) => x.classList.toggle('sel', x.dataset.key === item.key));
        };
        row.appendChild(b);
      });
    };
    mkRow('formation-row', FORMATIONS, this.formation, (k) => { this.formation = k; this.cb.onFormation(k); });
    mkRow('strategy-row', STRATEGIES, this.strategy, (k) => { this.strategy = k; this.cb.onStrategy(k); });
  }
  buildClubGrid() {    const grid = $('club-grid');
    CLUBS.forEach((club, i) => {
      const card = document.createElement('div');
      card.className = 'club-card'; card.dataset.id = club.id;
      card.style.borderTop = `4px solid ${club.primary}`;
      const attrs = ['speed', 'technique', 'passing', 'defense', 'shooting']
        .map((a) => `<div class="attr"><span>${a.slice(0, 4).toUpperCase()}</span><div class="bar"><i style="width:${club.attrs[a]}%"></i></div>${club.attrs[a]}</div>`).join('');
      card.innerHTML = `<img class="club-crest-img" src="${crestDataURL(club)}" alt="${club.name} crest"><div class="club-name">${club.name}</div>
        <div class="club-country">${club.country} · ${club.short}</div>
        <div class="club-style">${club.style}</div>${attrs}`;
      card.onclick = () => { this.cb.onSound('click'); this.pick(i); };
      grid.appendChild(card);
    });
  }
  pick(i) {
    if (this.homePick === null) { this.homePick = i; }
    else if (this.awayPick === null && i !== this.homePick) { this.awayPick = i; }
    else if (i !== this.homePick && i !== this.awayPick) { this.awayPick = i; }
    else if (i === this.awayPick) { this.awayPick = null; }
    else if (i === this.homePick) { this.homePick = null; this.awayPick = null; }
    this.refreshPicks();
  }
  refreshPicks() {
    document.querySelectorAll('.club-card').forEach((card) => {
      card.classList.remove('picked-home', 'picked-away');
      if (CLUBS.indexOf(CLUBS.find((c) => c.id === card.dataset.id)) === this.homePick) card.classList.add('picked-home');
      if (CLUBS.indexOf(CLUBS.find((c) => c.id === card.dataset.id)) === this.awayPick) card.classList.add('picked-away');
    });
    $('sel-home-name').textContent = this.homePick === null ? '— pick a club' : CLUBS[this.homePick].name;
    $('sel-away-name').textContent = this.awayPick === null ? '— pick an opponent' : CLUBS[this.awayPick].name;
    // G3: five-player lineup (number + name + role) under each picked club.
    // R5 item 8: each player's own stats + condition (FIT at kick-off).
    const lineupHTML = (i) => i === null ? '' : lineupFor(i)
      .map((l) => `<div>#${l.number} ${l.name} — ${l.roleName} · SPD ${l.stats.speed} PAS ${l.stats.passing} SHO ${l.stats.shooting} · FIT ${l.condition}%</div>`).join('');
    $('sel-home-lineup').innerHTML = lineupHTML(this.homePick);
    $('sel-away-lineup').innerHTML = lineupHTML(this.awayPick);
    $('btn-start-match').disabled = !(this.homePick !== null && this.awayPick !== null);
  }
  setScoreboard(homeClub, awayClub, hs, as, clock) {
    $('sb-home-name').textContent = homeClub.name.toUpperCase();
    $('sb-away-name').textContent = awayClub.name.toUpperCase();
    // R3 HUD: drawn crest next to each club name (crestDataURL from G1).
    // Cached per club — setScoreboard runs every frame, data URLs do not.
    if (this._sbHomeClub !== homeClub) { this._sbHomeClub = homeClub; $('sb-home-crest').src = crestDataURL(homeClub); }
    if (this._sbAwayClub !== awayClub) { this._sbAwayClub = awayClub; $('sb-away-crest').src = crestDataURL(awayClub); }
    $('sb-home-name').style.color = readableOnDark(homeClub.primary, homeClub.secondary);
    $('sb-away-name').style.color = readableOnDark(awayClub.primary, awayClub.secondary);
    $('sb-home-score').textContent = hs;
    $('sb-away-score').textContent = as;
    // R4: clock is #sb-clock inside the SEPARATE #sb-clock-panel (index.html),
    // not inside #scoreboard — same id, new home.
    $('sb-clock').textContent = clock;
  }
  setBanner(text, cls = '') {
    const b = $('banner');
    if (!text) { b.classList.add('hidden'); return; }
    b.textContent = text; b.className = cls; b.classList.remove('hidden');
  }
  toast(text, ms = 2200) {
    const t = $('toast'); t.textContent = text; t.classList.remove('hidden');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.add('hidden'), ms);
  }
  setPlayerPanel(p, club) {
    if (!p) return;
    $('pp-number').textContent = p.roleNumber;
    $('pp-name').textContent = p.name;
    $('pp-role').textContent = `${p.roleName} · ${club.name}`;
    $('pp-stamina').style.width = `${Math.max(0, Math.round(p.stamina))}%`;
    // R5 item 8: live condition bar + label (Fresh / Tired / Exhausted).
    const cond = Math.max(0, Math.round(p.condition));
    $('pp-condition').style.width = `${cond}%`;
    $('pp-condition').style.background = cond >= 50
      ? 'linear-gradient(90deg, #ffd600, #7cfc00)'
      : cond >= 25 ? 'linear-gradient(90deg, #ff8c1a, #ffd600)' : 'linear-gradient(90deg, #ff3b30, #ff8c1a)';
    $('pp-cond').textContent = `Condition ${cond}% · ${cond >= 50 ? 'Fresh' : cond >= 25 ? 'Tired' : 'Exhausted'} · SPD ${p.stats.speed} SHO ${p.stats.shooting}`;
    const ab = $('pp-ability');
    if (p.abilityCd > 0) { ab.textContent = `SPACE — ${p.abilityName} · cooldown ${p.abilityCd.toFixed(0)}s`; $('ab-special').classList.add('cool'); $('ab-special').classList.remove('ready'); }
    else if (p.abilityT > 0) { ab.textContent = `SPACE — ${p.abilityName} · ACTIVE`; $('ab-special').classList.remove('cool'); $('ab-special').classList.add('ready'); }
    else { ab.textContent = `SPACE — ${p.abilityName} · ready`; $('ab-special').classList.remove('cool'); $('ab-special').classList.add('ready'); }
  }
  drawMinimap(players, ball) {
    const cv = $('minimap'); if (!cv) return;
    const g = cv.getContext('2d');
    g.fillStyle = '#0a142c'; g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = '#4de8ff'; g.lineWidth = 1; g.strokeRect(6, 6, cv.width - 12, cv.height - 12);
    g.beginPath(); g.moveTo(cv.width / 2, 6); g.lineTo(cv.width / 2, cv.height - 6); g.stroke();
    g.beginPath(); g.arc(cv.width / 2, cv.height / 2, 12, 0, Math.PI * 2); g.stroke();
    const X = (x) => 6 + ((x + 20) / 40) * (cv.width - 12);
    const Z = (z) => 6 + ((z + 10) / 20) * (cv.height - 12);
    // G13: goal markers — small boxes at each end (home cyan left, away orange right)
    g.fillStyle = '#00e5ff'; g.fillRect(2, Z(-3.2), 6, Z(3.2) - Z(-3.2));
    g.fillStyle = '#ff8c1a'; g.fillRect(cv.width - 8, Z(-3.2), 6, Z(3.2) - Z(-3.2));
    for (const p of players) {
      g.fillStyle = p.team === 'home' ? '#00e5ff' : '#ff8c1a';
      g.beginPath(); g.arc(X(p.pos.x), Z(p.pos.z), p.controlled ? 5 : 3.5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(ball.pos.x), Z(ball.pos.z), 3, 0, Math.PI * 2); g.fill();
  }
  showResults(match) {
    // R4: two lines — "FULL TIME" on its own line, winner below it.
    $('res-title').textContent = 'FULL TIME';
    $('res-winner').textContent = match.resultText();
    $('res-score').textContent = `${match.scoreHome} — ${match.scoreAway}`;
    $('res-line').textContent = `${match.homeClub.name} ${match.scoreHome} — ${match.scoreAway} ${match.awayClub.name}`;
    $('res-stats').innerHTML = `Shots: ${match.homeClub.short} ${match.shotsHome} · ${match.awayClub.short} ${match.shotsAway}<br>` +
      `Passes: ${match.homeClub.short} ${match.passesHome} · ${match.awayClub.short} ${match.passesAway}<br>` +
      `Match length 3:00 · 5 vs 5 · Neon Rooftop League`;
    this.show('results');
  }
  lineupText(clubIndex) {
    return lineupFor(clubIndex).map((l) => `#${l.number} ${l.name} — ${l.roleName} (${l.ability})`).join('\n');
  }
}
