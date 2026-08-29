import { CarSpecs } from '../types';
import apexImage from '../assets/images/apex_rx_rotary_1787741722110.jpg';
import kanjoImage from '../assets/images/kanjo_vspec_hatch_1787741740656.jpg';
import phantomImage from '../assets/images/phantom_gtr_1787741760782.jpg';
import supraImage from '../assets/images/supra_anime_jdm_1787997291605.jpg';
import evoImage from '../assets/images/evo_anime_touge_1787997311792.jpg';

export const HIGHWAY_CARS: CarSpecs[] = [
  {
    id: 'supra-twin-turbo',
    name: 'Shinigami MK4 Supra',
    codename: '2JZ-GTE TWIN-TURBO',
    engineType: 'twinturbo',
    engineName: '3.0L Sequential Twin-Turbo Inline-6',
    engineDescription:
      'Legendary bulletproof 2JZ highway powerhouse. Features triple circular halo projector headlights, polished step-lip chrome rims, aggressive aero hoop wing, and Hiroshima JDM license plate.',
    imageUrl: supraImage,
    horsepower: 340,
    weightKg: 1490,
    idleRpm: 900,
    redlineRpm: 8400,
    hasTurbo: true,
    maxBoostPsi: 18.5,
    gearRatios: [3.827, 2.36, 1.685, 1.312, 1.0, 0.793],
    finalDriveRatio: 3.266,
    bodyColor: '#dc2626', // Candy Crimson Red
    rimColor: '#f1f5f9', // Polished Chrome Lip
    accentColor: '#f43f5e',
    topSpeedKmh: 310,
  },
  {
    id: 'evo-phantom',
    name: 'Touge Monster Evo V',
    codename: '4G63-T RALLY AWD',
    engineType: 'rallyturbo',
    engineName: '2.0L Turbocharged DOHC 16V',
    engineDescription:
      'WRC homologation monster tuned for midnight Touge runs. Massive bumper rally fog lights, NACA hood extractors, high rally wing, and aggressive anti-lag boost spool.',
    imageUrl: evoImage,
    horsepower: 295,
    weightKg: 1260,
    idleRpm: 1050,
    redlineRpm: 8500,
    hasTurbo: true,
    maxBoostPsi: 17.0,
    gearRatios: [2.785, 1.95, 1.407, 1.031, 0.761, 0.65],
    finalDriveRatio: 4.529,
    bodyColor: '#cbd5e1', // Scotia Silver Metallic
    rimColor: '#d97706', // Anodized Bronze Rims
    accentColor: '#38bdf8',
    topSpeedKmh: 272,
  },
  {
    id: 'phantom-turbo',
    name: 'Midnight Phantom GT-R',
    codename: 'RB26 HIGHWAY MONSTER',
    engineType: 'turbo',
    engineName: '2.6L Twin-Turbocharged Inline-6',
    engineDescription:
      'Legendary highway weapon with a deep, authoritative straight-six rumble, massive boost build, and signature blow-off valve flutter on every gear shift and lift-off.',
    imageUrl: phantomImage,
    horsepower: 330,
    weightKg: 1530,
    idleRpm: 950,
    redlineRpm: 8200,
    hasTurbo: true,
    maxBoostPsi: 18.0,
    gearRatios: [3.827, 2.36, 1.685, 1.312, 1.0, 0.793],
    finalDriveRatio: 3.545,
    bodyColor: '#0284c7', // Bayside Midnight Blue
    rimColor: '#d97706', // Classic Anodized Gold
    accentColor: '#a855f7',
    topSpeedKmh: 295,
  },
  {
    id: 'apex-rotary',
    name: 'Apex RX-Rotary',
    codename: 'RE-SPIRIT 13B',
    engineType: 'rotary',
    engineName: '1.3L Twin-Rotor Sequential Turbo',
    engineDescription:
      'High-revving rotary powerplant known for its unique buzzing, raspy exhaust harmonics, featherweight inertia, and lightning-fast throttle response.',
    imageUrl: apexImage,
    horsepower: 280,
    weightKg: 1240,
    idleRpm: 1100,
    redlineRpm: 9000,
    hasTurbo: true,
    maxBoostPsi: 14.5,
    gearRatios: [3.483, 2.015, 1.391, 1.0, 0.762, 0.62],
    finalDriveRatio: 4.1,
    bodyColor: '#e11d48', // Vibrant Crimson Red
    rimColor: '#f1f5f9', // Polished Silver
    accentColor: '#f43f5e',
    topSpeedKmh: 265,
  },
  {
    id: 'kanjo-vtec',
    name: 'Kanjo V-Spec Hatch',
    codename: 'B18C SCREAMER',
    engineType: 'vtec',
    engineName: '1.8L DOHC VTEC Naturally Aspirated',
    engineDescription:
      'High-compression naturally aspirated screamer. Crisp and agile at lower revs, switching cam lobes at 5,800 RPM for an unmistakable race-engine scream.',
    imageUrl: kanjoImage,
    horsepower: 220,
    weightKg: 1060,
    idleRpm: 900,
    redlineRpm: 8600,
    vtecCrossoverRpm: 5800,
    hasTurbo: false,
    maxBoostPsi: 0,
    gearRatios: [3.23, 2.105, 1.458, 1.107, 0.848, 0.71],
    finalDriveRatio: 4.4,
    bodyColor: '#f8fafc', // Championship Pearl White
    rimColor: '#1e293b', // Gunmetal Bronze
    accentColor: '#06b6d4',
    topSpeedKmh: 238,
  },
];
