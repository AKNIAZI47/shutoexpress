import { CarSpecs } from '../types';
import apexImage from '../assets/images/apex_rx_rotary_1787741722110.jpg';
import kanjoImage from '../assets/images/kanjo_vspec_hatch_1787741740656.jpg';
import phantomImage from '../assets/images/phantom_gtr_1787741760782.jpg';
import supraImage from '../assets/images/supra_anime_jdm_1787997291605.jpg';
import evoImage from '../assets/images/evo_anime_touge_1787997311792.jpg';

export const HIGHWAY_CARS: CarSpecs[] = [
  {
    id: 'm3-gtr-hero',
    name: 'BMW M3 GTR E46',
    codename: 'PALMONT HERO SPEC',
    crew: 'Hero Machine',
    classType: 'Exotic',
    tier: 'Tier 3',
    engineType: 'gtrhero',
    engineName: '4.0L P60B40 Race V8 + Dogbox Whine',
    engineDescription:
      'The legendary prologue hero machine from Need for Speed Carbon and Most Wanted. Features screaming 4.0L V8 roar, straight-cut dog-ring transmission whine whistle, carbon fiber roof, dual vented bonnet, side-exit exhausts, and iconic blue vinyl livery.',
    imageUrl: phantomImage,
    horsepower: 445,
    weightKg: 1350,
    idleRpm: 1100,
    redlineRpm: 8800,
    hasTurbo: false,
    maxBoostPsi: 0,
    gearRatios: [3.45, 2.32, 1.74, 1.38, 1.12, 0.91],
    finalDriveRatio: 3.62,
    bodyColor: '#c0c8d0', // Titanium Silver Metallic
    rimColor: '#f1f5f9', // Chrome Lip Multi-Spoke
    accentColor: '#1d4ed8', // Hero Royal Blue Vinyl
    underglowColor: '#00f0ff', // Vivid Ice Blue Neon
    vinylStyle: 'Hero Cobalt Blue Striping & Side Cutouts',
    topSpeedKmh: 325,
  },
  {
    id: 'audi-lemans-darius',
    name: 'Audi Le Mans quattro',
    codename: 'DARIUS / STACKED DECK',
    crew: 'Stacked Deck',
    classType: 'Exotic',
    tier: 'Tier 3',
    engineType: 'exoticv10',
    engineName: '5.0L Twin-Turbo FSI V10',
    engineDescription:
      'The apex boss vehicle of Palmont City, piloted by Darius. Screaming high-revving mid-engine twin-turbo V10 with brutal all-wheel launch, sleek carbon sideblades, swept LED headlights, and aerodynamic underfloor ground-effects.',
    imageUrl: supraImage,
    horsepower: 610,
    weightKg: 1530,
    idleRpm: 950,
    redlineRpm: 8600,
    hasTurbo: true,
    maxBoostPsi: 19.5,
    gearRatios: [3.64, 2.38, 1.72, 1.34, 1.05, 0.84],
    finalDriveRatio: 3.25,
    bodyColor: '#0f172a', // Metallic Obsidian Black
    rimColor: '#94a3b8', // Smoked Gunmetal Rims
    accentColor: '#dc2626', // Crimson Red Blade & Calipers
    underglowColor: '#ef4444', // Sinister Blood Red Neon
    vinylStyle: 'Stacked Deck Carbon Accents & Red Pinstripes',
    topSpeedKmh: 345,
  },
  {
    id: 'evo-phantom',
    name: 'Lancer Evolution IX MR',
    codename: 'BUSHIDO / TUNER SPEC',
    crew: 'Bushido',
    classType: 'Tuner',
    tier: 'Tier 2',
    engineType: 'rallyturbo',
    engineName: '2.0L 4G63-T MIVEC Turbo',
    engineDescription:
      'Kenji-crew tuned Touge and highway assault weapon. Violent anti-lag turbo spool, aggressive WRC vented carbon hood, roof vortex generator fins, rally bumper fogs, and razor-sharp lane weaves.',
    imageUrl: evoImage,
    horsepower: 385,
    weightKg: 1280,
    idleRpm: 1050,
    redlineRpm: 8500,
    hasTurbo: true,
    maxBoostPsi: 21.0,
    gearRatios: [2.785, 1.95, 1.407, 1.031, 0.761, 0.65],
    finalDriveRatio: 4.529,
    bodyColor: '#cbd5e1', // Scotia Silver Metallic
    rimColor: '#d97706', // Volk Anodized Bronze
    accentColor: '#06b6d4', // Electric Teal Graphics
    underglowColor: '#06b6d4', // Electric Teal Neon
    vinylStyle: 'Bushido Cyber Tribal & Carbon Hood',
    topSpeedKmh: 288,
  },
  {
    id: 'challenger-muscle',
    name: 'Dodge Challenger SRT8',
    codename: '21ST STREET / ANGIE SPEC',
    crew: '21st Street',
    classType: 'Muscle',
    tier: 'Tier 2',
    engineType: 'v8muscle',
    engineName: '6.1L HEMI V8 Crossplane',
    engineDescription:
      'Pure American brute force from Angie’s 21st Street crew. Earth-shattering crossplane V8 rumble, massive low-end torque, dual hood air scoops, matte black racing stripes, deep dish rims, and savage straight-line punch.',
    imageUrl: kanjoImage,
    horsepower: 425,
    weightKg: 1680,
    idleRpm: 800,
    redlineRpm: 6800,
    hasTurbo: false,
    maxBoostPsi: 0,
    gearRatios: [3.59, 2.19, 1.41, 1.0, 0.83, 0.67],
    finalDriveRatio: 3.06,
    bodyColor: '#b91c1c', // TorRed Flame Gloss
    rimColor: '#f8fafc', // Polished Chrome Dish
    accentColor: '#0a0a0a', // Matte Black Racing Stripes
    underglowColor: '#f59e0b', // Hot Amber Orange Neon
    vinylStyle: '21st Street Dual Hood Stripes',
    topSpeedKmh: 290,
  },
  {
    id: 'apex-rotary',
    name: 'Mazda RX-7 FD Spirit R',
    codename: 'KENJI BUSHIDO APEX',
    crew: 'Bushido',
    classType: 'Tuner',
    tier: 'Tier 2',
    engineType: 'rotary',
    engineName: '1.3L Twin-Rotor Sequential Turbo',
    engineDescription:
      'Kenji’s prized Bushido crew drift and Touge masterpiece. Screaming 9,000 RPM twin-rotor acoustic rasp, lightweight chassis, candy green tuner pearl coat, carbon fiber diffuser, and rapid sequential turbo boost.',
    imageUrl: apexImage,
    horsepower: 340,
    weightKg: 1220,
    idleRpm: 1100,
    redlineRpm: 9000,
    hasTurbo: true,
    maxBoostPsi: 16.5,
    gearRatios: [3.483, 2.015, 1.391, 1.0, 0.762, 0.62],
    finalDriveRatio: 4.1,
    bodyColor: '#059669', // Candy Emerald Green
    rimColor: '#fbbf24', // Anodized Gold
    accentColor: '#fbbf24', // Gold Tribal Graphics
    underglowColor: '#10b981', // Vivid Emerald Green Neon
    vinylStyle: 'Bushido Tribal Green & Gold Aero Kit',
    topSpeedKmh: 278,
  },
  {
    id: 'supra-twin-turbo',
    name: 'Shinigami MK4 Supra RZ',
    codename: 'MIDNIGHT 2JZ HIGHWAY BEAST',
    crew: 'Midnight Kings',
    classType: 'Tuner',
    tier: 'Tier 3',
    engineType: 'twinturbo',
    engineName: '3.0L Sequential Twin-Turbo 2JZ-GTE',
    engineDescription:
      'The undisputed king of the Tokyo expressway and Palmont bypass. Bulletproof 2JZ twin-turbo with polished step-lip wheels, triple halo projector headlights, TRD vented carbon hood, and blistering 320+ km/h pull.',
    imageUrl: supraImage,
    horsepower: 410,
    weightKg: 1470,
    idleRpm: 900,
    redlineRpm: 8400,
    hasTurbo: true,
    maxBoostPsi: 19.0,
    gearRatios: [3.827, 2.36, 1.685, 1.312, 1.0, 0.793],
    finalDriveRatio: 3.266,
    bodyColor: '#991b1b', // Candy Ruby Wine
    rimColor: '#f1f5f9', // Polished Chrome Lip
    accentColor: '#f43f5e',
    underglowColor: '#a855f7', // Electric Purple Neon
    vinylStyle: 'TRD Carbon Bonnet & High Hoop Wing',
    topSpeedKmh: 320,
  },
];
