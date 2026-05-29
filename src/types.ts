export interface Star {
  id: number;
  x: number;
  y: number;
  size: number;
  opacity: number;
  twinkleSpeed: number;
  twinklePhase: number;
  depth: number; // For parallax: higher depth means closer and moves more
}

export interface StarDustParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  maxSize: number;
  color: string;
  opacity: number;
  life: number;
  maxLife: number;
  angle: number;
  spin: number;
}

export interface DragonBone {
  x: number;
  y: number;
  angle: number;
  width: number;
  height: number;
  ribLength: number;
  glowIntensity: number;
}

export enum BoneStyle {
  IVORY = "Ivory",
  OBSIDIAN = "Obsidian",
  NEON_CHROME = "Neon Chrome",
  ETHEREAL_GOLD = "Ethereal Gold",
  MINIMALIST_TRIBAL = "Minimalist Tribal"
}

export enum GlowColor {
  CYAN = "Cyan",
  MYSTICAL_PURPLE = "Mystical Purple",
  CELESTIAL_GOLD = "Celestial Gold",
  PHANTOM_GREEN = "Phantom Green"
}

export interface ConfigOptions {
  glowColor: GlowColor;
  boneStyle: BoneStyle;
  segmentCount: number;
  baseSpacing: number;
  followSpeed: number; // 0.01 to 0.15
  starDensity: number;
  showConstellations: boolean;
  activePose: "follow" | "infinity" | "circular_orbit";
  isMouthOpen: boolean;
  energyChargeLevel: number; // 0 to 1
  soundEffects: boolean;
  cinematicMode: boolean;
  fpsTracker: boolean;
}
