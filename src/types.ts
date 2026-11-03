export type EngineType =
  | 'rotary'
  | 'vtec'
  | 'turbo'
  | 'twinturbo'
  | 'rallyturbo'
  | 'v8muscle'
  | 'gtrhero'
  | 'exoticv10';

export type CameraMode = 'touge' | 'rear' | 'hood' | 'cinematic';
export type TransmissionMode = 'manual' | 'auto';

export interface CarSpecs {
  id: string;
  name: string;
  codename: string;
  engineType: EngineType;
  engineName: string;
  engineDescription: string;
  crew?: string;
  classType?: 'Tuner' | 'Muscle' | 'Exotic';
  tier?: 'Tier 1' | 'Tier 2' | 'Tier 3';
  imageUrl?: string;
  horsepower: number;
  weightKg: number;
  idleRpm: number;
  redlineRpm: number;
  vtecCrossoverRpm?: number;
  hasTurbo: boolean;
  maxBoostPsi?: number;
  gearRatios: number[]; // 1st to 6th gear ratios
  finalDriveRatio: number;
  bodyColor: string;
  rimColor: string;
  accentColor: string;
  underglowColor: string;
  vinylStyle?: string;
  topSpeedKmh: number;
}

export interface ManualTransmission {
  gear: number; // 1 to 6
  clutchEngaged: boolean;
  isShifting: boolean;
  shiftCooldown: number;
}

export interface HighwayCarInput {
  throttle: number; // 0 to 1
  brake: number; // 0 to 1
  steerLane: number; // -1 (move up/left lane), 0, 1 (move down/right lane)
}

export interface TrafficCar {
  id: number;
  lane: number; // 0, 1, 2, 3 (lane index across highway)
  x: number; // position along road (player is around x = 0, traffic spawns at x > 300)
  targetLane: number;
  speed: number; // road speed in m/s
  length: number;
  width: number;
  color: string;
  type: 'sedan' | 'suv' | 'truck' | 'sports' | 'racer';
  modelType: string;
  isBraking: boolean;
}

export interface HighwayHUDState {
  speedKmh: number;
  speedMph: number;
  rpm: number;
  redlineRpm: number;
  gear: number;
  isRedlineBouncing: boolean;
  isVtecActive: boolean;
  boostPsi: number;
  throttle: number;
  brake: number;
  distanceKm: number;
  isCrashed: boolean;
  exhaustFlameActive: boolean;
  laneIndex: number;
  cameraMode: CameraMode;
  transmissionMode: TransmissionMode;
  lateralG: number;
  activeKeys: string[];
}

export type GameScreen = 'select' | 'drive';

