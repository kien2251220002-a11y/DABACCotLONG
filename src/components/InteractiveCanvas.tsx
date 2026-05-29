import React, { useRef, useEffect, useState } from "react";
import { 
  GlowColor, 
  BoneStyle, 
  ConfigOptions, 
  Star, 
  StarDustParticle, 
  DragonBone 
} from "../types";
import { cosmicSynth } from "../utils/audio";
import { 
  Sparkles, 
  Sliders, 
  Volume2, 
  VolumeX, 
  Eye, 
  Compass, 
  Zap, 
  Paintbrush, 
  Maximize2, 
  Minimize2, 
  Info,
  RefreshCw
} from "lucide-react";

interface InteractiveCanvasProps {
  config: ConfigOptions;
  setConfig: React.Dispatch<React.SetStateAction<ConfigOptions>>;
}

export default function InteractiveCanvas({ config, setConfig }: InteractiveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Math helper for smooth angles
  function lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    return a + diff * t;
  }

  function lerp(start: number, end: number, t: number): number {
    return start + (end - start) * t;
  }

  // Interactive mouse / trigger states (Refs to avoid useEffect dependency churn)
  const stateRef = useRef({
    mouse: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    target: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    lastMouse: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
    isHovering: false,
    speed: 0,
    smoothedSpeed: 0,
    time: 0,
    particleIdCounter: 0,
    dragonBones: [] as DragonBone[],
    stars: [] as Star[],
    particles: [] as StarDustParticle[],
    dimensions: { width: window.innerWidth, height: window.innerHeight },
    isClicking: false,
    activeDragonGlow: 1.0,
    constellationAlpha: 0.12,
    roarAngle: 0,
  });

  const [fps, setFps] = useState(60);
  const [boneSpeedMetric, setBoneSpeedMetric] = useState(0);
  const [constellationGroup, setConstellationGroup] = useState<string>("Bắc Đẩu");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isFirstInteraction, setIsFirstInteraction] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [utcString, setUtcString] = useState<string>("");

  useEffect(() => {
    const updateClock = () => {
      setUtcString(new Date().toISOString().substring(11, 19));
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Initialize Stars
  const initializeStars = (width: number, height: number, density: number) => {
    const starCount = Math.floor((width * height) / 4500) * (density / 100);
    const starList: Star[] = [];
    for (let i = 0; i < starCount; i++) {
      starList.push({
        id: i,
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 2 + 0.3,
        opacity: Math.random() * 0.7 + 0.3,
        twinkleSpeed: 0.01 + Math.random() * 0.03,
        twinklePhase: Math.random() * Math.PI * 2,
        depth: Math.random() * 1.5 + 0.2, // smaller depth is farther away
      });
    }
    stateRef.current.stars = starList;
  };

  // Initialize Dragon Bones structures
  const initializeDragon = (width: number, height: number, segmentCount: number) => {
    const boneList: DragonBone[] = [];
    const startX = width / 2;
    const startY = height / 2;
    
    for (let i = 0; i < segmentCount; i++) {
      // Rib lengths decrease as we go towards the tail (vertebra)
      let ribL = 0;
      if (i > 2 && i < segmentCount - 6) {
        // sinusoidal rib cage tapering off
        const ribProgress = (i - 3) / (segmentCount - 9);
        ribL = Math.sin(ribProgress * Math.PI) * 44 + 6;
      }
      
      boneList.push({
        x: startX + i * config.baseSpacing,
        y: startY,
        angle: Math.PI,
        width: Math.max(16 - i * 0.3, 3),
        height: Math.max(18 - i * 0.3, 4),
        ribLength: ribL,
        glowIntensity: 1.0
      });
    }
    stateRef.current.dragonBones = boneList;
  };

  // Trigger sound engine helper
  const handleUserInteractionStart = () => {
    if (isFirstInteraction) {
      setIsFirstInteraction(false);
      cosmicSynth.init();
      if (!config.soundEffects) {
        cosmicSynth.toggleMute(true);
      } else {
        cosmicSynth.toggleMute(false);
      }
    }
  };

  // Resize listener
  useEffect(() => {
    const handleResize = () => {
      if (!containerRef.current || !canvasRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      
      canvasRef.current.width = w;
      canvasRef.current.height = h;
      
      stateRef.current.dimensions = { width: w, height: h };
      initializeStars(w, h, config.starDensity);
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [config.starDensity]);

  // Handle segment count or spacing changes dynamically
  useEffect(() => {
    const { width, height } = stateRef.current.dimensions;
    initializeDragon(width, height, config.segmentCount);
  }, [config.segmentCount, config.baseSpacing]);

  // Audio muting handler
  useEffect(() => {
    if (!isFirstInteraction) {
      cosmicSynth.toggleMute(!config.soundEffects);
    }
  }, [config.soundEffects, isFirstInteraction]);

  // Main Render Loop
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();
    let frameCount = 0;
    let fpsInterval = lastTime;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const run = (now: number) => {
      const state = stateRef.current;
      const { width, height } = state.dimensions;
      const time = now;
      state.time = time;

      const glowRgb = config.glowColor === GlowColor.CYAN 
        ? "34, 211, 238"
        : config.glowColor === GlowColor.MYSTICAL_PURPLE
        ? "168, 85, 247"
        : config.glowColor === GlowColor.CELESTIAL_GOLD
        ? "234, 179, 8"
        : "34, 197, 94";

      // FPS tracking
      frameCount++;
      if (now > fpsInterval + 1000) {
        setFps(Math.round((frameCount * 1000) / (now - fpsInterval)));
        frameCount = 0;
        fpsInterval = now;
        // Also update speed metrics for UI feedback
        setBoneSpeedMetric(Math.round(state.smoothedSpeed * 3));
      }

      // 1. CLEAR AND DRAW SKY BACKGROUND (Artistic Flair: high depth dark indigo to pure black)
      const gradBg = ctx.createRadialGradient(
        width * 0.3, height * 0.2, 0,
        width * 0.3, height * 0.2, Math.max(width, height) * 0.85
      );
      gradBg.addColorStop(0, "#0a1025"); // Artistic celestial nebula core
      gradBg.addColorStop(0.4, "#040612"); // Dark sky transition
      gradBg.addColorStop(1, "#000000"); // Infinite cosmic black
      ctx.fillStyle = gradBg;
      ctx.fillRect(0, 0, width, height);

      // Mouse Parallax Calculation
      const targetMouseOffset = {
        x: (state.mouse.x - width / 2) / (width / 2), // range -1 to 1
        y: (state.mouse.y - height / 2) / (height / 2),
      };

      // 2. DRAW STARFIELD WITH PARALLAX & TWINKLE
      ctx.shadowBlur = 0; // Clear shadow rules for performance
      state.stars.forEach((star) => {
        // Adjust star coordinates gently based on mouse offset and star's depth
        const offsetX = targetMouseOffset.x * star.depth * 22;
        const offsetY = targetMouseOffset.y * star.depth * 22;
        
        let starX = star.x - offsetX;
        let starY = star.y - offsetY;

        // Wrap stars around boundaries
        if (starX < 0) starX += width;
        if (starX > width) starX -= width;
        if (starY < 0) starY += height;
        if (starY > height) starY -= height;

        // Twinkle factor
        const twinkle = Math.sin(time * star.twinkleSpeed + star.twinklePhase);
        const opacity = Math.max(0.1, star.opacity + twinkle * 0.25);
        
        // Draw star
        ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
        ctx.beginPath();
        if (star.size > 1.6) {
          // Cross star for brighter ones
          ctx.arc(starX, starY, star.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 255, 255, ${opacity * 0.4})`;
          ctx.fillRect(starX - star.size * 2, starY - 0.5, star.size * 4, 1);
          ctx.fillRect(starX - 0.5, starY - star.size * 2, 1, star.size * 4);
        } else {
          ctx.arc(starX, starY, star.size, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // 3. CONSTELLATIONS OUTLINE (Aesthetic lines connecting nearby bright stars)
      if (config.showConstellations && state.stars.length > 10) {
        ctx.strokeStyle = config.glowColor === GlowColor.CYAN 
          ? `rgba(32, 230, 240, ${state.constellationAlpha})`
          : config.glowColor === GlowColor.MYSTICAL_PURPLE
          ? `rgba(180, 50, 250, ${state.constellationAlpha})`
          : config.glowColor === GlowColor.CELESTIAL_GOLD
          ? `rgba(240, 200, 45, ${state.constellationAlpha})`
          : `rgba(40, 240, 110, ${state.constellationAlpha})`;
          
        ctx.lineWidth = 0.8;
        
        // Draw mythical Vietnamese constellations based on custom layout groupings
        // Group: "Bắc Đẩu" (Great Bear / Polaris pointers)
        const sortedStars = [...state.stars].filter(s => s.size > 1.2).slice(0, 14);
        
        ctx.beginPath();
        for (let i = 0; i < sortedStars.length - 1; i += 2) {
          const s1 = sortedStars[i];
          const s2 = sortedStars[(i + 3) % sortedStars.length];
          // Use current offset coords
          const ox1 = targetMouseOffset.x * s1.depth * 22;
          const oy1 = targetMouseOffset.y * s1.depth * 22;
          const ox2 = targetMouseOffset.x * s2.depth * 22;
          const oy2 = targetMouseOffset.y * s2.depth * 22;
          
          ctx.moveTo(s1.x - ox1, s1.y - oy1);
          ctx.lineTo(s2.x - ox2, s2.y - oy2);
        }
        ctx.stroke();

        // Label active constellation softly in corner
        ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
        ctx.font = "10px 'JetBrains Mono', monospace";
        ctx.fillText(`✦ CHÒM SAO: PHƯƠNG ĐÔNG [${constellationGroup}]`, 24, height - 24);
      }

      // 4. ANIMATE PHYSICS & MOVEMENT of the Eastern Bone Dragon ("Cốt Long Bám Đuổi")
      if (state.dragonBones.length > 0) {
        // Calculate movement speed of mouse/trigger to drive glow & particle trail
        const instantSpeed = Math.hypot(
          state.mouse.x - state.lastMouse.x,
          state.mouse.y - state.lastMouse.y
        );
        state.smoothedSpeed = lerp(state.smoothedSpeed, instantSpeed, 0.08);
        state.lastMouse = { ...state.mouse };

        // Sound volume updating based on motion
        cosmicSynth.updateHum(state.smoothedSpeed, config.energyChargeLevel);

        // Update target position based on dragon active pose
        if (config.activePose === "infinity") {
          // Automatically crawl in infinity loop (S / ∞ structure)
          // Center core
          const centerX = width / 2;
          const centerY = height / 2;
          const scaleX = width * 0.32;
          const scaleY = height * 0.22;
          const speedFactor = 0.0011;
          
          state.target.x = centerX + Math.cos(time * speedFactor) * scaleX;
          state.target.y = centerY + Math.sin(time * speedFactor * 2) * scaleY * 0.7;
        } else if (config.activePose === "circular_orbit") {
          // Orbiting around screen center / gravity vortex
          const centerX = width / 2;
          const centerY = height / 2;
          const radius = Math.min(width, height) * 0.28 + Math.sin(time * 0.0008) * 60;
          state.target.x = centerX + Math.cos(time * 0.0009) * radius;
          state.target.y = centerY + Math.sin(time * 0.0009) * radius;
        } else {
          // Manual follow cursor ("Ngự Long" / Mouse interaction)
          if (state.isHovering) {
            // Apply delay-lead based on configuration followSpeed
            const dx = state.mouse.x - state.target.x;
            const dy = state.mouse.y - state.target.y;
            state.target.x += dx * config.followSpeed * 1.5;
            state.target.y += dy * config.followSpeed * 1.5;
          } else {
            // Idle float if mouse outside
            const centerX = width / 2;
            const centerY = height / 2;
            state.target.x = centerX + Math.cos(time * 0.0005) * 120;
            state.target.y = centerY + Math.sin(time * 0.0007) * 90;
          }
        }

        // Kinetic Tension Stretching spacing between bones
        // Distance stretches when going fast (due to pulling torque/quán tính!)
        const kineticStretch = 1 + Math.min(state.smoothedSpeed * 0.038, 0.58);
        const spacing = config.baseSpacing * kineticStretch;

        // Track dragon head (Bầy Đầu)
        const head = state.dragonBones[0];
        const dxHead = state.target.x - head.x;
        const dyHead = state.target.y - head.y;
        const distHead = Math.hypot(dxHead, dyHead);
        
        let targetAngle = Math.atan2(dyHead, dxHead);
        
        // Face head towards mouse smoothly
        head.angle = lerpAngle(head.angle, targetAngle, 0.12);

        // Move head based on proximity
        if (config.activePose === "follow" && distHead < 25 && state.isHovering) {
          // Elegant slow breathing hover cycle (spiral orbit) when resting directly on cursor
          const hoverAngle = time * 0.0028;
          const hoverX = state.mouse.x + Math.cos(hoverAngle) * 35;
          const hoverY = state.mouse.y + Math.sin(hoverAngle) * 35;
          head.x = lerp(head.x, hoverX, 0.08);
          head.y = lerp(head.y, hoverY, 0.08);
          head.angle = lerpAngle(head.angle, hoverAngle + Math.PI / 2, 0.06);
        } else {
          // Walk head forwards to target at set speed
          const currentVel = Math.min(distHead * config.followSpeed, 28);
          head.x += Math.cos(head.angle) * currentVel;
          head.y += Math.sin(head.angle) * currentVel;
        }

        // Track other segments (Vertebrae chain - Bone IK simulator)
        for (let i = 1; i < state.dragonBones.length; i++) {
          const parent = state.dragonBones[i - 1];
          const curr = state.dragonBones[i];
          
          // Distance constraint
          const dx = curr.x - parent.x;
          const dy = curr.y - parent.y;
          const angle = Math.atan2(dy, dx);
          
          // New position keeping exactly 'spacing' distance from previous vertebra
          const targetX = parent.x + Math.cos(angle) * spacing;
          const targetY = parent.y + Math.sin(angle) * spacing;
          
          // Easing for smooth skeletal follow
          curr.x = lerp(curr.x, targetX, 0.52);
          curr.y = lerp(curr.y, targetY, 0.52);
          curr.angle = lerpAngle(curr.angle, angle + Math.PI, 0.22); // Face inverse direction
        }

        // 5. STAR DUST GENERATION (Khói bụi sao / Particle Trails)
        // Emit star dust along bones, especially if dragging quickly or charging energy!
        const starDustRate = Math.floor(2 + (state.smoothedSpeed * 0.5) + (config.energyChargeLevel * 5));
        
        // Palette maps for glow
        const glowColorHex = config.glowColor === GlowColor.CYAN 
          ? "rgba(34, 211, 238,"
          : config.glowColor === GlowColor.MYSTICAL_PURPLE
          ? "rgba(168, 85, 247,"
          : config.glowColor === GlowColor.CELESTIAL_GOLD
          ? "rgba(234, 179, 8,"
          : "rgba(34, 197, 94,";

        if (time % 2 < 1) {
          // Create particles along bone nodes
          for (let pIdx = 0; pIdx < starDustRate; pIdx++) {
            // Select random vertebra
            const vIndex = Math.floor(Math.random() * state.dragonBones.length);
            const vBone = state.dragonBones[vIndex];
            
            // Randomly offset slightly normal to bone direction for volumetric look
            const normalAng = vBone.angle + Math.PI/2 + (Math.random() - 0.5) * 0.8;
            const spread = (Math.random() - 0.5) * 12;
            const partX = vBone.x + Math.cos(normalAng) * spread;
            const partY = vBone.y + Math.sin(normalAng) * spread;

            // Velocity offsets
            const vxDep = -Math.cos(vBone.angle) * (1 + Math.random() * 2) + (Math.random() - 0.5) * 0.8;
            const vyDep = -Math.sin(vBone.angle) * (1 + Math.random() * 2) + (Math.random() - 0.5) * 0.8;

            state.particleIdCounter++;
            state.particles.push({
              id: state.particleIdCounter,
              x: partX,
              y: partY,
              vx: vxDep * 0.6,
              vy: vyDep * 0.6,
              size: Math.random() * 2.8 + 0.8,
              maxSize: 3.5,
              color: glowColorHex,
              opacity: 1.0,
              life: 0,
              maxLife: 30 + Math.random() * 40,
              angle: Math.random() * Math.PI * 2,
              spin: (Math.random() - 0.5) * 0.05
            });
          }
        }

        // Draw and update star dust particles (Trails)
        state.particles = state.particles.filter((p) => {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.98; // Friction
          p.vy *= 0.98;
          p.life++;
          p.angle += p.spin;
          
          let lifeRatio = p.life / p.maxLife;
          p.opacity = 1.0 - lifeRatio;
          
          // Draw star dust core
          ctx.fillStyle = `${p.color} ${p.opacity * 0.65})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - lifeRatio * 0.4), 0, Math.PI*2);
          ctx.fill();

          // Sparkle halo for energy particle
          if (p.id % 7 === 0) {
            ctx.fillStyle = `rgba(255, 255, 255, ${p.opacity * 0.7})`;
            ctx.fillRect(p.x - p.size, p.y, p.size * 2, 0.5);
            ctx.fillRect(p.x, p.y - p.size, 0.5, p.size * 2);
          }

          return p.life < p.maxLife;
        });

        // 6. RENDER THE EASTERN BONE DRAGON ("Cốt Long Phương Đông")
        // Render tail and body vertebrae from tail to neck first, then head, for correct layering!
        const boneColor = config.boneStyle === BoneStyle.IVORY 
          ? "#e8e5db" 
          : config.boneStyle === BoneStyle.OBSIDIAN 
          ? "#14151b" 
          : config.boneStyle === BoneStyle.NEON_CHROME
          ? "#2d3345"
          : config.boneStyle === BoneStyle.MINIMALIST_TRIBAL
          ? "#020308" // Sắc nét thân đen Tribal huyền thoại
          : "#ffd460"; // Ethereal Gold

        const boneBorderColor = config.boneStyle === BoneStyle.OBSIDIAN 
          ? `rgba(${glowRgb}, 0.8)` 
          : config.boneStyle === BoneStyle.NEON_CHROME
          ? `rgba(${glowRgb}, 0.9)`
          : config.boneStyle === BoneStyle.MINIMALIST_TRIBAL
          ? `rgba(${glowRgb}, 0.95)` // Glowing neon border for tribal silhouette shape
          : "rgba(255,255,255,0.72)";

        for (let i = state.dragonBones.length - 1; i >= 0; i--) {
          const bone = state.dragonBones[i];
          const isTailSegment = i > state.dragonBones.length - 5;
          const bodyRatio = i / state.dragonBones.length;

          // Compute pulse / breathing effect for joints
          const pulse = Math.sin(time * 0.005 - i * 0.28) * 0.2 + 1.0;
          const clickCoreGlowMod = state.isClicking ? 2.5 : 1.0;
          const activeGlowStrength = (0.7 + pulse * 0.3) * clickCoreGlowMod * (1.0 + state.smoothedSpeed * 0.02);

          ctx.save();
          ctx.translate(bone.x, bone.y);
          ctx.rotate(bone.angle);

          // DRAW CORES: Glowing magic energy linking joints (Mối nối cốt rồng)
          const gradCore = ctx.createRadialGradient(0, 0, 1, 0, 0, Math.max(bone.width * 1.5, 8));
          gradCore.addColorStop(0, "rgba(255, 255, 255, 1)");
          gradCore.addColorStop(0.3, `rgba(${glowRgb}, 0.9)`);
          gradCore.addColorStop(0.7, `rgba(${glowRgb}, ${0.3 * activeGlowStrength})`);
          gradCore.addColorStop(1, "rgba(0,0,0,0)");
          
          ctx.fillStyle = gradCore;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(bone.width * 1.6, 9), 0, Math.PI * 2);
          ctx.fill();

          // DRAW DETAILED BONE METADATA (Cơ cấu xương lồng lộng)
          ctx.fillStyle = boneColor;
          ctx.strokeStyle = boneBorderColor;
          ctx.lineWidth = 1.3;

          if (i === 0) {
            if (config.boneStyle === BoneStyle.MINIMALIST_TRIBAL) {
              // Majestic Tribal Head Silhouette matching high contrast reference
              ctx.scale(1.22, 1.22);
              ctx.beginPath();
              ctx.moveTo(30, 0); // Snout tip
              ctx.quadraticCurveTo(22, -10, 8, -6);
              ctx.quadraticCurveTo(0, -15, -12, -18);
              ctx.quadraticCurveTo(-18, -12, -16, -2);
              ctx.quadraticCurveTo(-16, 8, -10, 12);
              ctx.quadraticCurveTo(5, 12, 18, 5);
              ctx.lineTo(26, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Sweeping horn antlers
              [-1, 1].forEach((hornSide) => {
                ctx.save();
                ctx.scale(1, hornSide);
                ctx.beginPath();
                ctx.moveTo(-10, -12);
                ctx.quadraticCurveTo(-34, -28, -60, -34);
                ctx.quadraticCurveTo(-28, -12, -8, -6);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.beginPath();
                ctx.moveTo(-13, -3);
                ctx.quadraticCurveTo(-38, -16, -66, -16);
                ctx.quadraticCurveTo(-28, -2, -10, 3);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
              });

              // Sleek slanted needle eye slits
              ctx.fillStyle = `rgba(${glowRgb}, 1)`;
              ctx.beginPath();
              [-1, 1].forEach((eyeSide) => {
                ctx.save();
                ctx.scale(1, eyeSide);
                ctx.moveTo(4, -8);
                ctx.quadraticCurveTo(12, -6, 16, -7);
                ctx.quadraticCurveTo(8, -11, 4, -8);
                ctx.closePath();
                ctx.restore();
              });
              ctx.fill();

              // Blue fire stream tongue
              ctx.strokeStyle = `rgba(${glowRgb}, 0.95)`;
              ctx.lineWidth = 2.0;
              ctx.beginPath();
              ctx.moveTo(22, 1);
              const tongueSwayX = Math.sin(time * 0.015) * 8;
              const tongueSwayY = Math.cos(time * 0.015) * 12;
              ctx.bezierCurveTo(
                36 + tongueSwayX, 12 + tongueSwayY,
                48 - tongueSwayX, -16 + tongueSwayY,
                72 + tongueSwayX, -5 + tongueSwayY
              );
              ctx.stroke();

              // Rotating jaw on roar
              const jawRoarAngle = config.isMouthOpen ? 0.32 + Math.sin(time * 0.08) * 0.04 : 0.0;
              ctx.save();
              ctx.translate(6, 4);
              ctx.rotate(jawRoarAngle);
              ctx.fillStyle = boneColor;
              ctx.strokeStyle = boneBorderColor;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.quadraticCurveTo(8, 2, 18, -2);
              ctx.lineTo(14, 5);
              ctx.quadraticCurveTo(4, 7, -3, 2);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();

            } else {
              // DRAGON SKULL (Đầu cốt long lộng lẫy dũng mãnh)
              ctx.scale(1.22, 1.22); // Make head 22% more majestic!
              ctx.beginPath();
              
              // Majestic bony upper jaw & skull plates
              ctx.moveTo(28, 0); // Snout tip
              ctx.quadraticCurveTo(24, -8, 12, -7); // Upper nose bridge
              ctx.lineTo(8, -14); // Eye ridge brow raise
              ctx.lineTo(-6, -17); // Crown top
              ctx.lineTo(-16, -10); // Back of skull
              ctx.lineTo(-18, 10); // Lower jaw mount hinge
              ctx.lineTo(-5, 14);
              ctx.quadraticCurveTo(8, 11, 24, 6); // Upper teeth line ridge
              ctx.lineTo(26, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Tiny sharp bone teeth along upper jaw
              ctx.fillStyle = "#ffffff";
              [6, 11, 16, 21].forEach((teethX) => {
                ctx.beginPath();
                ctx.moveTo(teethX, 4);
                ctx.lineTo(teethX - 2, 9);
                ctx.lineTo(teethX - 4, 4);
                ctx.closePath();
                ctx.fill();
              });
              ctx.fillStyle = boneColor;

              // Layered Bony Horn Majestic Crown (Multi-tiered backward-swept horn antlers)
              const hornColor = config.boneStyle === BoneStyle.OBSIDIAN ? "#090a0f" : "#fdfcf9";
              ctx.fillStyle = hornColor;
              
              [-1, 1].forEach((hornSide) => {
                // Draw 3 layers of sweeping horns for maximum fidelity
                // Main High Horn
                ctx.save();
                ctx.scale(1, hornSide);
                
                // Spike 1: Giant main horn
                ctx.beginPath();
                ctx.moveTo(-8, -12);
                ctx.quadraticCurveTo(-28, -28, -52, -36); // Curve high & back
                ctx.quadraticCurveTo(-30, -16, -12, -6);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Spike 2: Mid skull horn
                ctx.beginPath();
                ctx.moveTo(-12, -3);
                ctx.quadraticCurveTo(-32, -18, -62, -20); // Longer sweeping middle horn
                ctx.quadraticCurveTo(-32, -6, -14, 2);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Spike 3: Lower occipital neck horn
                ctx.beginPath();
                ctx.moveTo(-14, 4);
                ctx.quadraticCurveTo(-34, -4, -50, -4);
                ctx.quadraticCurveTo(-28, 4, -13, 8);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.restore();
              });

              // Dragon Spirit Tongue / Blue Fire Ribbon (Lưỡi bộc phá năng lượng xanh lam)
              ctx.strokeStyle = `rgba(${glowRgb}, 0.95)`;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(20, 2);
              // Sinuous curve out of mouth
              const tongueSwayX = Math.sin(time * 0.015) * 8;
              const tongueSwayY = Math.cos(time * 0.015) * 14;
              ctx.bezierCurveTo(
                34 + tongueSwayX, 10 + tongueSwayY, 
                45 - tongueSwayX, -18 + tongueSwayY, 
                68 + tongueSwayX, -8 + tongueSwayY
              );
              ctx.stroke();

              // Sinuous fork details
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(68 + tongueSwayX, -8 + tongueSwayY);
              ctx.lineTo(76 + tongueSwayX, -14 + tongueSwayY);
              ctx.moveTo(68 + tongueSwayX, -8 + tongueSwayY);
              ctx.lineTo(74 + tongueSwayX, -4 + tongueSwayY);
              ctx.stroke();

              // Glow Fire in Eye Sockets (Ánh mắt rực rỡ linh hồn rồng)
              const eyeColor = `rgba(${glowRgb}, 1)`;
              ctx.fillStyle = eyeColor;
              ctx.beginPath();
              ctx.arc(8, -7, 4.5, 0, Math.PI * 2); // Left eye
              ctx.arc(8, 7, 4.5, 0, Math.PI * 2); // Right eye
              ctx.fill();

              // Pupil core
              ctx.fillStyle = "#ffffff";
              ctx.beginPath();
              ctx.arc(9.5, -7, 1.5, 0, Math.PI * 2);
              ctx.arc(9.5, 7, 1.5, 0, Math.PI * 2);
              ctx.fill();

              // Lower Jaw Bone - rotates open when click / charging
              const jawRoarAngle = config.isMouthOpen ? 0.32 + Math.sin(time * 0.08) * 0.04 : 0.0;
              ctx.save();
              ctx.translate(6, 4); // Pivot rotation
              ctx.rotate(jawRoarAngle);
              ctx.fillStyle = boneColor;
              ctx.strokeStyle = boneBorderColor;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(18, -1); // Lower snout tip
              ctx.lineTo(15, 6);
              ctx.lineTo(4, 8);
              ctx.lineTo(-4, 3);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Lower teeth
              ctx.fillStyle = "#ffffff";
              [4, 9, 14].forEach((teethX) => {
                ctx.beginPath();
                ctx.moveTo(teethX, -1);
                ctx.lineTo(teethX - 1, -5);
                ctx.lineTo(teethX - 3, -1);
                ctx.closePath();
                ctx.fill();
              });
              ctx.restore();
            }

          } else if (isTailSegment) {
            if (config.boneStyle === BoneStyle.MINIMALIST_TRIBAL) {
              // Elegant spade crescent tribal tail hook matching the stylized design
              const tailProgress = (i - (state.dragonBones.length - 5)) / 4;
              ctx.beginPath();
              ctx.moveTo(12, 0);
              ctx.quadraticCurveTo(-6, -24, -42, -26); // Flowing backwards hook
              ctx.quadraticCurveTo(-14, -6, -6, 0);
              ctx.quadraticCurveTo(-14, 6, -42, 26);
              ctx.quadraticCurveTo(-6, 24, 12, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Blazing core glow inside the tail tip
              ctx.fillStyle = `rgba(${glowRgb}, ${0.85 * (1 - tailProgress * 0.5)})`;
              ctx.beginPath();
              ctx.arc(-8, 0, 7, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // TAIL FIN FINALE (Đuôi rồng năng lượng sắc bén)
              // Upgraded with majestic fan of sweeping bone crescent spikes matching the image
              const tailProgress = (i - (state.dragonBones.length - 5)) / 4; // 0 to 1
              
              // Draw bony tail tip vertebrae
              ctx.beginPath();
              ctx.moveTo(6, -bone.height / 3);
              ctx.lineTo(12, 0);
              ctx.lineTo(6, bone.height / 3);
              ctx.lineTo(-6, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Symmetrical massive bone crescent blades pointing backwards on the tail!
              ctx.fillStyle = boneColor;
              [-1, 1].forEach((side) => {
                ctx.save();
                ctx.scale(1, side);
                ctx.beginPath();
                ctx.moveTo(0, 0);
                
                const swayX = Math.sin(time * 0.012 - i) * 8;
                const swayY = Math.cos(time * 0.012 - i) * 12;
                
                // Curve large blade backwards
                ctx.quadraticCurveTo(-18, -12 + swayY, -40 - tailProgress * 22, -18 + swayY);
                ctx.quadraticCurveTo(-16, -2, 0, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
              });

              // Blazing magical tail plasma core
              ctx.fillStyle = `rgba(${glowRgb}, ${0.9 * (1 - tailProgress * 0.6)})`;
              ctx.beginPath();
              ctx.arc(-8, 0, 8, 0, Math.PI * 2);
              ctx.fill();
            }

          } else {
            if (config.boneStyle === BoneStyle.MINIMALIST_TRIBAL) {
              // Body vertebrae: Smooth oval teardrops with elegant sweeping dorsal plumes
              ctx.beginPath();
              ctx.ellipse(0, 0, bone.width * 0.58, bone.width * 0.44, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              // Back-swept high tribal dorsal spine crescent (Sword-like spine fin)
              ctx.beginPath();
              ctx.moveTo(1, -bone.height * 0.4);
              ctx.quadraticCurveTo(-16, -bone.height * 0.5 - 20, -32, -bone.height * 0.5 - 14);
              ctx.quadraticCurveTo(-12, -bone.height * 0.35, -3, -bone.height * 0.4);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Beautiful elegant sweeping ribs representing tribal wings / fins
              if (bone.ribLength > 0) {
                ctx.lineWidth = 1.3;
                [-1, 1].forEach((side) => {
                  ctx.beginPath();
                  const attachY = (bone.height / 3) * side;
                  ctx.moveTo(4, attachY);
                  // Dynamic backwards sweeping curves
                  const targetX = -18 - bodyRatio * 18 - bone.ribLength * 0.4;
                  const targetY = (bone.ribLength + 16) * side;
                  
                  ctx.quadraticCurveTo(
                    14, targetY * 0.72,
                    targetX, targetY
                  );
                  ctx.quadraticCurveTo(
                    -6, targetY * 0.28,
                    -3, attachY
                  );
                  ctx.closePath();
                  ctx.fillStyle = boneColor;
                  ctx.fill();
                  ctx.stroke();
                });
              }

              // Spine core pulse highlight
              ctx.fillStyle = `rgba(${glowRgb}, 0.75)`;
              ctx.beginPath();
              ctx.arc(-2, 0, 2.5, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // BODY VERTEBRA (Các khớp xương sườn thân rồng)
              // Upgraded chunky vertebrae discs
              ctx.beginPath();
              // Vertebral body with beautiful central bone structure
              ctx.arc(0, 0, bone.width * 0.7, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              // Inner bone groove detail
              ctx.fillStyle = config.boneStyle === BoneStyle.OBSIDIAN ? "#090a0f" : "#d8d3c5";
              ctx.beginPath();
              ctx.arc(0, 0, bone.width * 0.38, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = boneColor;

              // Upgraded premium sharp sickle-shaped dorsal spine
              ctx.beginPath();
              ctx.moveTo(2, -bone.height/2);
              // Curve up and backward (negative X)
              ctx.quadraticCurveTo(-12, -bone.height/2 - 16, -26, -bone.height/2 - 12);
              // Inner curve back to vertebra
              ctx.quadraticCurveTo(-10, -bone.height/2 - 4, -4, -bone.height/2);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // DRAW RIBCAGE CLAWS (Xương sườn uốn cong đôi bên)
              // Upgraded sword-like crescent ribs matching the image perfectly
              if (bone.ribLength > 0) {
                ctx.lineWidth = 1.4;
                ctx.strokeStyle = boneBorderColor;
                
                [-1, 1].forEach((side) => {
                  ctx.beginPath();
                  const attachY = (bone.height / 2.2) * side;
                  ctx.moveTo(3, attachY);
                  
                  // Outer sweep out & backward
                  const targetRibX = -18 - bodyRatio * 15 - bone.ribLength * 0.3;
                  const targetRibY = (bone.ribLength + 14) * side;
                  
                  ctx.quadraticCurveTo(
                    15, targetRibY * 0.7, // flare outwards
                    targetRibX, targetRibY // curved sharp tip
                  );
                  
                  // Inner curve back to vertebra body
                  ctx.quadraticCurveTo(
                    -2, targetRibY * 0.35, 
                    -3, attachY
                  );
                  
                  ctx.closePath();
                  ctx.fillStyle = boneColor;
                  ctx.fill();
                  ctx.stroke();

                  // Draw small energy highlight near the root of the rib
                  ctx.fillStyle = `rgba(${glowRgb}, 0.7)`;
                  ctx.beginPath();
                  ctx.arc(1, attachY + 3 * side, 2.5, 0, Math.PI * 2);
                  ctx.fill();
                });
              }

              // DRAGON MANE / DỌC BỜM NĂNG LƯỢNG (Solar hairs flowing along backbone)
              const maneHeight = 12 + Math.sin(time * 0.008 - i * 0.4) * 6;
              ctx.fillStyle = `rgba(${glowRgb}, ${0.35 * (1 - bodyRatio * 0.5)})`;
              ctx.beginPath();
              ctx.moveTo(0, -bone.height/2);
              ctx.quadraticCurveTo(-12, -bone.height/2 - maneHeight, -22, -2);
              ctx.quadraticCurveTo(-10, -bone.height/2 - 3, 0, -bone.height/2);
              ctx.closePath();
              ctx.fill();
            }
          }

          // 7. DRAGON BONY LIMBS & CLAWS ("Tứ Chi Thần Thú")
          // Attach 4 detailed skeletal limbs at specific points (e.g. segment 10, 12, 22, 24)
          const attachForelegs = i === 9;
          const attachHindlegs = i === 23;
          
          if (attachForelegs || attachHindlegs) {
            if (config.boneStyle === BoneStyle.MINIMALIST_TRIBAL) {
              [-1, 1].forEach((side) => {
                ctx.save();
                ctx.scale(1, side);
                
                ctx.strokeStyle = boneBorderColor;
                ctx.fillStyle = boneColor;
                ctx.lineWidth = 1.6;

                // Shoulder blade joint flare
                ctx.beginPath();
                ctx.arc(0, 0, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // High stylized single curving tribal leg
                const lLength = 48;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.quadraticCurveTo(-12, lLength * 0.4 * side, 12, lLength * side);
                ctx.quadraticCurveTo(-6, lLength * 0.5 * side, 0, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Tribal Foot Wrist Joint
                ctx.translate(12, lLength * side);
                ctx.beginPath();
                ctx.arc(0, 0, 3, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Draw 3 super thin razor sharp tribal claws
                [-0.4, 0, 0.4].forEach((clawAng) => {
                  ctx.save();
                  ctx.rotate(clawAng + (Math.PI / 1.8) * side);
                  ctx.beginPath();
                  ctx.moveTo(0, 0);
                  ctx.quadraticCurveTo(12, -side * 6, 20, -side * 2);
                  ctx.quadraticCurveTo(6, -side * 1, 0, 0);
                  ctx.closePath();
                  ctx.fillStyle = "#ffffff";
                  ctx.fill();
                  ctx.stroke();
                  ctx.restore();
                });

                ctx.restore();
              });
            } else {
              [-1, 1].forEach((side) => {
                ctx.save();
                
                // Thigh / upper bone offset (shoulder joint)
                ctx.translate(0, (bone.height / 1.8) * side);
                ctx.rotate((Math.PI / 4) * side);

                const speedInertia = Math.sin(time * 0.004 + (attachForelegs ? 1.0 : 2.5)) * 0.15;
                const animAngle1 = (0.5 + speedInertia) * side;
                const animAngle2 = (-0.8 - speedInertia) * side;

                // Foreleg/hindleg segments lengths
                const l1 = 34;
                const l2 = 28;

                ctx.strokeStyle = boneBorderColor;
                ctx.fillStyle = boneColor;
                ctx.lineWidth = 2.0;

                // Step 1: Draw Symmetrical high-fidelity Shoulder Plate (Bản vai rồng)
                ctx.beginPath();
                ctx.arc(0, 0, 7, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Shoulder Spike
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.quadraticCurveTo(-12, -6 * side, -22, -12 * side);
                ctx.quadraticCurveTo(-6, 2 * side, 0, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Step 2: Draw Thigh Bone with crescent spikes (Bắp đùi)
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(0, l1 * side);
                ctx.stroke();

                // Spike on thigh
                ctx.beginPath();
                ctx.moveTo(0, l1 * side * 0.4);
                ctx.quadraticCurveTo(-14, l1 * side * 0.6, -18, l1 * side * 0.8);
                ctx.quadraticCurveTo(-4, l1 * side * 0.5, 0, l1 * side * 0.7);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Bone connection joint bead
                ctx.beginPath();
                ctx.arc(0, l1 * side, 4, 0, Math.PI*2);
                ctx.fill();
                ctx.stroke();

                // Step 3: Draw Shin Bone with curved spikes (Cẳng chân rồng)
                ctx.translate(0, l1 * side);
                ctx.rotate(animAngle2);

                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(l2 * 0.5, l2 * side);
                ctx.stroke();

                // Knee spike
                ctx.beginPath();
                ctx.moveTo(l2 * 0.15, l2 * side * 0.3);
                ctx.quadraticCurveTo(-10, l2 * side * 0.5, -12, l2 * side * 0.7);
                ctx.quadraticCurveTo(l2 * 0.1, l2 * side * 0.4, l2 * 0.35, l2 * side * 0.6);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Hand joint / foot wrist
                ctx.translate(l2 * 0.5, l2 * side);
                ctx.beginPath();
                ctx.arc(0, 0, 3.5, 0, Math.PI*2);
                ctx.fill();
                ctx.stroke();

                // Step 4: Draw 3 Curved Razor Claws (Móng vuốt cong nhọn)
                [-0.45, 0, 0.45].forEach((clawAng) => {
                  ctx.save();
                  ctx.rotate(clawAng + (Math.PI / 1.95) * side);
                  ctx.beginPath();
                  ctx.moveTo(0, 0);
                  ctx.quadraticCurveTo(12, -side * 8, 22, -side * 2);
                  ctx.quadraticCurveTo(8, -side * 1, 0, 0);
                  ctx.closePath();
                  ctx.fillStyle = "#ffffff";
                  ctx.fill();
                  ctx.stroke();
                  
                  // Flare tips
                  ctx.fillStyle = `rgba(${glowRgb}, 0.85)`;
                  ctx.beginPath();
                  ctx.arc(22, -side * 2, 2.2, 0, Math.PI*2);
                  ctx.fill();

                  ctx.restore();
                });

                ctx.restore();
              });
            }
          }

          ctx.restore();
        }
      }

      // 8. ENERGY CHARGING EFFECTS (Interactive mousedown particle storm)
      if (config.energyChargeLevel > 0) {
        const head = state.dragonBones[0];
        if (head) {
          // Draw a blinding energy vortex at snout
          const coreRad = 15 + config.energyChargeLevel * 30 + Math.sin(time * 0.05) * 8;
          const gradVortex = ctx.createRadialGradient(
            head.x + Math.cos(head.angle) * 18, head.y + Math.sin(head.angle) * 18, 1,
            head.x + Math.cos(head.angle) * 18, head.y + Math.sin(head.angle) * 18, coreRad
          );
          
          gradVortex.addColorStop(0, "#ffffff");
          gradVortex.addColorStop(0.3, `rgba(${glowRgb}, 0.9)`);
          gradVortex.addColorStop(0.7, `rgba(${glowRgb}, 0.28)`);
          gradVortex.addColorStop(1, "rgba(0,0,0,0)");

          ctx.fillStyle = gradVortex;
          ctx.beginPath();
          ctx.arc(
            head.x + Math.cos(head.angle) * 18,
            head.y + Math.sin(head.angle) * 18,
            coreRad, 0, Math.PI * 2
          );
          ctx.fill();

          // Spark shocklines radiating inward
          ctx.strokeStyle = `rgba(${glowRgb}, 0.72)`;
          ctx.lineWidth = 1.3;
          for (let j = 0; j < 8; j++) {
            const linesAng = time * 0.006 + j * (Math.PI / 4) + Math.sin(time*0.01)*0.2;
            const startR = coreRad * 1.5;
            const endR = 4 + Math.sin(time * 0.1) * 2;
            
            ctx.beginPath();
            ctx.moveTo(
              head.x + Math.cos(head.angle) * 18 + Math.cos(linesAng) * startR,
              head.y + Math.sin(head.angle) * 18 + Math.sin(linesAng) * startR
            );
            ctx.lineTo(
              head.x + Math.cos(head.angle) * 18 + Math.cos(linesAng) * endR,
              head.y + Math.sin(head.angle) * 18 + Math.sin(linesAng) * endR
            );
            ctx.stroke();
          }
        }
      }

      // Smooth constellations alpha drift
      state.constellationAlpha = lerp(state.constellationAlpha, config.showConstellations ? 0.26 : 0.0, 0.05);

      // Trigger loop
      animId = requestAnimationFrame(run);
    };

    animId = requestAnimationFrame(run);
    return () => cancelAnimationFrame(animId);
  }, [config, constellationGroup]);

  // Handle core Mouse Actions linking to Dragon State
  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    handleUserInteractionStart();
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    stateRef.current.mouse = { x, y };
    stateRef.current.isHovering = true;
  };

  const onMouseEnter = () => {
    stateRef.current.isHovering = true;
  };

  const onMouseLeave = () => {
    stateRef.current.isHovering = false;
  };

  const onMouseDown = () => {
    handleUserInteractionStart();
    stateRef.current.isClicking = true;
    
    // Open mouth & charge state triggers
    setConfig(prev => ({
      ...prev,
      isMouthOpen: true,
      energyChargeLevel: 0.8
    }));

    // Trigger energy hum / gong sound
    cosmicSynth.triggerGong(true);
  };

  const onMouseUp = () => {
    stateRef.current.isClicking = false;
    
    // Release energy surge trigger
    setConfig(prev => ({
      ...prev,
      isMouthOpen: false,
      energyChargeLevel: 0
    }));

    // Create rapid shockwave of star dust particles
    const state = stateRef.current;
    const head = state.dragonBones[0];
    if (head) {
      const glowColorHex = config.glowColor === GlowColor.CYAN 
        ? "rgba(34, 211, 238,"
        : config.glowColor === GlowColor.MYSTICAL_PURPLE
        ? "rgba(168, 85, 247,"
        : config.glowColor === GlowColor.CELESTIAL_GOLD
        ? "rgba(234, 179, 8,"
        : "rgba(34, 197, 94,";

      for (let s = 0; s < 40; s++) {
        const boomAng = (s / 40) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const blastSpd = 3.5 + Math.random() * 5.5;
        
        state.particleIdCounter++;
        state.particles.push({
          id: state.particleIdCounter,
          x: head.x + Math.cos(head.angle) * 18,
          y: head.y + Math.sin(head.angle) * 18,
          vx: Math.cos(boomAng) * blastSpd,
          vy: Math.sin(boomAng) * blastSpd,
          size: Math.random() * 3.8 + 1.2,
          maxSize: 6,
          color: glowColorHex,
          opacity: 1.0,
          life: 0,
          maxLife: 45 + Math.random() * 30,
          angle: boomAng,
          spin: (Math.random() - 0.5) * 0.15
        });
      }
    }

    cosmicSynth.triggerGong(false);
  };

  // Switch constellation groupings softly on click
  const rotateConstellations = () => {
    const systems = ["Bắc Đẩu", "Thần Nông", "Sao Chức Nữ", "Cột Thiên Lôi", "Thiên Cung"];
    const currentIdx = systems.indexOf(constellationGroup);
    const nextGroup = systems[(currentIdx + 1) % systems.length];
    setConstellationGroup(nextGroup);
    cosmicSynth.triggerGong(false);
  };

  // Toggle fullscreen mode securely
  const toggleFullscreenMode = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  // Style helper colors
  const activeColorThemeClass = 
    config.glowColor === GlowColor.CYAN ? "text-cyan-400 border-cyan-500/20 shadow-cyan-950/20" :
    config.glowColor === GlowColor.MYSTICAL_PURPLE ? "text-purple-400 border-purple-500/20 shadow-purple-950/20" :
    config.glowColor === GlowColor.CELESTIAL_GOLD ? "text-amber-400 border-amber-500/20 shadow-amber-950/20" :
    "text-emerald-400 border-emerald-500/20 shadow-emerald-950/20";

  const btnThemeClass = (isActive: boolean) => {
    if (isActive) {
      if (config.glowColor === GlowColor.CYAN) return "bg-cyan-950/50 text-cyan-400 border-cyan-500/40";
      if (config.glowColor === GlowColor.MYSTICAL_PURPLE) return "bg-purple-950/50 text-purple-400 border-purple-500/40";
      if (config.glowColor === GlowColor.CELESTIAL_GOLD) return "bg-amber-950/50 text-amber-300 border-amber-500/40";
      return "bg-emerald-950/50 text-emerald-400 border-emerald-500/40";
    }
    return "bg-[#0b0c14] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700";
  };

  return (
    <div 
      ref={containerRef}
      id="main-interaction-frame"
      className="relative w-full h-full min-h-[500px] overflow-hidden bg-black select-none font-sans flex flex-col md:flex-row"
      onMouseMove={onMouseMove}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onMouseDown={onMouseDown}
      onMouseUp={onMouseUp}
    >
      {/* 1. MAIN COLLAPSIBLE SIDEBAR OVERLAY */}
      <div 
        id="side-controls-drawer"
        className={`z-20 flex flex-col justify-between absolute md:relative top-0 left-0 h-full w-80 bg-[#06070c]/95 border-r border-[#151722] p-6 text-zinc-300 transition-transform duration-300 backdrop-blur-md ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full md:absolute md:-translate-x-full"
        }`}
      >
        <div className="flex flex-col gap-6 overflow-y-auto pr-1">
          {/* Header */}
          <div className="flex flex-col gap-1.5 pb-4 border-b border-[#151722]">
            <div className="flex items-center justify-between">
              <span className="text-[9px] tracking-[0.3em] text-[#6c728e] font-mono">STELLAR OBSERVATORY</span>
              <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] font-mono text-zinc-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                {fps} FPS
              </div>
            </div>
            <h1 className="text-2xl font-serif font-extralight tracking-[0.1em] text-white artistic-title-glow py-1">
              DẠ BẠC CỐT LONG
            </h1>
            <p className="text-[10px] text-zinc-400 leading-relaxed font-mono tracking-widest uppercase">
              The Silver Bone Dragon
            </p>
          </div>

          {/* Interactive Modes */}
          <div className="flex flex-col gap-3">
            <span className="text-xs uppercase tracking-wider font-mono text-[#6c728e] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" /> Chế độ chuyển động
            </span>
            <div className="grid grid-cols-1 gap-2">
              <button 
                id="btn-pose-follow"
                onClick={() => setConfig(prev => ({ ...prev, activePose: "follow" }))}
                className={`py-2 px-3 border rounded text-xs transition-all text-left flex items-center justify-between ${btnThemeClass(config.activePose === "follow")}`}
              >
                <span>🐉 Ngự Long (Theo Chuột)</span>
                <span className="text-[10px] opacity-70 font-mono">LERPED</span>
              </button>
              <button 
                id="btn-pose-infinity"
                onClick={() => setConfig(prev => ({ ...prev, activePose: "infinity" }))}
                className={`py-2 px-3 border rounded text-xs transition-all text-left flex items-center justify-between ${btnThemeClass(config.activePose === "infinity")}`}
              >
                <span>∞ Vô Cực (Automatic S)</span>
                <span className="text-[10px] opacity-70 font-mono">IDLE MODE</span>
              </button>
              <button 
                id="btn-pose-orbit"
                onClick={() => setConfig(prev => ({ ...prev, activePose: "circular_orbit" }))}
                className={`py-2 px-3 border rounded text-xs transition-all text-left flex items-center justify-between ${btnThemeClass(config.activePose === "circular_orbit")}`}
              >
                <span>🌌 Vòng Thiên Hà (Celestial)</span>
                <span className="text-[10px] opacity-70 font-mono">ORBIT</span>
              </button>
            </div>
          </div>

          {/* Color Matrix */}
          <div className="flex flex-col gap-3">
            <span className="text-xs uppercase tracking-wider font-mono text-[#6c728e] flex items-center gap-1.5">
              <Paintbrush className="w-3.5 h-3.5" /> Linh Hồn Năng Lượng
            </span>
            <div className="grid grid-cols-2 gap-1.5 text-xs font-mono">
              {Object.values(GlowColor).map((colorVal) => (
                <button
                  key={colorVal}
                  id={`btn-color-${colorVal.replace(/\s+/g, '-').toLowerCase()}`}
                  onClick={() => setConfig(prev => ({ ...prev, glowColor: colorVal }))}
                  className={`py-1.5 px-2 rounded border text-left flex items-center gap-1.5 transition-all truncate ${
                    config.glowColor === colorVal 
                      ? "border-zinc-400 bg-zinc-900/60 text-white" 
                      : "border-zinc-900 bg-[#090b10] text-zinc-500 hover:text-zinc-300 hover:border-zinc-800"
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${
                    colorVal === GlowColor.CYAN ? "bg-cyan-400 shadow-sm shadow-cyan-400" :
                    colorVal === GlowColor.MYSTICAL_PURPLE ? "bg-purple-500 shadow-sm shadow-purple-500" :
                    colorVal === GlowColor.CELESTIAL_GOLD ? "bg-amber-400 shadow-sm shadow-amber-400" :
                    "bg-emerald-400 shadow-sm shadow-emerald-400"
                  }`} />
                  {colorVal}
                </button>
              ))}
            </div>
          </div>

          {/* Bone style selection */}
          <div className="flex flex-col gap-3">
            <span className="text-xs uppercase tracking-wider font-mono text-[#6c728e] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" /> Chất Liệu Cổ Cốt
            </span>
            <div className="flex flex-wrap gap-1">
              {Object.values(BoneStyle).map((styleVal) => (
                <button
                  key={styleVal}
                  id={`btn-style-${styleVal.replace(/\s+/g, '-').toLowerCase()}`}
                  onClick={() => setConfig(prev => ({ ...prev, boneStyle: styleVal }))}
                  className={`py-1 px-2.5 text-[10px] rounded font-mono border transition-all ${
                    config.boneStyle === styleVal 
                      ? "bg-zinc-800 text-white border-zinc-600"
                      : "bg-[#0b0c14] border-zinc-900 text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {styleVal}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders Tuning */}
          <div className="flex flex-col gap-4 py-2 border-t border-[#151722] mt-2">
            <span className="text-xs uppercase tracking-wider font-mono text-[#6c728e]">Căn Chỉnh Đặc Tính</span>
            
            {/* Speed slider */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Tốc độ bám đuổi (Easing)</span>
                <span className="font-mono text-zinc-300">{Math.round(config.followSpeed * 500)}</span>
              </div>
              <input 
                id="slider-follow-speed"
                type="range"
                min="0.01"
                max="0.10"
                step="0.005"
                value={config.followSpeed}
                onChange={(e) => setConfig(prev => ({ ...prev, followSpeed: parseFloat(e.target.value) }))}
                className="w-full h-1.5 bg-[#0e0f18] rounded-lg appearance-none cursor-pointer accent-zinc-200"
              />
            </div>

            {/* Vertebra Count */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Chiều dài thân (Bones)</span>
                <span className="font-mono text-zinc-300">{config.segmentCount}</span>
              </div>
              <input 
                id="slider-segment-count"
                type="range"
                min="15"
                max="45"
                step="1"
                value={config.segmentCount}
                onChange={(e) => setConfig(prev => ({ ...prev, segmentCount: parseInt(e.target.value) }))}
                className="w-full h-1.5 bg-[#0e0f18] rounded-lg appearance-none cursor-pointer accent-zinc-200"
              />
            </div>

            {/* Bone Spacing */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Khoảng cách khớp xương</span>
                <span className="font-mono text-zinc-300">{config.baseSpacing}px</span>
              </div>
              <input 
                id="slider-base-spacing"
                type="range"
                min="8"
                max="24"
                step="1"
                value={config.baseSpacing}
                onChange={(e) => setConfig(prev => ({ ...prev, baseSpacing: parseInt(e.target.value) }))}
                className="w-full h-1.5 bg-[#0e0f18] rounded-lg appearance-none cursor-pointer accent-zinc-200"
              />
            </div>
          </div>

          {/* Interactive Stars StarDensity */}
          <div className="flex flex-col gap-4 py-2 border-t border-[#151722]">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider font-mono text-[#6c728e] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Chòm Sao Đêm
              </span>
              <button
                id="btn-toggle-constellations"
                onClick={() => setConfig(prev => ({ ...prev, showConstellations: !prev.showConstellations }))}
                className={`py-0.5 px-2 rounded text-[10px] font-mono transition-all border ${
                  config.showConstellations 
                    ? "bg-[#142918] text-emerald-400 border-emerald-500/35"
                    : "bg-zinc-900 border-zinc-800 text-zinc-500"
                }`}
              >
                {config.showConstellations ? "BẬT" : "TẮT"}
              </button>
            </div>
            
            {config.showConstellations && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Dịch tinh đồ</span>
                  <button 
                    id="btn-rotate-constellations"
                    onClick={rotateConstellations}
                    className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-zinc-900 hover:text-zinc-200 transition-all font-mono border border-zinc-800"
                  >
                    <RefreshCw className="w-3 h-3" /> CHUYỂN
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer info metrics */}
        <div className="border-t border-[#151722] pt-4 mt-4 text-xs font-mono text-zinc-500 flex flex-col gap-2">
          {isFirstInteraction && (
            <div className="p-2 rounded bg-amber-950/20 border border-amber-900/40 text-[10px] text-amber-400 text-center animate-pulse leading-snug">
              Nhấp chuột lên bầu trời để kích âm thanh vũ trụ và hỏa thuật rầm rú!
            </div>
          )}
          <div className="flex items-center justify-between">
            <span>TOÀN CẢNH:</span>
            <span className="text-zinc-400">{stateRef.current.stars.length} NGÔI SAO</span>
          </div>
          <div className="flex items-center justify-between">
            <span>XƯƠNG THÂN:</span>
            <span className="text-zinc-400">{config.segmentCount} KHỚP</span>
          </div>
          <div className="flex items-center justify-between">
            <span>XUNG ĐỘNG:</span>
            <span className="text-zinc-400">{boneSpeedMetric} m/s</span>
          </div>
        </div>
      </div>

      {/* 2. MAIN INTERACTIVE CANVAS VIEWPORT */}
      <div id="canvas-wrapper-container" className="flex-1 relative h-full flex flex-col justify-between">
        
        {/* Floating Header UI */}
        <div className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between pointer-events-none select-none">
          {/* Collapse sidebar toggle and status */}
          <div className="flex items-center gap-3 pointer-events-auto">
            <button
              id="btn-toggle-sidebar"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2.5 rounded-lg bg-[#06070c]/70 border border-zinc-800/80 text-zinc-400 hover:text-white backdrop-blur-md transition-all flex items-center justify-center shadow-lg"
              title={isSidebarOpen ? "Đóng cài đặt" : "Mở cài đặt"}
            >
              <Sliders className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 py-1 px-3 rounded-lg bg-[#06070c]/70 border border-zinc-800/60 text-xs font-mono text-zinc-400 backdrop-blur-md shadow-lg">
              <span className={`w-2 h-2 rounded-full ${
                config.glowColor === GlowColor.CYAN ? "bg-cyan-400 animate-pulse" :
                config.glowColor === GlowColor.MYSTICAL_PURPLE ? "bg-purple-500 animate-pulse" :
                config.glowColor === GlowColor.CELESTIAL_GOLD ? "bg-amber-400 animate-pulse" :
                "bg-emerald-400 animate-pulse"
              }`}></span>
              <span>CỐT LONG VŨ TRỤ</span>
            </div>
          </div>

          {/* Audio controller + Fullscreen floating widgets */}
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              id="btn-toggle-audio"
              onClick={() => {
                handleUserInteractionStart();
                setConfig(prev => ({ ...prev, soundEffects: !prev.soundEffects }));
              }}
              className={`p-2.5 rounded-lg border border-zinc-800/80 backdrop-blur-md transition-all flex items-center justify-center shadow-lg ${
                config.soundEffects ? "bg-zinc-900 text-emerald-400" : "bg-black/60 text-zinc-400"
              }`}
              title="Cốt long nhạc"
            >
              {config.soundEffects ? <Volume2 className="w-4 h-4 animate-bounce" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              id="btn-toggle-fullscreen"
              onClick={toggleFullscreenMode}
              className="p-2.5 rounded-lg bg-[#06070c]/70 border border-zinc-800/80 text-zinc-400 hover:text-white backdrop-blur-md transition-all flex items-center justify-center shadow-lg"
              title="Toàn màn hình"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* The Live Interactive HTML5 Canvas */}
        <canvas 
          ref={canvasRef} 
          id="stellar-interactive-canvas"
          className="absolute inset-0 w-full h-full block cursor-crosshair"
        />

        {/* Artistic Flair Theme Ambient overlays */}
        <div className="absolute top-20 left-6 z-10 pointer-events-none select-none hidden sm:block">
          <h2 className="text-3xl md:text-4xl font-serif font-extralight tracking-[0.25em] text-white/95 uppercase artistic-title-glow">
            DẠ BẠC CỐT LONG
          </h2>
          <p className="text-[10px] md:text-xs font-mono tracking-[0.4em] text-zinc-400 uppercase mt-1">
            THE SILVER BONE DRAGON OF ETERNAL NIGHT
          </p>
        </div>

        {/* Floating coordinates box */}
        <div className="absolute top-20 right-6 z-10 text-right font-mono text-[9px] md:text-[10px] text-zinc-400 opacity-60 leading-relaxed bg-[#050510]/40 p-3 rounded-lg border border-zinc-800/10 backdrop-blur-sm pointer-events-none select-none">
          <div>SECTOR: NEBULA-9X</div>
          <div>LAT: 42.0019</div>
          <div>LNG: -12.4402</div>
          <div>TIME: {utcString || "12:00:00"} UTC</div>
        </div>

        {/* Dynamic Celestial Status Bar (horizontal row) above controls */}
        <div className="absolute bottom-20 left-6 right-6 z-10 hidden md:flex border-t border-white/10 pt-4 justify-between items-end pointer-events-none select-none">
          <div className="flex flex-col gap-1">
            <span className="text-[9px] uppercase tracking-[0.2em] text-zinc-500">Spectral Flow</span>
            <span className="text-sm tracking-[0.05em] font-mono text-zinc-300">
              {(80 + (stateRef.current?.smoothedSpeed || 0) * 2.5).toFixed(2)}%
            </span>
          </div>
          <div className="flex flex-col gap-1 text-center">
            <span className="text-[9px] uppercase tracking-[0.2em] text-zinc-500">Core Temperature</span>
            <span className="text-sm tracking-[0.05em] font-mono text-zinc-300">-273.15°C</span>
          </div>
          <div className="flex flex-col gap-1 text-center">
            <span className="text-[9px] uppercase tracking-[0.2em] text-zinc-500">Celestial Sync</span>
            <span className="text-sm tracking-[0.05em] font-mono text-emerald-400 animate-pulse">ACTIVE</span>
          </div>
          <div className="flex flex-col gap-1 text-right">
            <span className="text-[9px] uppercase tracking-[0.2em] text-zinc-500">Navigation</span>
            <span className="text-sm tracking-[0.05em] font-mono text-zinc-300 uppercase">
              {config.activePose === "follow" ? "FOLLOW_CURS" : config.activePose === "infinity" ? "CELEST_LOOP" : "ORBIT_VORTEX"}
            </span>
          </div>
        </div>

        {/* Side Runes */}
        <div className="absolute right-6 top-1/2 -translate-y-1/2 z-10 hidden xl:flex flex-col gap-6 text-xl text-white/20 font-serif pointer-events-none select-none">
          <div className="hover:text-white/80 transition-colors pointer-events-auto cursor-default" title="Hồn (Soul)">魂</div>
          <div className="hover:text-white/80 transition-colors pointer-events-auto cursor-default" title="Long (Dragon)">龍</div>
          <div className="hover:text-white/80 transition-colors pointer-events-auto cursor-default" title="Tinh (Star)">星</div>
          <div className="hover:text-white/80 transition-colors pointer-events-auto cursor-default" title="Cốt (Bone)">骨</div>
        </div>

        {/* Bottom Instruction overlay */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 px-4 py-2.5 rounded-full bg-black/60 border border-zinc-800/70 text-[11px] font-mono tracking-wide text-zinc-400 text-center pointer-events-none select-none backdrop-blur-md shadow-2xl flex items-center gap-2">
          <Zap className={`w-3.5 h-3.5 ${activeColorThemeClass}`} />
          <span>DI CHUỘT ĐỂ DẪN LONG • NHẤP GIỮ CHUỘT ĐỂ KHAI PHÁ HỎA LONG NĂNG LƯỢNG • CLICK ĐỂ ĐIỀU CHÓNG SAO</span>
        </div>

        {/* Ambient celestial glow indicator at the side */}
        <div className={`absolute top-1/2 right-4 -translate-y-1/2 z-10 p-3 rounded-lg bg-black/30 border border-zinc-800/30 backdrop-blur-sm pointer-events-none select-none font-mono flex flex-col gap-1.5 text-[9px] text-[#6c728e]`}>
          <div className="flex justify-between items-center gap-4">
            <span>LONG THỂ</span>
            <span className="text-zinc-400">ĐÔNG PHƯƠNG</span>
          </div>
          <div className="flex justify-between items-center gap-4">
            <span>LIÊN KẾT NHỊP</span>
            <span className={activeColorThemeClass}>HYPNOTIC FLOW</span>
          </div>
          <div className="flex justify-between items-center gap-4">
            <span>KHÔNG LỰC</span>
            <span className="text-zinc-400">VÔ TRỌNG LỰC</span>
          </div>
        </div>
      </div>
    </div>
  );
}
