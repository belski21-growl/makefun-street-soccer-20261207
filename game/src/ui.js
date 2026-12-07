// DOM UI: screens, club selection cards, HUD updates, minimap, banners, toasts.
import { CLUBS, lineupFor } from './clubs.js';

const $ = (id) => document.getElementById(id);

// Pick a text colour readable on the dark scoreboard: the club primary unless
// it is too dark, in which case fall back to the secondary.
function readableOnDark(primary, secondary) {
  const hex = primary.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.28 ? primary : secondary;
}

export class UI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.homePick = null; this.awayPick = null;
    this.buildClubGrid();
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
  buildClubGrid() {
    const grid = $('club-grid');
    CLUBS.forEach((club, i) => {
      const card = document.createElement('div');
      card.className = 'club-card'; card.dataset.id = club.id;
      card.style.borderTop = `4px solid ${club.primary}`;
      const attrs = ['speed', 'technique', 'passing', 'defense', 'shooting']
        .map((a) => `<div class="attr"><span>${a.slice(0, 4).toUpperCase()}</span><div class="bar"><i style="width:${club.attrs[a]}%"></i></div>${club.attrs[a]}</div>`).join('');
      card.innerHTML = `<div class="club-crest">${club.crest}</div><div class="club-name">${club.name}</div>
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
    $('btn-start-match').disabled = !(this.homePick !== null && this.awayPick !== null);
  }
  setScoreboard(homeClub, awayClub, hs, as, clock) {
    $('sb-home-name').textContent = homeClub.name.toUpperCase();
    $('sb-away-name').textContent = awayClub.name.toUpperCase();
    $('sb-home-name').style.color = readableOnDark(homeClub.primary, homeClub.secondary);
    $('sb-away-name').style.color = readableOnDark(awayClub.primary, awayClub.secondary);
    $('sb-home-score').textContent = hs;
    $('sb-away-score').textContent = as;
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
    for (const p of players) {
      g.fillStyle = p.team === 'home' ? '#00e5ff' : '#ff8c1a';
      g.beginPath(); g.arc(X(p.pos.x), Z(p.pos.z), p.controlled ? 5 : 3.5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(ball.pos.x), Z(ball.pos.z), 3, 0, Math.PI * 2); g.fill();
  }
  showResults(match) {
    $('res-title').textContent = `FULL TIME — ${match.resultText()}`;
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
