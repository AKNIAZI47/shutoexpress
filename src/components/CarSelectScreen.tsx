import React, { useState } from 'react';
import { CarSpecs } from '../types';
import { HIGHWAY_CARS } from '../data/cars';
import { sound } from '../utils/audio';
import { Gauge, Zap, Flame, Play, Volume2, ArrowRight, Activity } from 'lucide-react';

interface CarSelectScreenProps {
  selectedCar: CarSpecs;
  onSelectCar: (car: CarSpecs) => void;
  onStartDrive: () => void;
}

export const CarSelectScreen: React.FC<CarSelectScreenProps> = ({
  selectedCar,
  onSelectCar,
  onStartDrive,
}) => {
  const [previewingCarId, setPreviewingCarId] = useState<string | null>(null);

  // Quick Audio Preview Function
  const handlePreviewSound = (car: CarSpecs, e: React.MouseEvent) => {
    e.stopPropagation();
    sound.init();
    sound.setCarEngine(car.engineType);
    setPreviewingCarId(car.id);

    // Simulate quick throttle rev sweep
    let currentRpm = car.idleRpm;
    let targetRpm = car.redlineRpm * 0.9;
    let step = 0;

    const interval = window.setInterval(() => {
      step++;
      if (step < 12) {
        currentRpm += (targetRpm - currentRpm) * 0.35;
        sound.update(currentRpm, car.redlineRpm, 1.0, car.hasTurbo ? 12 : 0, false);
      } else if (step === 12) {
        // Lift off!
        sound.update(currentRpm, car.redlineRpm, 0.0, 0, false);
        if (car.hasTurbo) sound.playBlowOffValveFlutter(14);
        sound.playExhaustBackfire();
      } else if (step < 24) {
        currentRpm = Math.max(car.idleRpm, currentRpm - 450);
        sound.update(currentRpm, car.redlineRpm, 0.0, 0, false);
      } else {
        window.clearInterval(interval);
        sound.stopEngine();
        setPreviewingCarId(null);
      }
    }, 60);
  };

  return (
    <div
      id="car_select_screen"
      className="relative w-full h-full bg-slate-950 flex flex-col justify-between p-8 md:p-12 overflow-y-auto select-none"
    >
      {/* Background Cyber Glow */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-cyan-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="relative z-10 space-y-2">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] font-mono font-bold text-cyan-400 uppercase tracking-widest">
          <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
          <span>SHUTO ENDLESS HIGHWAY RUNNER</span>
        </div>

        <h1 className="text-4xl md:text-5xl font-black italic tracking-wide uppercase text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-white to-purple-400 drop-shadow-[0_0_30px_rgba(6,182,212,0.5)]">
          SELECT YOUR MACHINE
        </h1>
        <p className="text-sm text-slate-400 max-w-2xl">
          Free vehicle selection. Pure manual transmission highway driving with real-time acoustic engine synthesis. Pick any machine and hit the expressway.
        </p>
      </div>

      {/* 5 Cars Cards Grid */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5 my-6">
        {HIGHWAY_CARS.map((car, index) => {
          const isSelected = selectedCar.id === car.id;
          const isPreviewing = previewingCarId === car.id;

          return (
            <div
              key={car.id}
              onClick={() => {
                sound.init();
                sound.playGearShift();
                onSelectCar(car);
              }}
              className={`relative p-5 rounded-3xl backdrop-blur-md cursor-pointer transition-all duration-200 border flex flex-col justify-between space-y-4 ${
                isSelected
                  ? 'bg-slate-900/90 border-cyan-400 shadow-[0_0_35px_rgba(6,182,212,0.3)] scale-[1.02]'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700 hover:bg-slate-900/70'
              }`}
            >
              {/* Card Header & Engine Badge */}
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className="px-2 py-0.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                    CHASSIS 0{index + 1}
                  </span>

                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                      car.engineType === 'twinturbo'
                        ? 'bg-red-950/60 text-red-300 border-red-500/40'
                        : car.engineType === 'rallyturbo'
                        ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                        : car.engineType === 'rotary'
                        ? 'bg-rose-950/60 text-rose-300 border-rose-500/40'
                        : car.engineType === 'vtec'
                        ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
                        : 'bg-purple-950/60 text-purple-300 border-purple-500/40'
                    }`}
                  >
                    {car.engineType.toUpperCase()}
                  </span>
                </div>

                {/* Stylized 3/4 Night Render Car Image */}
                {car.imageUrl && (
                  <div className="relative w-full h-44 rounded-2xl overflow-hidden mb-4 border border-slate-800/80 group-hover:border-slate-700 transition-all bg-slate-950">
                    <img
                      src={car.imageUrl}
                      alt={car.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center transform hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-80 pointer-events-none" />
                    <div
                      className="absolute bottom-2 left-3 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded backdrop-blur-md border"
                      style={{
                        backgroundColor: `${car.accentColor}22`,
                        borderColor: `${car.accentColor}55`,
                        color: car.accentColor,
                      }}
                    >
                      3/4 NIGHT SPEC
                    </div>
                  </div>
                )}

                <h3 className="text-2xl font-black italic tracking-wide text-white">
                  {car.name}
                </h3>
                <div className="text-xs font-mono font-bold text-cyan-400 uppercase mt-0.5">
                  {car.codename}
                </div>

                <p className="text-xs text-slate-400 mt-3 leading-relaxed">
                  {car.engineDescription}
                </p>
              </div>

              {/* Engine Specs Matrix */}
              <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800/80 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">REDLINE</span>
                  <span className="font-bold text-white text-sm">{car.redlineRpm.toLocaleString()} RPM</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">POWER</span>
                  <span className="font-bold text-amber-400 text-sm">{car.horsepower} HP</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">TRANSMISSION</span>
                  <span className="font-bold text-slate-300">6-SPEED MANUAL</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">TOP SPEED</span>
                  <span className="font-bold text-cyan-400">{car.topSpeedKmh} KM/H</span>
                </div>
              </div>

              {/* Sound Character & Preview Button */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5 text-purple-400" />
                    <span>ACOUSTIC PROFILE</span>
                  </div>

                  <button
                    onClick={(e) => handlePreviewSound(car, e)}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center space-x-1.5 transition-all border ${
                      isPreviewing
                        ? 'bg-rose-600 text-white border-rose-400 animate-pulse'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                    }`}
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>{isPreviewing ? 'REV TEST...' : 'TEST EXHAUST'}</span>
                  </button>
                </div>

                <div className="text-[11px] text-slate-400 italic bg-slate-950/50 p-2.5 rounded-xl border border-slate-800/60">
                  {car.engineType === 'rotary' && '⚡ High-pitched buzzy rotary note, 9k RPM limiter bounce'}
                  {car.engineType === 'vtec' && '⚡ Naturally aspirated scream with 5,800 RPM VTEC cam shift'}
                  {car.engineType === 'turbo' && '⚡ Deep inline-6 growl + BOV flutter on lift-off and shifts'}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Controls */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-800">
        <div className="text-xs font-mono text-slate-400">
          <span className="text-cyan-400 font-bold">PRO-TIP:</span> Use Manual Gears (Shift / Ctrl). Bogging occurs if you are in 6th gear at low speed!
        </div>

        <button
          id="btn_start_highway_run"
          onClick={() => {
            sound.init();
            sound.playGearShift();
            onStartDrive();
          }}
          className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-slate-950 font-black italic tracking-widest uppercase text-sm flex items-center justify-center space-x-3 shadow-[0_0_35px_rgba(6,182,212,0.5)] active:scale-95 transition-all cursor-pointer"
        >
          <span>HIT THE HIGHWAY</span>
          <ArrowRight className="w-5 h-5 text-slate-950" />
        </button>
      </div>
    </div>
  );
};
