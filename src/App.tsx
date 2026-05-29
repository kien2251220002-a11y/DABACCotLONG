import { useState } from "react";
import InteractiveCanvas from "./components/InteractiveCanvas";
import { ConfigOptions, GlowColor, BoneStyle } from "./types";

export default function App() {
  const [config, setConfig] = useState<ConfigOptions>({
    glowColor: GlowColor.CYAN,
    boneStyle: BoneStyle.IVORY,
    segmentCount: 30,
    baseSpacing: 14,
    followSpeed: 0.03,
    starDensity: 70,
    showConstellations: true,
    activePose: "follow",
    isMouthOpen: false,
    energyChargeLevel: 0,
    soundEffects: false, // Polite browser default (mute), toggleable from panel
    cinematicMode: false,
    fpsTracker: true,
  });

  return (
    <main id="app-viewport-root" className="w-screen h-screen overflow-hidden bg-black text-white">
      <InteractiveCanvas config={config} setConfig={setConfig} />
    </main>
  );
}
