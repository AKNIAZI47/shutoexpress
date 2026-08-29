import React, { useState, useEffect, useRef, useCallback } from 'react';
import { CarSpecs, GameScreen, HighwayHUDState } from './types';
import { HIGHWAY_CARS } from './data/cars';
import { HighwayEngine } from './game/HighwayEngine';
import { HighwayHUD } from './components/HighwayHUD';
import { CarSelectScreen } from './components/CarSelectScreen';
import { TouchOverlay } from './components/TouchOverlay';
import { sound } from './utils/audio';

export default function App() {
  const [screen, setScreen] = useState<GameScreen>('select');
  const [selectedCar, setSelectedCar] = useState<CarSpecs>(HIGHWAY_CARS[0]);
  const [isMuted, setIsMuted] = useState(false);

  // Highway HUD state
  const [hudState, setHudState] = useState<HighwayHUDState>({
    speedKmh: 0,
    speedMph: 0,
    rpm: 1000,
    redlineRpm: 9000,
    gear: 1,
    isRedlineBouncing: false,
    isVtecActive: false,
    boostPsi: 0,
    throttle: 0,
    brake: 0,
    distanceKm: 0,
    isCrashed: false,
    exhaustFlameActive: false,
    laneIndex: 2,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HighwayEngine | null>(null);

  // Crash callback
  const handleCrash = useCallback((distanceKm: number, maxSpeedKmh: number) => {
    // Crash state is updated automatically in HUD
  }, []);

  // Mount/Unmount Highway Engine
  useEffect(() => {
    if (screen === 'drive' && canvasRef.current) {
      sound.init();

      const engine = new HighwayEngine({
        canvas: canvasRef.current,
        carSpecs: selectedCar,
        onHUDUpdate: (hud) => setHudState(hud),
        onCrash: handleCrash,
      });

      engineRef.current = engine;

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    }
  }, [screen, selectedCar, handleCrash]);

  // Global Keyboard Event Controller
  useEffect(() => {
    if (screen !== 'drive') return;

    const keysPressed: Record<string, boolean> = {};

    const syncActiveKeys = () => {
      const activeList = Object.keys(keysPressed).filter((k) => keysPressed[k]);
      engineRef.current?.setActiveKeys(activeList);
    };

    const updateThrottleBrake = () => {
      if (!engineRef.current) return;
      const throttle =
        keysPressed['ArrowUp'] || keysPressed['KeyW'] || keysPressed['w'] || keysPressed['W']
          ? 1
          : 0;
      const brake =
        keysPressed['ArrowDown'] || keysPressed['KeyS'] || keysPressed['s'] || keysPressed['S']
          ? 1
          : 0;

      engineRef.current.setInput({ throttle, brake });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent scrolling page with arrow keys
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      // Audio Context resume on any key
      sound.resume();

      // Crash Restart
      if (hudState.isCrashed && (e.code === 'Space' || e.code === 'Enter')) {
        engineRef.current?.resetRace();
        return;
      }

      // Back to Car Select Screen
      if (e.code === 'Escape') {
        sound.stopEngine();
        setScreen('select');
        return;
      }

      // Toggle Audio Mute
      if (e.code === 'KeyM') {
        const muted = sound.toggleMute();
        setIsMuted(muted);
        return;
      }

      // Cycle Camera Mode (C key)
      if (e.code === 'KeyC') {
        engineRef.current?.cycleCameraMode();
        return;
      }

      // Toggle Transmission MT / AT (T key)
      if (e.code === 'KeyT') {
        engineRef.current?.toggleTransmissionMode();
        return;
      }

      // Direct Gear Selection (Keys 1 to 6)
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(e.code)) {
        const gearNum = parseInt(e.code.replace('Digit', ''), 10);
        engineRef.current?.setGearDirect(gearNum);
        return;
      }

      // Gear Upshift (Shift or E)
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
        engineRef.current?.shiftUp();
        return;
      }

      // Gear Downshift (Ctrl or Q)
      if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyQ') {
        engineRef.current?.shiftDown();
        return;
      }

      // Lane Switching (ArrowLeft / ArrowRight or A / D)
      if (!keysPressed[e.code]) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.key === 'a' || e.key === 'A') {
          engineRef.current?.shiftLane(-1);
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.key === 'd' || e.key === 'D') {
          engineRef.current?.shiftLane(1);
        }
      }

      keysPressed[e.code] = true;
      keysPressed[e.key] = true;
      syncActiveKeys();
      updateThrottleBrake();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed[e.code] = false;
      keysPressed[e.key] = false;
      syncActiveKeys();
      updateThrottleBrake();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [screen, hudState.isCrashed]);

  const handleToggleMute = () => {
    const muted = sound.toggleMute();
    setIsMuted(muted);
  };

  const handleRestartRun = () => {
    engineRef.current?.resetRace();
  };

  const handleBackToSelect = () => {
    sound.stopEngine();
    setScreen('select');
  };

  const handleCycleCamera = () => {
    engineRef.current?.cycleCameraMode();
  };

  const handleSetCameraMode = (mode: import('./types').CameraMode) => {
    engineRef.current?.setCameraMode(mode);
  };

  const handleToggleTransmission = () => {
    engineRef.current?.toggleTransmissionMode();
  };

  return (
    <div id="highway_game_container" className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* 1. Car Selection Screen */}
      {screen === 'select' && (
        <CarSelectScreen
          selectedCar={selectedCar}
          onSelectCar={(car) => setSelectedCar(car)}
          onStartDrive={() => {
            sound.init();
            setScreen('drive');
          }}
        />
      )}

      {/* 2. 3D Highway Drive Simulation */}
      {screen === 'drive' && (
        <div className="relative w-full h-full">
          <canvas
            id="highway_canvas"
            ref={canvasRef}
            className="w-full h-full block bg-slate-950 cursor-crosshair"
          />

          {/* Instrument Cluster & HUD */}
          <HighwayHUD
            hud={hudState}
            carSpecs={selectedCar}
            onRestart={handleRestartRun}
            onSelectCar={handleBackToSelect}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            onCycleCamera={handleCycleCamera}
            onSetCameraMode={handleSetCameraMode}
            onToggleTransmission={handleToggleTransmission}
          />

          {/* On-Screen Touch Controls for Mobile/Tablet */}
          <TouchOverlay engine={engineRef.current} />
        </div>
      )}
    </div>
  );
}
