import React from 'react';
import { HighwayHUDState, CarSpecs } from '../types';
import { Gauge, Zap, Flame, ShieldAlert, ArrowUp, ArrowDown, Volume2, VolumeX, RotateCcw, Car } from 'lucide-react';
import { sound } from '../utils/audio';

interface HighwayHUDProps {
  hud: HighwayHUDState;
  carSpecs: CarSpecs;
  onRestart: () => void;
  onSelectCar: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}

export const HighwayHUD: React.FC<HighwayHUDProps> = ({
  hud,
  carSpecs,
  onRestart,
  onSelectCar,
  isMuted,
  onToggleMute,
}) => {
  // Tachometer Angle Calculation (from -130 deg to +130 deg = 260 deg sweep)
  const rpmPercent = Math.min(1.1, Math.max(0, hud.rpm / carSpecs.redlineRpm));
  const needleDeg = -130 + rpmPercent * 260;
  const isNearRedline = hud.rpm >= carSpecs.redlineRpm * 0.92;

  // High-Speed Edge Motion Blur & Speed Lines intensity (from 110 to 280+ km/h)
  const speedIntensity = Math.min(1.0, Math.max(0, (hud.speedKmh - 110) / 160));

  return (
    <div id="highway_hud_root" className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-6 select-none overflow-hidden">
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
              background: `radial-gradient(ellipse at 65% 55%, transparent 45%, rgba(15, 23, 42, ${
                speedIntensity * 0.55
              }) 85%, rgba(3, 7, 18, ${speedIntensity * 0.85}) 100%)`,
            }}
          />

          {/* Dynamic Radial Speed Streaks */}
          <svg className="absolute inset-0 w-full h-full opacity-60">
            <defs>
              <linearGradient id="speedStreakGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
                <stop offset="70%" stopColor="#ffffff" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Top & Bottom Edge Speed Streaks */}
            <line x1="100%" y1="10%" x2="55%" y2="48%" stroke="url(#speedStreakGrad)" strokeWidth="1.5" />
            <line x1="100%" y1="22%" x2="58%" y2="50%" stroke="url(#speedStreakGrad)" strokeWidth="2.5" />
            <line x1="100%" y1="35%" x2="62%" y2="52%" stroke="url(#speedStreakGrad)" strokeWidth="1.2" />
            <line x1="100%" y1="78%" x2="60%" y2="55%" stroke="url(#speedStreakGrad)" strokeWidth="2.0" />
            <line x1="100%" y1="90%" x2="56%" y2="58%" stroke="url(#speedStreakGrad)" strokeWidth="3.0" />
            <line x1="0%" y1="8%" x2="45%" y2="46%" stroke="url(#speedStreakGrad)" strokeWidth="2.0" />
            <line x1="0%" y1="25%" x2="48%" y2="49%" stroke="url(#speedStreakGrad)" strokeWidth="1.5" />
            <line x1="0%" y1="85%" x2="46%" y2="56%" stroke="url(#speedStreakGrad)" strokeWidth="2.5" />
            <line x1="0%" y1="95%" x2="44%" y2="59%" stroke="url(#speedStreakGrad)" strokeWidth="3.5" />
          </svg>
        </div>
      )}

      {/* Top Bar: Car Name, Distance, Mute, Select Car */}
      <div className="flex justify-between items-start">
        {/* Car Engine Badge */}
        <div className="p-3.5 px-5 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-slate-800 shadow-xl flex items-center space-x-4">
          <div>
            <div className="text-[10px] font-black tracking-widest text-cyan-400 uppercase flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              {carSpecs.engineName}
            </div>
            <div className="text-xl font-black italic tracking-wide text-white">
              {carSpecs.name}
            </div>
          </div>

          {/* VTEC or Turbo Lamp */}
          {carSpecs.engineType === 'vtec' && (
            <div
              className={`px-3 py-1.5 rounded-xl border text-[11px] font-black uppercase tracking-wider transition-all duration-150 ${
                hud.isVtecActive
                  ? 'bg-rose-500 text-white border-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.8)] scale-105 animate-pulse'
                  : 'bg-slate-950/60 text-slate-500 border-slate-800'
              }`}
            >
              VTEC
            </div>
          )}

          {carSpecs.hasTurbo && (
            <div
              className={`px-3 py-1.5 rounded-xl border text-[11px] font-mono font-black uppercase tracking-wider transition-all ${
                hud.boostPsi > 8
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.8)] scale-105'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800'
              }`}
            >
              +{hud.boostPsi} PSI
            </div>
          )}
        </div>

        {/* Top Controls: Distance, Sound, Switch Car */}
        <div className="flex items-center space-x-3 pointer-events-auto">
          {/* Distance Run */}
          <div className="p-3 px-4 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-slate-800 text-right">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              DISTANCE RUN
            </div>
            <div className="text-lg font-mono font-black text-amber-400">
              {hud.distanceKm.toFixed(2)} KM
            </div>
          </div>

          {/* Sound Mute Toggle */}
          <button
            onClick={onToggleMute}
            className="p-3 rounded-2xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-800 text-slate-300 hover:text-white transition-all shadow-lg active:scale-95"
            title="Toggle Engine Audio"
          >
            {isMuted ? <VolumeX className="w-5 h-5 text-rose-400" /> : <Volume2 className="w-5 h-5 text-cyan-400" />}
          </button>

          {/* Select Car Button */}
          <button
            onClick={onSelectCar}
            className="p-3 px-4 rounded-2xl bg-slate-900/85 hover:bg-slate-800 backdrop-blur-md border border-slate-800 text-slate-300 hover:text-white font-bold text-xs uppercase tracking-wider flex items-center space-x-2 transition-all shadow-lg active:scale-95"
          >
            <Car className="w-4 h-4 text-purple-400" />
            <span>Select Car</span>
          </button>
        </div>
      </div>

      {/* Center: Crash Overlay */}
      {hud.isCrashed && (
        <div className="self-center p-8 px-12 rounded-3xl bg-slate-950/95 backdrop-blur-xl border border-rose-500/60 shadow-[0_0_60px_rgba(244,63,94,0.4)] text-center space-y-5 animate-fadeIn pointer-events-auto">
          <div className="inline-flex p-3 rounded-2xl bg-rose-950/80 border border-rose-500/50 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.4)]">
            <ShieldAlert className="w-8 h-8 animate-bounce" />
          </div>

          <div>
            <h2 className="text-4xl font-black italic tracking-wide uppercase text-transparent bg-clip-text bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 drop-shadow-[0_0_25px_rgba(244,63,94,0.6)]">
              HIGHWAY CRASH
            </h2>
            <p className="text-xs font-mono font-bold text-slate-400 tracking-wider mt-1">
              SURVIVED {hud.distanceKm.toFixed(2)} KM ON THE SHUTO EXPRESSWAY
            </p>
          </div>

          <div className="flex justify-center space-x-4 pt-2">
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

      {/* Bottom Center & Right: Dashboard Gauges */}
      <div className="flex justify-between items-end">
        {/* Left Bottom: Controls Legend */}
        <div className="p-4 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-slate-800 text-[11px] font-mono text-slate-400 space-y-1.5 hidden md:block">
          <div className="text-[10px] font-black uppercase text-cyan-400 tracking-widest mb-1">
            CONTROLS MANUAL
          </div>
          <div className="flex items-center gap-2">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 font-bold">▲ / W</kbd> Throttle
            <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 font-bold ml-2">▼ / S</kbd> Brake
          </div>
          <div className="flex items-center gap-2">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 font-bold">◀ / A</kbd> Lane Up
            <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 font-bold ml-2">▶ / D</kbd> Lane Down
          </div>
          <div className="flex items-center gap-2">
            <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-cyan-500/40 font-bold">SHIFT / E</kbd> Upshift
            <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-rose-300 border border-rose-500/40 font-bold ml-2">CTRL / Q</kbd> Downshift
          </div>
        </div>

        {/* Right Bottom: High-Precision Analog & Digital Tachometer Instrument Cluster */}
        <div className="flex items-end space-x-4">
          {/* Pedal Gauges */}
          <div className="flex space-x-2 items-end p-3 rounded-2xl bg-slate-900/85 backdrop-blur-md border border-slate-800">
            {/* Throttle Bar */}
            <div className="flex flex-col items-center">
              <div className="w-3.5 h-24 bg-slate-950 rounded-full border border-slate-800 overflow-hidden flex flex-col justify-end p-0.5">
                <div
                  className="w-full bg-gradient-to-t from-emerald-500 to-cyan-400 rounded-full transition-all duration-75 shadow-[0_0_10px_rgba(52,211,153,0.5)]"
                  style={{ height: `${Math.round(hud.throttle * 100)}%` }}
                />
              </div>
              <span className="text-[9px] font-mono font-bold text-slate-500 mt-1 uppercase">GAS</span>
            </div>

            {/* Brake Bar */}
            <div className="flex flex-col items-center">
              <div className="w-3.5 h-24 bg-slate-950 rounded-full border border-slate-800 overflow-hidden flex flex-col justify-end p-0.5">
                <div
                  className="w-full bg-gradient-to-t from-rose-600 to-rose-400 rounded-full transition-all duration-75 shadow-[0_0_10px_rgba(244,63,94,0.5)]"
                  style={{ height: `${Math.round(hud.brake * 100)}%` }}
                />
              </div>
              <span className="text-[9px] font-mono font-bold text-slate-500 mt-1 uppercase">BRK</span>
            </div>
          </div>

          {/* Main Tachometer Gauge Dial */}
          <div
            id="tachometer_cluster"
            className={`relative w-64 h-64 rounded-full bg-slate-950/90 backdrop-blur-lg border-2 shadow-2xl flex items-center justify-center transition-all ${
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
                cx="128"
                cy="128"
                r="105"
                fill="none"
                stroke="#1e293b"
                strokeWidth="6"
                strokeDasharray="470 200"
                strokeDashoffset="-35"
              />
              {/* Active RPM Fill Arc */}
              <circle
                cx="128"
                cy="128"
                r="105"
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
            <div className="relative z-10 w-44 h-44 rounded-full bg-slate-900/95 border border-slate-800 flex flex-col items-center justify-center text-center shadow-inner">
              {/* Shift Light / Rev Alert */}
              {isNearRedline && (
                <div className="absolute top-3 px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono font-black text-[9px] uppercase tracking-widest animate-bounce shadow-md">
                  {hud.isRedlineBouncing ? 'REV LIMIT' : 'SHIFT UP'}
                </div>
              )}

              {/* Digital Gear Indicator */}
              <div className="flex items-center space-x-1">
                <span className="text-[10px] font-mono text-slate-500 font-bold uppercase">GEAR</span>
                <span className="text-4xl font-black italic font-mono text-cyan-400 drop-shadow-[0_0_15px_rgba(6,182,212,0.6)]">
                  {hud.gear}
                </span>
              </div>

              {/* Speedometer (KM/H) */}
              <div className="text-3xl font-black font-mono text-white tracking-tight -mt-1">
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
  );
};
