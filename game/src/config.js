// Neon Swarm: tuning constants. One place for every number the world and the
// renderer agree on, so balance lives here and nowhere else.
export const STEP = 1 / 60;
export const FIELD = { width: 960, height: 640 };

export const BEST_KEY = 'neon-swarm-best';
export const LIVES = 3;

export const PLAYER = {
  radius: 14,
  speed: 360,
  accel: 2600,
  drag: 6.0,
  fireInterval: 0.13,
  rapidInterval: 0.075,
  bulletSpeed: 740,
  invulnSeconds: 2.0,
};

export const BULLET = { radius: 4, speed: 740 };

export const ENEMY_BULLET = { radius: 5, speed: 260 };

export const COMBO_WINDOW = 2.5;
export const COMBO_MAX = 8;

/** Points per enemy kind, before the combo multiplier. */
export const POINTS = { drone: 100, weaver: 150, diver: 250, splitter: 300, mite: 50, carrier: 1000 };

/** Power-up drop chance per kill, and the rare extra-life chance inside it. */
export const DROP_CHANCE = 0.12;
export const LIFE_DROP_CHANCE = 0.015;

/** How long a power-up lasts once collected (seconds); shield is one hit instead. */
export const POWER_DURATION = { spread: 12, rapid: 10 };
