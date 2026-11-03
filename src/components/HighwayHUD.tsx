import React, { useState } from 'react';
import { HighwayHUDState, CarSpecs, CameraMode, TransmissionMode } from '../types';
import {
  ShieldAlert,
  Volume2,
  VolumeX,
  RotateCcw,
  Car,
  Camera,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Activity,
  Radio,
  Compass,
  Zap,
} from 'lucide-react';

interface HighwayHUDProps {
  hud: HighwayHUDState;
  carSpecs: CarSpecs;
  onRestart: () => void;
  onSelectCar: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onCycleCamera?: () => void;
  onSetCameraMode?: (mode: CameraMode) => void;
  onToggleTransmission?: () => void;
}

export const HighwayHUD: React.FC<HighwayHUDProps> = ({
  hud,
  carSpecs,
  onRestart,
  onSelectCar,
  isMuted,
  onToggleMute,
  onCycleCamera,
  onSetCameraMode,
  onToggleTransmission,
}) => {
  const [isManualExpanded, setIsManualExpanded] = useState(true);
  const [activeManualTab, setActiveManualTab] = useState<'standard' | 'gears' | 'cameras'>('standard');

  // Tachometer Angle Calculation (from -130 deg to +130 deg = 260 deg sweep)
  const rpmPercent = Math.min(1.15, Math.max(0, hud.rpm / carSpecs.redlineRpm));
  const needleDeg = -130 + rpmPercent * 260;
  const isNearRedline = hud.rpm >= carSpecs.redlineRpm * 0.91;

  // Boost Gauge Angle Calculation (from -120 deg to +120 deg = 240 deg sweep)
  const maxPsi = carSpecs.maxBoostPsi || 18;
  const boostPercent = Math.min(1.0, Math.max(0, hud.boostPsi / maxPsi));
  const boostNeedleDeg = -120 + boostPercent * 240;

  // High-Speed Edge Motion Blur & Speed Lines intensity (from 110 to 280+ km/h)
  const speedIntensity = Math.min(1.0, Math.max(0, (hud.speedKmh - 105) / 165));

  // Key pressed helper
  const isKeyPressed = (...keys: string[]) => {
    if (!hud.activeKeys) return false;
    return keys.some((k) => hud.activeKeys?.includes(k));
  };

  const cameraNames: Record<CameraMode, { label: string; short: string }> = {
    touge: { label: 'Touge 3/4 Chase', short: 'TOUGE 3/4' },
    rear: { label: 'Rear Wing Chase', short: 'REAR CHASE' },
    hood: { label: 'Hood Cockpit POV', short: 'HOOD POV' },
    cinematic: { label: 'Cinematic Trackside', short: 'CINEMATIC' },
  };

  const currentCam = hud.cameraMode || 'touge';
  const currentTrans = hud.transmissionMode || 'manual';

  // 8-LED Shift Indicator Lights
  const shiftLedCount = 8;
  const activeLeds = Math.min(shiftLedCount, Math.floor(rpmPercent * shiftLedCount));

  return (
    <div
      id="highway_hud_root"
      className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-5 md:p-6 select-none overflow-hidden"
    >
      {/* High-Speed Radial Speed Lines & Edge Blur Effect */}
      {speedIntensity > 0.05 && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-150 z-0"
          style={{ opacity: speedIntensity }}
        >
          {/* Edge Motion Blur Vignette */}
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at 60% 50%, transparent 42%, rgba(15, 23, 42, ${
                speedIntensity * 0.6
              }) 82%, rgba(3, 7, 18, ${speedIntensity * 0.92}) 100%)`,
            }}
          />

          {/* Dynamic Radial Speed Streaks */}
          <svg className="absolute inset-0 w-full h-full opacity-70">
            <defs>
              <linearGradient id="speedStreakGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
                <stop offset="65%" stopColor="#ffffff" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line x1="100%" y1="8%" x2="55%" y2="48%" stroke="url(#speedStreakGrad)" strokeWidth="1.5" />
            <line x1="100%" y1="20%" x2="58%" y2="50%" stroke="url(#speedStreakGrad)" strokeWidth="2.5" />
            <line x1="100%" y1="36%" x2="62%" y2="52%" stroke="url(#speedStreakGrad)" strokeWidth="1.2" />
            <line x1="100%" y1="76%" x2="60%" y2="55%" stroke="url(#speedStreakGrad)" strokeWidth="2.0" />
            <line x1="100%" y1="92%" x2="56%" y2="58%" stroke="url(#speedStreakGrad)" strokeWidth="3.0" />
            <line x1="0%" y1="6%" x2="45%" y2="46%" stroke="url(#speedStreakGrad)" strokeWidth="2.0" />
            <line x1="0%" y1="24%" x2="48%" y2="49%" stroke="url(#speedStreakGrad)" strokeWidth="1.5" />
            <line x1="0%" y1="84%" x2="46%" y2="56%" stroke="url(#speedStreakGrad)" strokeWidth="2.5" />
            <line x1="0%" y1="96%" x2="44%" y2="59%" stroke="url(#speedStreakGrad)" strokeWidth="3.5" />
          </svg>
        </div>
      )}

      {/* Top Header Bar: Route Info, Vehicle Status, Quick Modes, Controls */}
      <div className="flex flex-wrap justify-between items-start gap-3 z-10">
        {/* Left Header: Japanese Route & Car Spec Pod */}
        <div className="flex items-center gap-3">
          {/* Palmont Carbon Canyon Route Badge */}
          <div className="hidden sm:flex items-center space-x-3 p-2.5 px-4 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-slate-800 shadow-xl">
            <div className="w-8 h-8 rounded-lg bg-red-600 border border-red-400/60 flex items-center justify-center font-black text-white text-xs tracking-tighter shadow-[0_0_12px_rgba(239,68,68,0.5)]">
              NFS
            </div>
            <div>
              <div className="text-[9px] font-mono font-bold text-amber-400 tracking-wider uppercase flex items-center gap-1.5">
                <Compass className="w-3 h-3 text-cyan-400" />
                PALMONT CITY // CARBON CANYON
              </div>
              <div className="text-xs font-black text-slate-200 tracking-wide flex items-center gap-2">
                <span>{carSpecs.crew || 'STACKED DECK'}</span>
                <span className="text-[9px] font-mono text-cyan-400 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700">
                  {carSpecs.classType || 'TUNER'}
                </span>
              </div>
            </div>
          </div>

          {/* Car Engine & Model Badge */}
          <div className="p-3 px-4 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-800 shadow-xl flex items-center space-x-3.5">
            <div>
              <div className="text-[9px] font-black tracking-widest text-cyan-400 uppercase flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full animate-pulse"
                  style={{
                    backgroundColor: carSpecs.underglowColor || '#00f0ff',
                    boxShadow: `0 0 10px ${carSpecs.underglowColor || '#00f0ff'}`,
                  }}
                />
                <span>{carSpecs.engineName}</span>
              </div>
              <div className="text-lg font-black italic tracking-wide text-white">
                {carSpecs.name}
              </div>
            </div>

            {/* Special Engine Feature Lamps */}
            {carSpecs.engineType === 'gtrhero' && (
              <div className="px-2.5 py-1.5 rounded-xl border bg-blue-950/80 text-blue-300 border-blue-400 text-[10px] font-mono font-black uppercase tracking-wider shadow-[0_0_15px_rgba(59,130,246,0.6)]">
                DOGBOX
              </div>
            )}

            {carSpecs.engineType === 'v8muscle' && (
              <div className="px-2.5 py-1.5 rounded-xl border bg-amber-950/80 text-amber-300 border-amber-400 text-[10px] font-mono font-black uppercase tracking-wider shadow-[0_0_15px_rgba(245,158,11,0.6)]">
                HEMI V8
              </div>
            )}

            {carSpecs.engineType === 'exoticv10' && (
              <div className="px-2.5 py-1.5 rounded-xl border bg-rose-950/80 text-rose-300 border-rose-400 text-[10px] font-mono font-black uppercase tracking-wider shadow-[0_0_15px_rgba(244,63,94,0.6)]">
                V10 FSI
              </div>
            )}

            {carSpecs.engineType === 'vtec' && (
              <div
                className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all duration-150 ${
                  hud.isVtecActive
                    ? 'bg-rose-500 text-white border-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.9)] scale-105 animate-pulse'
                    : 'bg-slate-950/60 text-slate-500 border-slate-800'
                }`}
              >
                VTEC
              </div>
            )}

            {carSpecs.hasTurbo && (
              <div
                className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-mono font-black uppercase tracking-wider transition-all ${
                  hud.boostPsi > 7
                    ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.85)] scale-105'
                    : 'bg-slate-950/60 text-slate-400 border-slate-800'
                }`}
              >
                +{hud.boostPsi.toFixed(1)} PSI
              </div>
            )}
          </div>
        </div>

        {/* Right Header: Camera Toggle, Transmission Toggle, Distance, Sound, Switch Car */}
        <div className="flex items-center flex-wrap justify-end gap-2.5 pointer-events-auto">
          {/* Camera Mode Pill Switcher */}
          <button
            id="camera_mode_toggle_btn"
            onClick={onCycleCamera}
            className="p-2.5 px-3.5 rounded-2xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-800 text-slate-200 hover:text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center space-x-2 transition-all shadow-lg active:scale-95 group"
            title="Cycle Camera View (Press 'C')"
          >
            <Camera className="w-4 h-4 text-cyan-400 group-hover:rotate-12 transition-transform" />
            <div className="text-left">
              <div className="text-[8px] text-slate-400 uppercase leading-none">CAM [C]</div>
              <div className="text-cyan-300 text-[11px] leading-tight font-black">
                {cameraNames[currentCam]?.short || 'TOUGE'}
              </div>
            </div>
          </button>

          {/* Transmission Mode MT / AT Pill Switcher */}
          <button
            id="transmission_mode_toggle_btn"
            onClick={onToggleTransmission}
            className="p-2.5 px-3.5 rounded-2xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-800 text-slate-200 hover:text-white font-mono text-xs font-bold uppercase tracking-wider flex items-center space-x-2 transition-all shadow-lg active:scale-95 group"
            title="Toggle Manual / Auto Transmission (Press 'T')"
          >
            <Radio className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
            <div className="text-left">
              <div className="text-[8px] text-slate-400 uppercase leading-none">TRANS [T]</div>
              <div className="text-amber-300 text-[11px] leading-tight font-black">
                {currentTrans === 'manual' ? '6-SPEED MT' : 'SPORT AUTO'}
              </div>
            </div>
          </button>

          {/* Distance Run */}
          <div className="p-2.5 px-3.5 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-slate-800 text-right">
            <div className="text-[8px] font-bold uppercase tracking-widest text-slate-400">
              DISTANCE
            </div>
            <div className="text-base font-mono font-black text-amber-400 leading-tight">
              {hud.distanceKm.toFixed(2)} <span className="text-[9px] text-slate-400">KM</span>
            </div>
          </div>

          {/* Sound Mute Toggle */}
          <button
            onClick={onToggleMute}
            className="p-3 rounded-2xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-800 text-slate-300 hover:text-white transition-all shadow-lg active:scale-95"
            title="Toggle Engine Audio (Press 'M')"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
          </button>

          {/* Select Car Button */}
          <button
            onClick={onSelectCar}
            className="p-3 px-3.5 rounded-2xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-800 text-slate-300 hover:text-white font-bold text-xs uppercase tracking-wider flex items-center space-x-1.5 transition-all shadow-lg active:scale-95"
            title="Back to Car Selection (Press 'Esc')"
          >
            <Car className="w-4 h-4 text-purple-400" />
            <span className="hidden sm:inline">Garage</span>
          </button>
        </div>
      </div>

      {/* Center: Crash Overlay */}
      {hud.isCrashed && (
        <div className="self-center p-8 px-10 md:px-14 rounded-3xl bg-slate-950/95 backdrop-blur-xl border border-rose-500/60 shadow-[0_0_60px_rgba(244,63,94,0.4)] text-center space-y-5 animate-fadeIn pointer-events-auto z-30">
          <div className="inline-flex p-3 rounded-2xl bg-rose-950/80 border border-rose-500/50 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.4)]">
            <ShieldAlert className="w-8 h-8 animate-bounce" />
          </div>

          <div>
            <h2 className="text-3xl md:text-4xl font-black italic tracking-wide uppercase text-transparent bg-clip-text bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 drop-shadow-[0_0_25px_rgba(244,63,94,0.6)]">
              HIGHWAY CRASH
            </h2>
            <p className="text-xs font-mono font-bold text-slate-400 tracking-wider mt-1">
              SURVIVED {hud.distanceKm.toFixed(2)} KM ON THE TOKYO EXPRESSWAY
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={onRestart}
              className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black italic tracking-widest uppercase text-xs flex items-center space-x-2 shadow-[0_0_25px_rgba(6,182,212,0.4)] active:scale-95 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Drive Again (Space)</span>
            </button>

            <button
              onClick={onSelectCar}
              className="px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold tracking-wider uppercase text-xs flex items-center space-x-2 border border-slate-700 active:scale-95 transition-all"
            >
              <Car className="w-4 h-4" />
              <span>Change Car (Esc)</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Row: Detailed Interactive Controls Manual & Instrument Cluster */}
      <div className="flex flex-col lg:flex-row justify-between items-end gap-4 z-10">
        {/* Left Bottom: Interactive Real-Time Responsive Controls Manual */}
        <div
          id="controls_manual_pod"
          className="rounded-2xl bg-slate-950/90 backdrop-blur-lg border border-slate-800 shadow-2xl p-3.5 max-w-sm pointer-events-auto transition-all duration-200 hidden md:block"
        >
          {/* Header with expand/collapse */}
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-cyan-400" />
              <span className="text-[11px] font-black uppercase text-slate-200 tracking-wider font-mono">
                CONTROLS MANUAL
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono text-slate-500 uppercase">
                {currentTrans === 'manual' ? 'MT Active' : 'AT Active'}
              </span>
              <button
                onClick={() => setIsManualExpanded(!isManualExpanded)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                title={isManualExpanded ? 'Collapse Manual' : 'Expand Manual'}
              >
                {isManualExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {isManualExpanded && (
            <div className="pt-2.5 space-y-2 text-[11px] font-mono">
              {/* Category Tabs */}
              <div className="flex gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800/60">
                <button
                  onClick={() => setActiveManualTab('standard')}
                  className={`flex-1 py-1 text-[10px] font-bold rounded-lg transition-all ${
                    activeManualTab === 'standard'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Standard
                </button>
                <button
                  onClick={() => setActiveManualTab('gears')}
                  className={`flex-1 py-1 text-[10px] font-bold rounded-lg transition-all ${
                    activeManualTab === 'gears'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  1-6 Gears
                </button>
                <button
                  onClick={() => setActiveManualTab('cameras')}
                  className={`flex-1 py-1 text-[10px] font-bold rounded-lg transition-all ${
                    activeManualTab === 'cameras'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Views & Extras
                </button>
              </div>

              {/* Tab 1: Standard Driving & Steering */}
              {activeManualTab === 'standard' && (
                <div className="space-y-1.5 text-slate-300">
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400">Throttle (Gas):</span>
                    <div className="flex gap-1">
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('ArrowUp', 'KeyW', 'w', 'W')
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-[0_0_10px_rgba(52,211,153,0.8)] scale-105'
                            : 'bg-slate-900 text-slate-200 border-slate-700'
                        }`}
                      >
                        W
                      </kbd>
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('ArrowUp')
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-[0_0_10px_rgba(52,211,153,0.8)] scale-105'
                            : 'bg-slate-900 text-slate-200 border-slate-700'
                        }`}
                      >
                        ▲
                      </kbd>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400">Brake / Slowdown:</span>
                    <div className="flex gap-1">
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('ArrowDown', 'KeyS', 's', 'S')
                            ? 'bg-rose-500 text-white border-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.8)] scale-105'
                            : 'bg-slate-900 text-slate-200 border-slate-700'
                        }`}
                      >
                        S
                      </kbd>
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('ArrowDown')
                            ? 'bg-rose-500 text-white border-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.8)] scale-105'
                            : 'bg-slate-900 text-slate-200 border-slate-700'
                        }`}
                      >
                        ▼
                      </kbd>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-400">Steer / Lane Switch:</span>
                    <div className="flex gap-1">
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('KeyA', 'a', 'A', 'ArrowLeft')
                            ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.8)] scale-105'
                            : 'bg-slate-900 text-slate-200 border-slate-700'
                        }`}
                      >
                        A / ◀
                      </kbd>
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('KeyD', 'd', 'D', 'ArrowRight')
                            ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.8)] scale-105'
                            : 'bg-slate-900 text-slate-200 border-slate-700'
                        }`}
                      >
                        D / ▶
                      </kbd>
                    </div>
                  </div>

                  <div className="flex items-center justify-between py-0.5 pt-1 border-t border-slate-800/60">
                    <span className="text-slate-400">Sequential Shift:</span>
                    <div className="flex gap-1">
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('ShiftLeft', 'ShiftRight', 'KeyE', 'e', 'E')
                            ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.8)] scale-105'
                            : 'bg-slate-900 text-amber-300 border-amber-500/40'
                        }`}
                      >
                        SHIFT / E (▲)
                      </kbd>
                      <kbd
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold transition-all ${
                          isKeyPressed('ControlLeft', 'ControlRight', 'KeyQ', 'q', 'Q')
                            ? 'bg-rose-500 text-white border-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.8)] scale-105'
                            : 'bg-slate-900 text-rose-300 border-rose-500/40'
                        }`}
                      >
                        CTRL / Q (▼)
                      </kbd>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Direct 1-6 H-Shifter Gears */}
              {activeManualTab === 'gears' && (
                <div className="space-y-2">
                  <div className="text-[10px] text-slate-400 leading-snug">
                    Press <span className="text-cyan-300 font-bold">1 to 6</span> on keyboard to instantly drop into any gear ratio:
                  </div>

                  <div className="grid grid-cols-6 gap-1 pt-1">
                    {[1, 2, 3, 4, 5, 6].map((g) => (
                      <div
                        key={g}
                        className={`py-2 text-center rounded-xl border font-mono font-black text-xs transition-all ${
                          hud.gear === g
                            ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.8)] scale-105'
                            : 'bg-slate-900 text-slate-400 border-slate-800'
                        }`}
                      >
                        {g}
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                    <span>Transmission Switch:</span>
                    <kbd
                      onClick={onToggleTransmission}
                      className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 border border-amber-500/40 font-bold cursor-pointer hover:bg-slate-800 active:scale-95 transition-all"
                    >
                      Press 'T' (MT/AT)
                    </kbd>
                  </div>
                </div>
              )}

              {/* Tab 3: Camera Angles & Quick Controls */}
              {activeManualTab === 'cameras' && (
                <div className="space-y-1.5">
                  <div className="text-[10px] text-slate-400 leading-snug">
                    Press <span className="text-cyan-300 font-bold">'C'</span> to switch dynamic camera angles:
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    {(['touge', 'rear', 'hood', 'cinematic'] as CameraMode[]).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => onSetCameraMode?.(mode)}
                        className={`px-2 py-1.5 rounded-xl border text-[10px] font-mono font-bold text-left transition-all ${
                          currentCam === mode
                            ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-md scale-102'
                            : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {cameraNames[mode].short}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/60">
                    <span>Quick Reset:</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-200 border border-slate-700 font-bold">
                      SPACE
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Garage / Cars:</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-200 border border-slate-700 font-bold">
                      ESC
                    </kbd>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Bottom: High-Precision Instrument Cluster & Visualizers */}
        <div className="flex flex-wrap items-end justify-end gap-3.5">
          {/* Telemetry Pod: Lateral G-Force & 4-Lane Shuto Tracker */}
          <div className="hidden sm:flex flex-col items-center gap-2 p-3 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-slate-800 shadow-xl">
            {/* Lateral G-Meter Circle */}
            <div className="flex flex-col items-center">
              <div className="text-[8px] font-mono font-black text-cyan-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Activity className="w-2.5 h-2.5" />
                LATERAL G
              </div>
              <div className="relative w-16 h-16 rounded-full border border-slate-800 bg-slate-900 flex items-center justify-center">
                {/* Crosshairs */}
                <div className="absolute w-full h-[1px] bg-slate-800" />
                <div className="absolute h-full w-[1px] bg-slate-800" />
                <div className="absolute w-8 h-8 rounded-full border border-slate-800/80" />

                {/* Moving G-Force reticle */}
                <div
                  className="w-2.5 h-2.5 rounded-full bg-cyan-400 border border-cyan-200 shadow-[0_0_8px_rgba(6,182,212,0.9)] transition-all duration-75"
                  style={{
                    transform: `translate(${Math.max(-24, Math.min(24, (hud.lateralG || 0) * 18))}px, 0px)`,
                  }}
                />
              </div>
              <div className="text-[10px] font-mono font-bold text-slate-300 mt-1">
                {(hud.lateralG || 0).toFixed(2)} G
              </div>
            </div>

            {/* 4-Lane Position Tracker */}
            <div className="w-full pt-1.5 border-t border-slate-800 flex flex-col items-center">
              <div className="text-[8px] font-mono text-slate-500 uppercase tracking-widest mb-1">
                LANE
              </div>
              <div className="flex gap-1">
                {[0, 1, 2, 3].map((lane) => (
                  <div
                    key={lane}
                    className={`w-3.5 h-1.5 rounded-sm transition-all duration-150 ${
                      hud.laneIndex === lane
                        ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] scale-110'
                        : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Secondary Analog Gauge: Turbo Boost / Vacuum Dial (For Turbocharged Vehicles) */}
          {carSpecs.hasTurbo && (
            <div className="relative w-28 h-28 rounded-full bg-slate-950/90 backdrop-blur-md border border-slate-800 shadow-xl hidden md:flex items-center justify-center">
              <svg className="absolute inset-0 w-full h-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="4"
                  strokeDasharray="200 100"
                  strokeDashoffset="-20"
                />
                <circle
                  cx="56"
                  cy="56"
                  r="44"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="4"
                  strokeDasharray="200 100"
                  strokeDashoffset={200 - (boostPercent * 200) - 20}
                  strokeLinecap="round"
                  className="transition-all duration-75"
                />
              </svg>

              {/* Boost Needle */}
              <div
                className="absolute w-full h-full flex items-center justify-center transition-transform duration-75"
                style={{ transform: `rotate(${boostNeedleDeg}deg)` }}
              >
                <div className="w-0.5 h-11 bg-gradient-to-t from-transparent via-cyan-400 to-cyan-300 rounded-full shadow-[0_0_8px_rgba(56,189,248,0.9)] -translate-y-5" />
              </div>

              {/* Center Readout */}
              <div className="relative z-10 text-center">
                <div className="text-[7px] font-mono font-bold text-slate-500 uppercase tracking-widest">
                  BOOST
                </div>
                <div className="text-sm font-mono font-black text-cyan-300 leading-none">
                  {hud.boostPsi.toFixed(1)}
                </div>
                <div className="text-[8px] font-mono text-slate-400">PSI</div>
              </div>
            </div>
          )}

          {/* Pedal Gauges (Gas & Brake Bar) */}
          <div className="flex space-x-2 items-end p-3 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-slate-800">
            {/* Throttle Bar */}
            <div className="flex flex-col items-center">
              <div className="w-3.5 h-24 bg-slate-950 rounded-full border border-slate-800 overflow-hidden flex flex-col justify-end p-0.5">
                <div
                  className="w-full bg-gradient-to-t from-emerald-500 to-cyan-400 rounded-full transition-all duration-75 shadow-[0_0_10px_rgba(52,211,153,0.6)]"
                  style={{ height: `${Math.round(hud.throttle * 100)}%` }}
                />
              </div>
              <span className="text-[9px] font-mono font-bold text-slate-500 mt-1 uppercase">GAS</span>
            </div>

            {/* Brake Bar */}
            <div className="flex flex-col items-center">
              <div className="w-3.5 h-24 bg-slate-950 rounded-full border border-slate-800 overflow-hidden flex flex-col justify-end p-0.5">
                <div
                  className="w-full bg-gradient-to-t from-rose-600 to-rose-400 rounded-full transition-all duration-75 shadow-[0_0_10px_rgba(244,63,94,0.6)]"
                  style={{ height: `${Math.round(hud.brake * 100)}%` }}
                />
              </div>
              <span className="text-[9px] font-mono font-bold text-slate-500 mt-1 uppercase">BRK</span>
            </div>
          </div>

          {/* Main Tachometer Gauge Dial with JGTC Shift Lights */}
          <div className="flex flex-col items-center gap-1.5">
            {/* 8-Stage LED Shift Lights */}
            <div className="flex gap-1 p-1 px-2.5 rounded-full bg-slate-950/90 border border-slate-800 shadow-md">
              {Array.from({ length: shiftLedCount }).map((_, i) => {
                const isActive = i < activeLeds;
                let colorClass = 'bg-slate-800';
                if (isActive) {
                  if (i < 4) colorClass = 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]';
                  else if (i < 6) colorClass = 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]';
                  else colorClass = 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,1.0)] animate-pulse';
                }
                return (
                  <div
                    key={i}
                    className={`w-2.5 h-2 rounded-sm transition-all duration-75 ${colorClass}`}
                  />
                );
              })}
            </div>

            {/* Dial Housing */}
            <div
              id="tachometer_cluster"
              className={`relative w-56 h-56 sm:w-64 sm:h-64 rounded-full bg-slate-950/90 backdrop-blur-lg border-2 shadow-2xl flex items-center justify-center transition-all ${
                hud.isRedlineBouncing
                  ? 'border-rose-500 shadow-[0_0_40px_rgba(244,63,94,0.6)] animate-pulse'
                  : isNearRedline
                  ? 'border-amber-500 shadow-[0_0_30px_rgba(245,158,11,0.4)]'
                  : 'border-cyan-500/40 shadow-[0_0_30px_rgba(6,182,212,0.2)]'
              }`}
            >
              {/* Outer Circular Dial Marks */}
              <svg className="absolute inset-0 w-full h-full -rotate-90">
                {/* Background Arc */}
                <circle
                  cx="50%"
                  cy="50%"
                  r="42%"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="6"
                  strokeDasharray="470 200"
                  strokeDashoffset="-35"
                />
                {/* Active RPM Fill Arc */}
                <circle
                  cx="50%"
                  cy="50%"
                  r="42%"
                  fill="none"
                  stroke={hud.isRedlineBouncing ? '#ef4444' : isNearRedline ? '#f59e0b' : '#06b6d4'}
                  strokeWidth="8"
                  strokeDasharray="470 200"
                  strokeDashoffset={470 - (rpmPercent * 470) - 35}
                  strokeLinecap="round"
                  className="transition-all duration-75"
                />
              </svg>

              {/* Dial Needle */}
              <div
                className="absolute w-full h-full flex items-center justify-center transition-transform duration-75"
                style={{ transform: `rotate(${needleDeg}deg)` }}
              >
                <div className="w-1 h-24 bg-gradient-to-t from-transparent via-rose-500 to-rose-400 rounded-full shadow-[0_0_12px_rgba(244,63,94,0.8)] -translate-y-12" />
              </div>

              {/* Center Gauge Hub & Digital Readouts */}
              <div className="relative z-10 w-38 h-38 sm:w-44 sm:h-44 rounded-full bg-slate-900/95 border border-slate-800 flex flex-col items-center justify-center text-center shadow-inner">
                {/* Shift Light / Rev Alert */}
                {isNearRedline && (
                  <div className="absolute top-2.5 px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono font-black text-[9px] uppercase tracking-widest animate-bounce shadow-md">
                    {hud.isRedlineBouncing ? 'REV LIMIT' : 'SHIFT UP'}
                  </div>
                )}

                {/* Digital Gear Indicator */}
                <div className="flex items-center space-x-1">
                  <span className="text-[9px] font-mono text-slate-500 font-bold uppercase">GEAR</span>
                  <span className="text-3xl sm:text-4xl font-black italic font-mono text-cyan-400 drop-shadow-[0_0_15px_rgba(6,182,212,0.6)]">
                    {hud.gear}
                  </span>
                </div>

                {/* Speedometer (KM/H) */}
                <div className="text-2xl sm:text-3xl font-black font-mono text-white tracking-tight -mt-1">
                  {hud.speedKmh}
                  <span className="text-xs font-normal text-slate-400 ml-1">KM/H</span>
                </div>

                {/* Precise Numeric RPM */}
                <div className="text-xs font-mono font-bold text-slate-400 mt-0.5">
                  {hud.rpm.toLocaleString()} <span className="text-[9px] text-slate-500">RPM</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
