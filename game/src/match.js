// Match flow: kick-off, clock, goals, out-of-bounds, full-time, results.
// States: 'menu' | 'select' | 'intro' | 'kickoff' | 'playing' | 'goal' | 'fulltime' | 'paused'
import { PITCH_L, PITCH_W, GOAL_HALF } from './stadium.js';
import { formationAnchor } from './ai.js';

export const MATCH_SECONDS = 180;

export class Match {
  constructor(onEvent) {
    this.onEvent = onEvent; // (type, data) -> UI/sound hooks
    this.state = 'menu';
    this.clock = MATCH_SECONDS;
    this.scoreHome = 0; this.scoreAway = 0;
    this.shotsHome = 0; this.shotsAway = 0;
    this.passesHome = 0; this.passesAway = 0;
    this.celebrationT = 0; this.kickoffT = 0; this.bannerT = 0;
    this.lastScorer = null;
    this.pausedFrom = null;
    // R5 item 8: per-team formation/strategy keys, set by startMatch.
    this.formations = { home: 'balanced', away: 'balanced' };
  }
  startMatch(homeClub, awayClub, formations = null) {
    this.homeClub = homeClub; this.awayClub = awayClub;
    if (formations) this.formations = { home: formations.home?.formation || 'balanced', away: formations.away?.formation || 'balanced' };
    this.clock = MATCH_SECONDS; this.scoreHome = 0; this.scoreAway = 0;
    this.shotsHome = 0; this.shotsAway = 0; this.passesHome = 0; this.passesAway = 0;
    this.lastScorer = null;
    this.state = 'kickoff'; this.kickoffT = 1.6; this.bannerT = 1.6;
    this.onEvent('kickoff', {});
    this.onEvent('banner', { text: 'READY', cls: '' }); // G10: READY during kick-off, KICK OFF when play starts
  }
  resetPositions(players, ball, kickoffTeam = 'home', resetCondition = false) {
    ball.reset();
    for (const p of players) {
      const dir = p.team === 'home' ? 1 : -1;
      const a = formationAnchor(p.role, dir, 0, 0, this.formations[p.team]);
      // kick-off team striker starts at the centre spot
      if (p.role === 'STRIKER' && p.team === kickoffTeam) { p.pos.set(-dir * 1.2, 0, 0); }
      else if (p.role === 'STRIKER') { p.pos.set(dir * 3.5, 0, 0); }
      else p.pos.set(a.x, 0, a.z);
      p.vel.set(0, 0, 0); p.stamina = 100; p.recoverT = 0; p.abilityT = 0; p.abilityCd = 0;
      // R5 item 8: condition is match-long fatigue — only a fresh kick-off
      // (startMatch) resets it, never a goal/kick-in restart.
      if (resetCondition) { p.condition = 100; p.condFactor = 1; }
      p.state = 'Recover';
    }
    // ball to the kick-off striker's feet
    const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'STRIKER');
    if (kicker) { ball.owner = kicker; ball.lastTouch = kickoffTeam; }
  }
  goalScored(scoringTeam, players, ball) {
    if (scoringTeam === 'home') this.scoreHome++; else this.scoreAway++;
    this.lastScorer = scoringTeam;
    this.state = 'goal'; this.celebrationT = 3.2;
    this.onEvent('goal', { team: scoringTeam, home: this.scoreHome, away: this.scoreAway });
    this.onEvent('banner', { text: 'GOAL!', cls: 'goal' });
  }
  // Ball crossed a line: 'touch' (kick-in), 'goalline' (corner / goal kick).
  outOfBounds(kind, ball, players) {
    if (this.state !== 'playing') return;
    const attacking = ball.lastTouch;
    if (kind === 'touch') {
      this.onEvent('banner', { text: 'KICK-IN', cls: '' });
      this.onEvent('toast', { text: `Kick-in — ${attacking === 'home' ? this.awayClub.short : this.homeClub.short} ball` });
      this.restartFromBoundary(ball, players, 'touch', attacking === 'home' ? 'away' : 'home');
    } else {
      // last touch by attacker -> goal kick; by defender -> corner
      const conceding = ball.pos.x > 0 ? 'away' : 'home'; // goal at +X belongs to away
      const byAttacker = (ball.pos.x > 0 && attacking === 'home') || (ball.pos.x < 0 && attacking === 'away');
      if (byAttacker) {
        this.onEvent('banner', { text: 'GOAL KICK', cls: '' });
        this.restartFromBoundary(ball, players, 'goalkick', conceding);
      } else {
        this.onEvent('banner', { text: 'CORNER', cls: '' });
        this.restartFromBoundary(ball, players, 'corner', attacking);
      }
    }
  }
  restartFromBoundary(ball, players, kind, team) {
    const dir = team === 'home' ? 1 : -1;
    const gx = PITCH_L / 2, gz = PITCH_W / 2;
    let bx = 0, bz = 0;
    if (kind === 'touch') { bx = THREE_CLAMP(ball.pos.x, -gx + 2, gx - 2); bz = Math.sign(ball.pos.z || 1) * (gz - 0.8); }
    if (kind === 'corner') { bx = (ball.pos.x > 0 ? gx - 1 : -gx + 1); bz = Math.sign(ball.pos.z || 1) * (gz - 1); }
    if (kind === 'goalkick') { bx = -dir * (gx - 6); bz = 0; }
    // place players in formation, give ball to nearest player of `team`
    for (const p of players) {
      const d = p.team === 'home' ? 1 : -1;
      const a = formationAnchor(p.role, d, bx, bz, this.formations[p.team]);
      p.pos.set(a.x, 0, a.z); p.vel.set(0, 0, 0);
    }
    ball.reset();
    ball.pos.set(bx, 0.34, bz);
    let best = null, bestD = Infinity;
    for (const p of players) {
      if (p.team !== team || p.role === 'GK') continue;
      const d = Math.hypot(p.pos.x - bx, p.pos.z - bz);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) { best.pos.set(bx, 0, bz); ball.owner = best; ball.lastTouch = team; }
    this.state = 'playing';
  }
  update(dt, players, ball) {
    if (this.state === 'kickoff') {
      this.kickoffT -= dt;
      if (this.kickoffT <= 0) {
        this.state = 'playing';
        this.bannerT = 1.2;
        this.onEvent('banner', { text: 'KICK OFF', cls: '' }); // G10: play starts
      }
      return;
    }
    if (this.state === 'goal') {
      this.celebrationT -= dt;
      if (this.celebrationT <= 0) {
        this.resetPositions(players, ball, this.lastScorer === 'home' ? 'away' : 'home');
        this.state = 'kickoff'; this.kickoffT = 1.2;
        this.onEvent('banner', { text: 'READY', cls: '' });
      }
      return;
    }
    if (this.state !== 'playing') return;
    this.clock -= dt;
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.onEvent('banner', { text: '', cls: '' }); }
    if (this.clock <= 0) {
      this.clock = 0;
      this.state = 'fulltime';
      this.onEvent('fulltime', { home: this.scoreHome, away: this.scoreAway });
      this.onEvent('banner', { text: 'FULL TIME', cls: '' });
    }
  }
  pause() { if (this.state === 'playing' || this.state === 'kickoff') { this.pausedFrom = this.state; this.state = 'paused'; } }
  resume() { if (this.state === 'paused') this.state = this.pausedFrom || 'playing'; }
  clockText() {
    const s = Math.max(0, Math.ceil(this.clock));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  resultText() {
    if (this.scoreHome > this.scoreAway) return `${this.homeClub.name} WIN!`;
    if (this.scoreAway > this.scoreHome) return `${this.awayClub.name} WIN!`;
    return 'DRAW';
  }
}

function THREE_CLAMP(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export { GOAL_HALF, PITCH_W };
