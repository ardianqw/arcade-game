// Neon Swarm: the simulation. A fixed-step world: the ship, its bullets, five
// enemy kinds, enemy shots, power-ups, particles and floating score text, plus
// the wave flow, the combo multiplier and the lives. The renderer only reads
// `world.state`; this file never touches the canvas or the DOM.
import {
  BULLET,
  COMBO_MAX,
  COMBO_WINDOW,
  DROP_CHANCE,
  ENEMY_BULLET,
  FIELD,
  LIFE_DROP_CHANCE,
  LIVES,
  PLAYER,
  POINTS,
  POWER_DURATION,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;
export const EVENT_POWER = 8;

export const KIND_DRONE = 'drone';
export const KIND_WEAVER = 'weaver';
export const KIND_DIVER = 'diver';
export const KIND_SPLITTER = 'splitter';
export const KIND_MITE = 'mite';
export const KIND_CARRIER = 'carrier';

/** The silent sound stub the screenshot scenes use: no gesture, no audio. */
export const SILENT_SFX = {
  shoot() {},
  explode() {},
  hit() {},
  power() {},
  wave() {},
  over() {},
};

const TWO_PI = Math.PI * 2;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random, sfx) {
  const sound = sfx ?? SILENT_SFX;
  const state = {
    time: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    lives: LIVES,
    wave: 0,
    phase: 'intro',
    phaseTimer: 0,
    player: {
      x: FIELD.width / 2,
      y: FIELD.height - 90,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      invuln: 0,
      fireTimer: 0,
      spread: 0,
      rapid: 0,
      shield: false,
    },
    bullets: [],
    enemyBullets: [],
    enemies: [],
    particles: [],
    texts: [],
    powerups: [],
    shake: 0,
    spawnQueue: [],
    spawnTimer: 0,
    kills: 0,
  };

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.next() * TWO_PI;
      const power = speed * (0.3 + random.next() * 0.7);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        life: 0.4 + random.next() * 0.4,
        maxLife: 0.8,
        color,
        size: 2 + random.next() * 3,
      });
    }
  }

  function addText(x, y, text, color) {
    state.texts.push({ x, y, text, color, life: 1.0 });
  }

  function dropPowerup(x, y) {
    const roll = random.next();
    if (roll > DROP_CHANCE) return;
    let kind = random.pick(['spread', 'rapid', 'shield']);
    if (random.next() < LIFE_DROP_CHANCE) kind = 'life';
    state.powerups.push({ x, y, vy: 55, kind, t: 0 });
  }

  function makeEnemy(kind, x, y) {
    const wave = state.wave;
    const base = {
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: 1,
      radius: 14,
      t: 0,
      seed: random.next() * TWO_PI,
      fireTimer: 1.5,
    };
    if (kind === KIND_DRONE) {
      base.vy = 62 + wave * 4;
      base.radius = 14;
    } else if (kind === KIND_WEAVER) {
      base.vy = 88 + wave * 3;
      base.radius = 13;
    } else if (kind === KIND_DIVER) {
      base.vy = 46;
      base.hp = 2;
      base.radius = 15;
    } else if (kind === KIND_SPLITTER) {
      base.vy = 52;
      base.hp = 3;
      base.radius = 22;
    } else if (kind === KIND_MITE) {
      base.vy = 0;
      base.radius = 8;
    } else if (kind === KIND_CARRIER) {
      base.vy = 30;
      base.hp = 16 + wave * 2;
      base.radius = 42;
    }
    base.maxHp = base.hp;
    return base;
  }

  /** The spawn list for wave `n`: kinds in order, one every 0.4 seconds. */
  function buildWave(n) {
    const list = [];
    const count = 8 + n * 2;
    for (let i = 0; i < count; i += 1) {
      const roll = random.next();
      let kind = KIND_DRONE;
      if (n >= 4 && roll > 0.82) kind = KIND_SPLITTER;
      else if (n >= 3 && roll > 0.62) kind = KIND_DIVER;
      else if (n >= 2 && roll > 0.38) kind = KIND_WEAVER;
      list.push({ kind, delay: 0.4 });
    }
    if (n % 5 === 0) list.push({ kind: KIND_CARRIER, delay: 1.5 });
    return list;
  }

  function startWave(n) {
    state.wave = n;
    state.phase = 'fight';
    state.spawnQueue = buildWave(n);
    state.spawnTimer = 0.6;
    sound.wave();
  }

  function killEnemy(enemy, index) {
    state.enemies.splice(index, 1);
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = COMBO_WINDOW;
    const mult = Math.min(state.combo, COMBO_MAX);
    const gained = POINTS[enemy.kind] * mult;
    state.score += gained;
    addText(enemy.x, enemy.y, `+${gained}`, mult > 1 ? '#ffe14d' : '#7df9ff');
    const color = enemy.kind === KIND_CARRIER ? '#ff5d8f' : '#ff7a59';
    burst(enemy.x, enemy.y, color, enemy.kind === KIND_CARRIER ? 42 : 16, 260);
    sound.explode(enemy.kind === KIND_CARRIER || enemy.kind === KIND_SPLITTER);
    if (enemy.kind === KIND_SPLITTER) {
      for (let i = 0; i < 3; i += 1) {
        const mite = makeEnemy(KIND_MITE, enemy.x + (i - 1) * 26, enemy.y);
        const angle = -Math.PI / 2 + (i - 1) * 0.7;
        mite.vx = Math.cos(angle) * 150;
        mite.vy = Math.sin(angle) * 150;
        state.enemies.push(mite);
      }
    }
    dropPowerup(enemy.x, enemy.y);
    if (state.combo > 0 && state.combo % 10 === 0) {
      addText(state.player.x, state.player.y - 40, `COMBO x${mult}`, '#ffe14d');
    }
  }

  function hurtPlayer() {
    const player = state.player;
    if (player.invuln > 0) return false;
    if (player.shield) {
      player.shield = false;
      player.invuln = 1.2;
      burst(player.x, player.y, '#7df9ff', 18, 220);
      sound.hit();
      return true;
    }
    state.lives -= 1;
    state.combo = 0;
    state.comboTimer = 0;
    player.invuln = PLAYER.invulnSeconds;
    state.shake = 14;
    burst(player.x, player.y, '#ff5d8f', 30, 320);
    sound.hit();
    if (state.lives <= 0) return false;
    return true;
  }

  function fireBullets() {
    const player = state.player;
    const base = player.angle;
    const angles = player.spread > 0 ? [-0.16, 0, 0.16] : [0];
    for (const offset of angles) {
      const a = base + offset;
      state.bullets.push({
        x: player.x + Math.cos(a) * 22,
        y: player.y + Math.sin(a) * 22,
        vx: Math.cos(a) * BULLET.speed,
        vy: Math.sin(a) * BULLET.speed,
        radius: BULLET.radius,
      });
    }
    sound.shoot();
  }

  function updatePlayer(dt, input) {
    const player = state.player;
    player.vx += input.x * PLAYER.accel * dt;
    player.vy += input.y * PLAYER.accel * dt;
    const drag = Math.max(0, 1 - PLAYER.drag * dt);
    player.vx *= drag;
    player.vy *= drag;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > PLAYER.speed) {
      player.vx = (player.vx / speed) * PLAYER.speed;
      player.vy = (player.vy / speed) * PLAYER.speed;
    }
    player.x = clamp(player.x + player.vx * dt, PLAYER.radius, FIELD.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PLAYER.radius, FIELD.height - PLAYER.radius);
    player.angle = input.aim;
    if (player.invuln > 0) player.invuln -= dt;
    if (player.spread > 0) player.spread -= dt;
    if (player.rapid > 0) player.rapid -= dt;
    player.fireTimer -= dt;
    if (input.firing && player.fireTimer <= 0) {
      fireBullets();
      player.fireTimer = player.rapid > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
    }
    // Engine trail.
    if (speed > 60 && random.next() < 0.6) {
      state.particles.push({
        x: player.x - Math.cos(player.angle) * 16,
        y: player.y - Math.sin(player.angle) * 16,
        vx: -player.vx * 0.2 + random.range(-20, 20),
        vy: -player.vy * 0.2 + random.range(-20, 20),
        life: 0.3,
        maxLife: 0.3,
        color: '#37e0ff',
        size: 2,
      });
    }
  }

  function updateEnemies(dt) {
    const player = state.player;
    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const e = state.enemies[i];
      e.t += dt;
      if (e.kind === KIND_DRONE) {
        e.x += Math.sin(e.t * 1.4 + e.seed) * 24 * dt;
        e.y += e.vy * dt;
      } else if (e.kind === KIND_WEAVER) {
        e.x += Math.sin(e.t * 3.1 + e.seed) * 150 * dt;
        e.y += e.vy * dt;
      } else if (e.kind === KIND_DIVER) {
        if (e.t < 1.1) {
          e.y += e.vy * dt;
        } else if (e.t < 1.6) {
          // Telegraph: hold still and flash before the charge.
        } else if (e.vx === 0 && e.vy === 46) {
          const a = Math.atan2(player.y - e.y, player.x - e.x);
          e.vx = Math.cos(a) * 430;
          e.vy = Math.sin(a) * 430;
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
        }
      } else if (e.kind === KIND_SPLITTER) {
        e.x += Math.sin(e.t * 0.9 + e.seed) * 40 * dt;
        e.y += e.vy * dt;
      } else if (e.kind === KIND_MITE) {
        const a = Math.atan2(player.y - e.y, player.x - e.x);
        e.vx += Math.cos(a) * 260 * dt;
        e.vy += Math.sin(a) * 260 * dt;
        const sp = Math.hypot(e.vx, e.vy);
        if (sp > 210) {
          e.vx = (e.vx / sp) * 210;
          e.vy = (e.vy / sp) * 210;
        }
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      } else if (e.kind === KIND_CARRIER) {
        if (e.y < 110) {
          e.y += e.vy * dt;
        } else {
          e.x += Math.sin(e.t * 0.7) * 120 * dt;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.fireTimer = 1.6;
            const a = Math.atan2(player.y - e.y, player.x - e.x);
            state.enemyBullets.push({
              x: e.x,
              y: e.y + e.radius * 0.6,
              vx: Math.cos(a) * ENEMY_BULLET.speed,
              vy: Math.sin(a) * ENEMY_BULLET.speed,
              radius: ENEMY_BULLET.radius,
            });
          }
        }
      }
      // Off the bottom or the sides: drifters leave, chargers leave too. One
      // that slips past the bottom leaks: it costs points and breaks the combo,
      // so hiding and letting the wave pass is never a winning line.
      if (e.y > FIELD.height + 60 || e.x < -80 || e.x > FIELD.width + 80) {
        if (e.y > FIELD.height + 60) {
          state.score = Math.max(0, state.score - 100);
          state.combo = 0;
          state.comboTimer = 0;
          addText(e.x, FIELD.height - 30, 'LEAKED -100', '#ff4757');
        }
        state.enemies.splice(i, 1);
      }
    }
  }

  function updateBullets(dt) {
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const b = state.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        state.bullets.splice(i, 1);
        continue;
      }
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const e = state.enemies[j];
        const rr = e.radius + b.radius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          state.bullets.splice(i, 1);
          e.hp -= 1;
          burst(b.x, b.y, '#ffe14d', 5, 140);
          if (e.hp <= 0) killEnemy(e, j);
          break;
        }
      }
    }
    for (let i = state.enemyBullets.length - 1; i >= 0; i -= 1) {
      const b = state.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        state.enemyBullets.splice(i, 1);
      }
    }
  }

  function updateCollisions() {
    const player = state.player;
    if (player.invuln <= 0) {
      for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
        const e = state.enemies[i];
        const rr = e.radius + PLAYER.radius - 4;
        if (dist2(player.x, player.y, e.x, e.y) < rr * rr) {
          state.enemies.splice(i, 1);
          burst(e.x, e.y, '#ff7a59', 16, 240);
          if (!hurtPlayer()) return EVENT_OVER;
          break;
        }
      }
      if (state.lives > 0) {
        for (let i = state.enemyBullets.length - 1; i >= 0; i -= 1) {
          const b = state.enemyBullets[i];
          const rr = b.radius + PLAYER.radius - 4;
          if (dist2(player.x, player.y, b.x, b.y) < rr * rr) {
            state.enemyBullets.splice(i, 1);
            if (!hurtPlayer()) return EVENT_OVER;
            break;
          }
        }
      }
    }
    for (let i = state.powerups.length - 1; i >= 0; i -= 1) {
      const p = state.powerups[i];
      const rr = 22 + PLAYER.radius;
      if (dist2(player.x, player.y, p.x, p.y) < rr * rr) {
        state.powerups.splice(i, 1);
        if (p.kind === 'spread') state.player.spread = POWER_DURATION.spread;
        else if (p.kind === 'rapid') state.player.rapid = POWER_DURATION.rapid;
        else if (p.kind === 'shield') state.player.shield = true;
        else if (p.kind === 'life') state.lives = Math.min(5, state.lives + 1);
        addText(player.x, player.y - 30, p.kind === 'life' ? '+1 LIFE' : p.kind.toUpperCase(), '#7dff8a');
        sound.power();
        return EVENT_POWER;
      }
    }
    return 0;
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.4 * dt;
      p.vy *= 1 - 2.4 * dt;
    }
    for (let i = state.texts.length - 1; i >= 0; i -= 1) {
      const t = state.texts[i];
      t.life -= dt;
      t.y -= 34 * dt;
      if (t.life <= 0) state.texts.splice(i, 1);
    }
    for (let i = state.powerups.length - 1; i >= 0; i -= 1) {
      const p = state.powerups[i];
      p.t += dt;
      p.y += p.vy * dt;
      p.x += Math.sin(p.t * 2.4) * 24 * dt;
      if (p.y > FIELD.height + 30) state.powerups.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 40 * dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
  }

  function updateSpawns(dt) {
    if (state.phase !== 'fight') return;
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const next = state.spawnQueue.shift();
        const kind = next.kind;
        const x = kind === KIND_CARRIER ? FIELD.width / 2 : random.range(40, FIELD.width - 40);
        state.enemies.push(makeEnemy(kind, x, -30));
        state.spawnTimer = next.delay;
      }
    } else if (state.enemies.length === 0) {
      const bonus = 250 * state.wave;
      state.score += bonus;
      addText(FIELD.width / 2, FIELD.height / 2 - 40, `WAVE ${state.wave} CLEAR  +${bonus}`, '#7dff8a');
      state.phase = 'clear';
      state.phaseTimer = 2.0;
    }
  }

  function reset() {
    state.time = 0;
    state.score = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.lives = LIVES;
    state.wave = 0;
    state.phase = 'intro';
    state.phaseTimer = 1.4;
    state.player.x = FIELD.width / 2;
    state.player.y = FIELD.height - 90;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.angle = -Math.PI / 2;
    state.player.invuln = 0;
    state.player.fireTimer = 0;
    state.player.spread = 0;
    state.player.rapid = 0;
    state.player.shield = false;
    state.bullets.length = 0;
    state.enemyBullets.length = 0;
    state.enemies.length = 0;
    state.particles.length = 0;
    state.texts.length = 0;
    state.powerups.length = 0;
    state.shake = 0;
    state.spawnQueue.length = 0;
    state.spawnTimer = 0;
    state.kills = 0;
  }

  function step(dt, input, attract) {
    state.time += dt;
    if (attract) {
      // Title-screen backdrop: drones drift down and wrap, nothing can die.
      if (state.enemies.length < 6 && random.next() < dt * 1.2) {
        state.enemies.push(makeEnemy(random.pick([KIND_DRONE, KIND_WEAVER]), random.range(40, FIELD.width - 40), -30));
      }
      for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
        const e = state.enemies[i];
        e.t += dt;
        e.y += e.vy * dt;
        e.x += Math.sin(e.t * 1.4 + e.seed) * 24 * dt;
        if (e.y > FIELD.height + 40) state.enemies.splice(i, 1);
      }
      updateParticles(dt);
      return 0;
    }
    if (state.phase === 'intro') {
      state.phaseTimer -= dt;
      updateParticles(dt);
      if (state.phaseTimer <= 0) startWave(1);
      return 0;
    }
    if (state.phase === 'clear') {
      state.phaseTimer -= dt;
      updateParticles(dt);
      if (state.phaseTimer <= 0) startWave(state.wave + 1);
      return 0;
    }
    updatePlayer(dt, input);
    updateEnemies(dt);
    updateBullets(dt);
    updateSpawns(dt);
    updateParticles(dt);
    const collision = updateCollisions();
    if (collision & EVENT_OVER) {
      sound.over();
      return EVENT_OVER;
    }
    if (state.phase === 'clear') return EVENT_WAVE | collision;
    return collision;
  }

  reset();

  return { state, reset, step };
}
