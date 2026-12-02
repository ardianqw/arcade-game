// Neon Swarm: the canvas renderer. It paints the state the world hands it:
// the starfield, the ship, every enemy kind, bullets, power-ups, particles and
// floating score text, the HUD (score top centre, lives top left, wave top
// right) and the four screens. It never changes the state.
import { FIELD, PLAYER } from './config.js';
import {
  KIND_CARRIER,
  KIND_DIVER,
  KIND_DRONE,
  KIND_MITE,
  KIND_SPLITTER,
  KIND_WEAVER,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ENEMY_COLORS = {
  [KIND_DRONE]: '#ff5da2',
  [KIND_WEAVER]: '#ff9f43',
  [KIND_DIVER]: '#ff4757',
  [KIND_SPLITTER]: '#a55eea',
  [KIND_MITE]: '#ff6b81',
  [KIND_CARRIER]: '#ff5d8f',
};

const POWER_COLORS = { spread: '#7dff8a', rapid: '#ffe14d', shield: '#7df9ff', life: '#ff5da2' };
const POWER_LETTERS = { spread: 'S', rapid: 'R', shield: 'H', life: '+' };

function padScore(score) {
  return String(Math.max(0, Math.floor(score))).padStart(6, '0');
}

function poly(ctx, x, y, radius, points, rotation) {
  ctx.beginPath();
  for (let i = 0; i < points; i += 1) {
    const a = rotation + (i / points) * Math.PI * 2;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: Math.random() * FIELD.width,
      y: Math.random() * FIELD.height,
      size: 0.6 + Math.random() * 1.8,
      speed: 12 + Math.random() * 36,
      twinkle: Math.random() * Math.PI * 2,
    });
  }

  function drawBackground(time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, '#070b1e');
    gradient.addColorStop(0.6, '#0d1030');
    gradient.addColorStop(1, '#160a2e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of stars) {
      const y = (star.y + time * star.speed) % FIELD.height;
      const alpha = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(time * 2 + star.twinkle));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#cfe8ff';
      ctx.fillRect(star.x, y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawShipIcon(x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.8, size * 0.7);
    ctx.lineTo(-size * 0.4, 0);
    ctx.lineTo(-size * 0.8, -size * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer(player, time) {
    if (player.invuln > 0 && Math.floor(time * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle + Math.PI / 2);
    ctx.shadowColor = '#37e0ff';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#37e0ff';
    ctx.beginPath();
    ctx.moveTo(0, -PLAYER.radius - 4);
    ctx.lineTo(PLAYER.radius * 0.85, PLAYER.radius);
    ctx.lineTo(0, PLAYER.radius * 0.45);
    ctx.lineTo(-PLAYER.radius * 0.85, PLAYER.radius);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#eafcff';
    ctx.beginPath();
    ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Engine flame.
    const flame = 8 + Math.random() * 8;
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.moveTo(-5, PLAYER.radius);
    ctx.lineTo(0, PLAYER.radius + flame);
    ctx.lineTo(5, PLAYER.radius);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (player.shield) {
      ctx.save();
      ctx.strokeStyle = 'rgba(125, 249, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#7df9ff';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemy(e, time) {
    const color = ENEMY_COLORS[e.kind] ?? '#ffffff';
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (e.kind === KIND_DRONE) {
      ctx.rotate(Math.sin(e.t * 2 + e.seed) * 0.4);
      poly(ctx, 0, 0, e.radius, 4, Math.PI / 4);
      ctx.fill();
      ctx.fillStyle = '#1b1030';
      poly(ctx, 0, 0, e.radius * 0.45, 4, Math.PI / 4);
      ctx.fill();
    } else if (e.kind === KIND_WEAVER) {
      ctx.rotate(e.t * 2.4);
      poly(ctx, 0, 0, e.radius, 4, 0);
      ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === KIND_DIVER) {
      const charging = e.t >= 1.1 && e.t < 1.6;
      const angle = e.vx !== 0 || e.vy !== 46 ? Math.atan2(e.vy, e.vx) : Math.PI / 2;
      ctx.rotate(angle + Math.PI / 2);
      if (charging && Math.floor(time * 14) % 2 === 0) ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 4);
      ctx.lineTo(e.radius * 0.8, e.radius);
      ctx.lineTo(0, e.radius * 0.4);
      ctx.lineTo(-e.radius * 0.8, e.radius);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === KIND_SPLITTER) {
      ctx.rotate(e.t * 0.8);
      poly(ctx, 0, 0, e.radius, 6, 0);
      ctx.fill();
      ctx.fillStyle = '#2a1050';
      poly(ctx, 0, 0, e.radius * 0.55, 6, 0);
      ctx.fill();
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === KIND_MITE) {
      ctx.rotate(Math.atan2(e.vy, e.vx) + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 2);
      ctx.lineTo(e.radius * 0.8, e.radius);
      ctx.lineTo(-e.radius * 0.8, e.radius);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === KIND_CARRIER) {
      ctx.rotate(Math.sin(e.t * 0.5) * 0.15);
      poly(ctx, 0, 0, e.radius, 6, 0);
      ctx.fill();
      ctx.fillStyle = '#3d0a24';
      poly(ctx, 0, 0, e.radius * 0.62, 6, 0);
      ctx.fill();
      const pulse = 0.6 + 0.4 * Math.sin(time * 5);
      ctx.fillStyle = `rgba(255, 225, 77, ${pulse})`;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      // Health bar above the carrier.
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(-34, -e.radius - 16, 68, 6);
      ctx.fillStyle = '#ff5d8f';
      ctx.fillRect(-34, -e.radius - 16, 68 * Math.max(0, Math.min(1, e.hp / (e.maxHp || 1))), 6);
    }
    ctx.restore();
    // Diver hit points: two small pips above it.
    if (e.kind === KIND_DIVER && e.hp > 1) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.x - 5, e.y - e.radius - 8, 2.5, 0, Math.PI * 2);
      ctx.arc(e.x + 5, e.y - e.radius - 8, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state) {
    // Score, top centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('SCORE', FIELD.width / 2, 24);
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.shadowColor = '#37e0ff';
    ctx.shadowBlur = 12;
    ctx.fillText(padScore(state.score), FIELD.width / 2, 54);
    ctx.shadowBlur = 0;
    if (state.combo >= 2) {
      const mult = Math.min(state.combo, 8);
      ctx.fillStyle = '#ffe14d';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText(`COMBO x${mult}`, FIELD.width / 2, 78);
      ctx.fillStyle = 'rgba(255, 225, 77, 0.35)';
      ctx.fillRect(FIELD.width / 2 - 45, 84, 90, 4);
      ctx.fillStyle = '#ffe14d';
      ctx.fillRect(FIELD.width / 2 - 45, 84, 90 * Math.max(0, state.comboTimer / 2.5), 4);
    }
    // Lives, top left.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('LIVES', 18, 24);
    for (let i = 0; i < state.lives; i += 1) {
      drawShipIcon(30 + i * 26, 44, 10, '#37e0ff');
    }
    // Wave, top right.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fb4d8';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('WAVE', FIELD.width - 18, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(String(Math.max(1, state.wave)), FIELD.width - 18, 54);
    // Active power-ups, bottom left.
    const player = state.player;
    let row = 0;
    const bar = (label, left, color) => {
      const y = FIELD.height - 22 - row * 20;
      ctx.textAlign = 'left';
      ctx.fillStyle = color;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(label, 18, y);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(74, y - 9, 70, 5);
      ctx.fillStyle = color;
      ctx.fillRect(74, y - 9, 70 * Math.max(0, left), 5);
      row += 1;
    };
    if (player.spread > 0) bar('SPREAD', player.spread / 12, '#7dff8a');
    if (player.rapid > 0) bar('RAPID', player.rapid / 10, '#ffe14d');
    if (player.shield) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#7df9ff';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText('SHIELD READY', 18, FIELD.height - 22 - row * 20);
    }
    ctx.textAlign = 'left';
  }

  function drawCenter(lines) {
    let y = FIELD.height / 2 - (lines.length - 1) * 26;
    for (const line of lines) {
      ctx.textAlign = 'center';
      ctx.fillStyle = line.color;
      ctx.font = line.font;
      if (line.glow) {
        ctx.shadowColor = line.glow;
        ctx.shadowBlur = 22;
      }
      ctx.fillText(line.text, FIELD.width / 2, y);
      ctx.shadowBlur = 0;
      y += 52;
    }
  }

  function draw(state, screen, best) {
    ctx.save();
    if (state.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawBackground(state.time);
    if (screen === SCREEN_TITLE) {
      for (const e of state.enemies) drawEnemy(e, state.time);
      ctx.fillStyle = 'rgba(4, 8, 24, 0.45)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#37e0ff';
      ctx.font = '900 64px system-ui, sans-serif';
      ctx.shadowColor = '#37e0ff';
      ctx.shadowBlur = 30;
      ctx.fillText('NEON SWARM', FIELD.width / 2, 210);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff5da2';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText('A WAVE ARENA SHOOTER', FIELD.width / 2, 248);
      ctx.fillStyle = '#dfe9ff';
      ctx.font = '400 16px system-ui, sans-serif';
      ctx.fillText('WASD or arrows to fly  •  mouse to aim  •  hold click or Space to fire', FIELD.width / 2, 320);
      ctx.fillText('Chain kills for combos  •  grab S, R and H power-ups  •  survive the swarm', FIELD.width / 2, 348);
      ctx.fillStyle = '#ffe14d';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 420);
      if (best > 0) {
        ctx.fillStyle = '#9fb4d8';
        ctx.font = '400 15px system-ui, sans-serif';
        ctx.fillText(`BEST  ${padScore(best)}`, FIELD.width / 2, 462);
      }
      ctx.restore();
      return;
    }
    // Playfield.
    for (const p of state.powerups) {
      ctx.save();
      ctx.translate(p.x, p.y + Math.sin(p.t * 3) * 3);
      ctx.shadowColor = POWER_COLORS[p.kind];
      ctx.shadowBlur = 16;
      ctx.fillStyle = POWER_COLORS[p.kind];
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b1026';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(POWER_LETTERS[p.kind], 0, 1);
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
    for (const e of state.enemies) drawEnemy(e, state.time);
    for (const b of state.enemyBullets) {
      ctx.save();
      ctx.shadowColor = '#ff4757';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ff6b81';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const b of state.bullets) {
      ctx.save();
      ctx.shadowColor = '#37e0ff';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#aef4ff';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    drawPlayer(state.player, state.time);
    for (const t of state.texts) {
      ctx.globalAlpha = Math.max(0, t.life);
      ctx.fillStyle = t.color;
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    drawHud(state);
    if (state.phase === 'intro') {
      drawCenter([{ text: 'GET READY', font: '900 44px system-ui, sans-serif', color: '#ffffff', glow: '#37e0ff' }]);
    } else if (state.phase === 'clear') {
      drawCenter([
        { text: `WAVE ${state.wave} CLEAR`, font: '900 40px system-ui, sans-serif', color: '#7dff8a', glow: '#7dff8a' },
        { text: `BONUS +${250 * state.wave}`, font: '700 22px system-ui, sans-serif', color: '#ffffff' },
      ]);
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(4, 8, 24, 0.6)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCenter([
        { text: 'PAUSED', font: '900 48px system-ui, sans-serif', color: '#ffffff', glow: '#37e0ff' },
        { text: 'Press P or Space to resume', font: '400 17px system-ui, sans-serif', color: '#dfe9ff' },
      ]);
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(8, 4, 18, 0.72)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCenter([
        { text: 'GAME OVER', font: '900 56px system-ui, sans-serif', color: '#ff5d8f', glow: '#ff5d8f' },
        { text: `FINAL SCORE  ${padScore(state.score)}`, font: '800 28px system-ui, sans-serif', color: '#ffffff' },
        { text: `BEST  ${padScore(Math.max(best, state.score))}    •    WAVE ${Math.max(1, state.wave)}    •    ${state.kills} KILLS`, font: '400 17px system-ui, sans-serif', color: '#dfe9ff' },
        { text: 'PRESS SPACE OR CLICK TO PLAY AGAIN', font: '700 18px system-ui, sans-serif', color: '#ffe14d' },
      ]);
    }
    ctx.restore();
  }

  return { draw };
}
