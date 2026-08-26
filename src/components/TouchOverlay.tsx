import React, { useEffect, useState } from 'react';
import { HighwayEngine } from '../game/HighwayEngine';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, ChevronUp, ChevronDown } from 'lucide-react';

interface TouchOverlayProps {
  engine: HighwayEngine | null;
}

export const TouchOverlay: React.FC<TouchOverlayProps> = ({ engine }) => {
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      setIsTouchDevice(true);
    }
  }, []);

  if (!isTouchDevice || !engine) return null;

  return (
    <div
      id="touch_overlay"
      className="absolute inset-0 pointer-events-none z-30 flex justify-between items-end p-6 select-none"
    >
      {/* Left Hand: Lane Switch Arrows & Downshift */}
      <div className="flex flex-col space-y-3 pointer-events-auto">
        <div className="flex space-x-3">
          {/* Lane Up (Left) */}
          <button
            onTouchStart={() => engine.shiftLane(-1)}
            className="w-14 h-14 rounded-2xl bg-slate-900/80 active:bg-cyan-600/80 border border-cyan-500/40 backdrop-blur-md flex items-center justify-center text-cyan-400 active:text-white shadow-lg active:scale-95 transition-all"
          >
            <ArrowLeft className="w-7 h-7" />
          </button>

          {/* Lane Down (Right) */}
          <button
            onTouchStart={() => engine.shiftLane(1)}
            className="w-14 h-14 rounded-2xl bg-slate-900/80 active:bg-cyan-600/80 border border-cyan-500/40 backdrop-blur-md flex items-center justify-center text-cyan-400 active:text-white shadow-lg active:scale-95 transition-all"
          >
            <ArrowRight className="w-7 h-7" />
          </button>
        </div>

        {/* Downshift Gear */}
        <button
          onTouchStart={() => engine.shiftDown()}
          className="w-full py-2.5 rounded-xl bg-rose-950/80 active:bg-rose-600 border border-rose-500/40 backdrop-blur-md flex items-center justify-center space-x-1 text-rose-300 active:text-white text-xs font-mono font-black uppercase shadow-lg active:scale-95"
        >
          <ChevronDown className="w-4 h-4" />
          <span>GEAR DOWN</span>
        </button>
      </div>

      {/* Right Hand: Throttle, Brake & Upshift */}
      <div className="flex flex-col space-y-3 pointer-events-auto">
        {/* Upshift Gear */}
        <button
          onTouchStart={() => engine.shiftUp()}
          className="w-full py-2.5 rounded-xl bg-cyan-950/80 active:bg-cyan-600 border border-cyan-500/40 backdrop-blur-md flex items-center justify-center space-x-1 text-cyan-300 active:text-white text-xs font-mono font-black uppercase shadow-lg active:scale-95"
        >
          <ChevronUp className="w-4 h-4" />
          <span>GEAR UP</span>
        </button>

        <div className="flex space-x-3">
          {/* Brake Pedal */}
          <button
            onTouchStart={() => engine.setInput({ brake: 1 })}
            onTouchEnd={() => engine.setInput({ brake: 0 })}
            className="w-16 h-16 rounded-2xl bg-slate-900/80 active:bg-rose-600/80 border border-slate-700 backdrop-blur-md flex items-center justify-center text-slate-400 active:text-white shadow-lg active:scale-95 transition-all"
          >
            <ArrowDown className="w-8 h-8" />
          </button>

          {/* Gas / Throttle Pedal */}
          <button
            onTouchStart={() => engine.setInput({ throttle: 1 })}
            onTouchEnd={() => engine.setInput({ throttle: 0 })}
            className="w-16 h-16 rounded-2xl bg-emerald-950/80 active:bg-emerald-500/90 border border-emerald-500/40 backdrop-blur-md flex items-center justify-center text-emerald-400 active:text-white shadow-lg active:scale-95 transition-all"
          >
            <ArrowUp className="w-8 h-8" />
          </button>
        </div>
      </div>
    </div>
  );
};
