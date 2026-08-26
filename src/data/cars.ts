import { CarSpecs } from '../types';
import apexImage from '../assets/images/apex_rx_rotary_1787741722110.jpg';
import kanjoImage from '../assets/images/kanjo_vspec_hatch_1787741740656.jpg';
import phantomImage from '../assets/images/phantom_gtr_1787741760782.jpg';

export const HIGHWAY_CARS: CarSpecs[] = [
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
];
