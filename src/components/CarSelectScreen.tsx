import React, { useState } from 'react';
import { CarSpecs } from '../types';
import { HIGHWAY_CARS } from '../data/cars';
import { sound } from '../utils/audio';
import { Gauge, Zap, Flame, Volume2, ArrowRight, Activity, Shield, Award, Sparkles } from 'lucide-react';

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
  const [selectedFilter, setSelectedFilter] = useState<'All' | 'Tuner' | 'Muscle' | 'Exotic'>('All');

  // Quick Audio Preview Function
  const handlePreviewSound = (car: CarSpecs, e: React.MouseEvent) => {
    e.stopPropagation();
    sound.init();
    sound.setCarEngine(car.engineType);
    setPreviewingCarId(car.id);

    let currentRpm = car.idleRpm;
    let targetRpm = car.redlineRpm * 0.92;
    let step = 0;

    const interval = window.setInterval(() => {
      step++;
      if (step < 14) {
        currentRpm += (targetRpm - currentRpm) * 0.35;
        sound.update(currentRpm, car.redlineRpm, 1.0, car.hasTurbo ? 16 : 0, false);
      } else if (step === 14) {
        sound.update(currentRpm, car.redlineRpm, 0.0, 0, false);
        if (car.hasTurbo) sound.playBlowOffValveFlutter(16);
        sound.playExhaustBackfire();
      } else if (step < 26) {
        currentRpm = Math.max(car.idleRpm, currentRpm - 420);
        sound.update(currentRpm, car.redlineRpm, 0.0, 0, false);
      } else {
        window.clearInterval(interval);
        sound.stopEngine();
        setPreviewingCarId(null);
      }
    }, 55);
  };

  const filteredCars =
    selectedFilter === 'All'
      ? HIGHWAY_CARS
      : HIGHWAY_CARS.filter((c) => c.classType === selectedFilter);

  return (
    <div
      id="car_select_screen"
      className="relative w-full h-full bg-slate-950 flex flex-col justify-between p-6 md:p-10 overflow-y-auto select-none"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 10%, rgba(30, 58, 138, 0.18) 0%, rgba(3, 7, 18, 0.95) 75%),
          linear-gradient(rgba(15, 23, 42, 0.25) 1px, transparent 1px),
          linear-gradient(90deg, rgba(15, 23, 42, 0.25) 1px, transparent 1px)`,
        backgroundSize: '100% 100%, 32px 32px, 32px 32px',
      }}
    >
      {/* Background Ambient Glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-[600px] h-[600px] bg-red-600/10 rounded-full blur-[140px] pointer-events-none" />

      {/* Header Bar */}
      <div className="relative z-10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center space-x-2.5 px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-800 text-[11px] font-mono font-bold uppercase tracking-widest">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.9)] animate-pulse" />
            <span className="text-cyan-400">PALMONT CITY & CANYON RUN</span>
            <span className="text-slate-500">//</span>
            <span className="text-amber-400">NEED FOR SPEED SPEC</span>
          </div>

          {/* Class Filters (Tuner / Muscle / Exotic) */}
          <div className="flex items-center gap-1.5 bg-slate-900/90 p-1 rounded-2xl border border-slate-800">
            {(['All', 'Tuner', 'Muscle', 'Exotic'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setSelectedFilter(filter)}
                className={`px-3 py-1 rounded-xl text-xs font-mono font-black uppercase tracking-wider transition-all cursor-pointer ${
                  selectedFilter === filter
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 shadow-[0_0_15px_rgba(6,182,212,0.5)]'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h1 className="text-3xl md:text-5xl font-black italic tracking-wide uppercase text-transparent bg-clip-text bg-gradient-to-r from-white via-cyan-200 to-blue-400 drop-shadow-[0_0_35px_rgba(6,182,212,0.6)]">
            AUTOSCULPT MACHINE ROSTER
          </h1>
          <p className="text-xs md:text-sm text-slate-400 max-w-3xl mt-1 leading-relaxed">
            Need for Speed: Carbon class hierarchy. Pick your crew machine — the legendary BMW M3 GTR hero car, Darius’s Stacked Deck Le Mans quattro, Bushido Tuners, or 21st Street HEMI Muscle.
          </p>
        </div>
      </div>

      {/* Cars Grid */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 my-6">
        {filteredCars.map((car, index) => {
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
              className={`relative p-4 rounded-3xl backdrop-blur-md cursor-pointer transition-all duration-200 border flex flex-col justify-between space-y-3.5 group ${
                isSelected
                  ? 'bg-slate-900/95 border-cyan-400 shadow-[0_0_35px_rgba(6,182,212,0.4)] scale-[1.02]'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/80'
              }`}
            >
              {/* Card Header & Badges */}
              <div>
                <div className="flex justify-between items-center mb-2.5">
                  <span className="px-2 py-0.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[9px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                    {car.crew || `CHASSIS 0${index + 1}`}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {/* Class badge */}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                        car.classType === 'Exotic'
                          ? 'bg-rose-950/70 text-rose-300 border-rose-500/50 shadow-[0_0_8px_rgba(244,63,94,0.4)]'
                          : car.classType === 'Muscle'
                          ? 'bg-amber-950/70 text-amber-300 border-amber-500/50 shadow-[0_0_8px_rgba(245,158,11,0.4)]'
                          : 'bg-cyan-950/70 text-cyan-300 border-cyan-500/50 shadow-[0_0_8px_rgba(6,182,212,0.4)]'
                      }`}
                    >
                      {car.classType || 'TUNER'}
                    </span>
                    <span className="text-[9px] font-mono text-slate-500 font-bold">
                      {car.tier || 'Tier 2'}
                    </span>
                  </div>
                </div>

                {/* Car Image Preview */}
                {car.imageUrl && (
                  <div className="relative w-full h-36 rounded-2xl overflow-hidden mb-3 border border-slate-800/80 bg-slate-950 group-hover:border-slate-700 transition-all">
                    <img
                      src={car.imageUrl}
                      alt={car.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center transform group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-85 pointer-events-none" />

                    {/* Underglow Pill on Image */}
                    <div className="absolute bottom-2 left-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur-md border border-slate-800 text-[9px] font-mono text-slate-300 font-bold">
                      <span
                        className="w-2 h-2 rounded-full animate-pulse"
                        style={{
                          backgroundColor: car.underglowColor,
                          boxShadow: `0 0 8px ${car.underglowColor}`,
                        }}
                      />
                      <span>NEON</span>
                    </div>

                    {/* Vinyl Badge */}
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-950/80 backdrop-blur-md border border-slate-800 text-[8px] font-mono font-bold text-slate-400">
                      AUTOSCULPT
                    </div>
                  </div>
                )}

                <h3 className="text-xl font-black italic tracking-wide text-white leading-tight">
                  {car.name}
                </h3>
                <div className="text-[10px] font-mono font-bold text-cyan-400 uppercase mt-0.5 tracking-wider">
                  {car.codename}
                </div>

                <p className="text-[11px] text-slate-400 mt-2 leading-relaxed line-clamp-3">
                  {car.engineDescription}
                </p>
              </div>

              {/* Specs Matrix */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800/80 text-[10px] font-mono">
                  <div>
                    <span className="text-[8px] text-slate-500 block uppercase">POWER</span>
                    <span className="font-bold text-amber-400">{car.horsepower} HP</span>
                  </div>

                  <div>
                    <span className="text-[8px] text-slate-500 block uppercase">TOP SPEED</span>
                    <span className="font-bold text-cyan-300">{car.topSpeedKmh} KM/H</span>
                  </div>

                  <div>
                    <span className="text-[8px] text-slate-500 block uppercase">REDLINE</span>
                    <span className="font-bold text-slate-300">{car.redlineRpm.toLocaleString()}</span>
                  </div>

                  <div>
                    <span className="text-[8px] text-slate-500 block uppercase">WEIGHT</span>
                    <span className="font-bold text-slate-400">{car.weightKg} KG</span>
                  </div>
                </div>

                {/* Exhaust Audio Preview */}
                <button
                  onClick={(e) => handlePreviewSound(car, e)}
                  className={`w-full py-1.5 rounded-xl text-[10px] font-bold font-mono uppercase tracking-wider flex items-center justify-center space-x-1.5 transition-all border cursor-pointer ${
                    isPreviewing
                      ? 'bg-rose-600 text-white border-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.6)] animate-pulse'
                      : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300 border-slate-700/80 hover:text-white'
                  }`}
                >
                  <Volume2 className="w-3 h-3 text-cyan-400" />
                  <span>{isPreviewing ? 'REV TEST...' : 'EXHAUST AUDIO'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Controls */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-800/90">
        <div className="flex items-center space-x-3 text-xs font-mono text-slate-400">
          <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_rgba(6,182,212,0.9)]" />
          <span>
            <strong className="text-white">SELECTED:</strong> {selectedCar.name} ({selectedCar.classType || 'Tuner'}) // {selectedCar.horsepower} HP // Underglow Active
          </span>
        </div>

        <button
          id="btn_start_highway_run"
          onClick={() => {
            sound.init();
            sound.playGearShift();
            onStartDrive();
          }}
          className="w-full sm:w-auto px-10 py-4 rounded-2xl bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600 hover:from-cyan-300 hover:to-indigo-500 text-slate-950 font-black italic tracking-widest uppercase text-sm flex items-center justify-center space-x-3 shadow-[0_0_35px_rgba(6,182,212,0.6)] active:scale-95 transition-all cursor-pointer"
        >
          <span>ENTER PALMONT CANYON RUN</span>
          <ArrowRight className="w-5 h-5 text-slate-950" />
        </button>
      </div>
    </div>
  );
};
