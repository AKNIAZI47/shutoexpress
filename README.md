# Midnight Highway Runner: Need for Speed Carbon & Shuto Edition

An adrenaline-fueled 3D endless highway runner inspired by the dark, high-stakes canyon duels of **Need for Speed: Carbon** and Tokyo's legendary midnight **Shuto Expressway (C1 / Wangan)**.

Built with **React**, **Three.js**, **Web Audio API**, and **Tailwind CSS**, featuring real-time procedural vehicle synthesis, dynamic transmission physics, and an authentic *Need for Speed: Carbon* visual overhaul.

---

## 🏁 Key Features

### 1. Visual Overhaul (Need for Speed: Carbon Aesthetic)
- **Carbon Canyon Cliffs & Mountain Pinnacles**: Massive, jagged rocky canyon walls towering 40–80m along both sides of the roadway with crags, rockfall safety fencing, and yellow chevron curve hazard arrow signs (`>>>`).
- **Palmont City Night Atmosphere**: Distant glowing city skyline across the canyon gap featuring illuminated skyscrapers, neon casino spires (Silverton), and construction cranes against a dark moody storm sky.
- **Wet Rain-Slick Asphalt**: Glossy tarmac with specular reflections catching headlights, sodium vapor street lamps, neon signs, and car taillights.
- **Dynamic Canyon Storm Lightning**: Random distant lightning strikes that dramatically illuminate the jagged mountain ridges and silhouettes.
- **Autosculpt Neon Underglow**: Vibrant ground-illuminating neon tubes casting colored light pools onto the glistening wet asphalt beneath each machine.
- **Tire Spray & Wet Road Mist**: Dynamic spray mist particles kicking up from the rear wheels at high speeds (>80 km/h).
- **Post-Processing & Speed FX**: Unreal Bloom pass with pinpoint light falloff, high-speed radial motion streaks, and dynamic camera shake.

### 2. Iconic Machine Roster (Autosculpt & Crew Tiers)

| Machine | Crew / Territory | Class & Tier | Engine & Sound Profile |
| :--- | :--- | :--- | :--- |
| **BMW M3 GTR E46** | *Palmont Hero Spec* | **Exotic · Tier 3** | 4.0L P60B40 Race V8 with iconic straight-cut dogbox transmission whine whistle, carbon fiber roof, dual vented bonnet, massive GT rear wing, side-exit dual chrome exhausts, and ice-blue neon. |
| **Audi Le Mans quattro** | *Stacked Deck (Darius)* | **Exotic · Tier 3** | 5.0L Twin-Turbo FSI V10 with high-rev exotic scream, metallic phantom black body, signature crimson red carbon sideblades, swept LED headlights, and blood-red neon. |
| **Lancer Evolution IX MR** | *Bushido (Tuner Spec)* | **Tuner · Tier 2** | 2.0L 4G63-T rally turbo with violent anti-lag boost spool, WRC vented carbon hood, roof vortex generators, bumper rally fogs, and electric teal neon. |
| **Dodge Challenger SRT8** | *21st Street (Angie)* | **Muscle · Tier 2** | 6.1L HEMI V8 crossplane with thunderous low-end rumble, dual ram-air hood scoops, matte black dual racing stripes, deep dish wheels, and hot amber neon. |
| **Mazda RX-7 FD Spirit R** | *Bushido (Kenji)* | **Tuner · Tier 2** | 1.3L Twin-Rotor Sequential Turbo with 9,000 RPM raspy acoustic scream, candy emerald green paint, gold tribal decals, and emerald green neon. |
| **Shinigami MK4 Supra RZ** | *Midnight Kings* | **Tuner · Tier 3** | 3.0L Sequential Twin-Turbo 2JZ-GTE bulletproof straight-six, TRD carbon hood, hoop wing, chrome step-lip wheels, and electric purple neon. |

### 3. Real-Time Web Audio Engine Synthesis
- **Procedural Combustion Physics**: Generates real-time engine harmonics using Web Audio oscillators and custom distortion waveshapers.
- **BMW M3 GTR Dogbox Whine**: Recreates the legendary high-pitch straight-cut gear whine whistle that ramps with vehicle speed and RPM.
- **Turbo Spool & Blow-Off Valve (BOV)**: Dynamic turbo spool whistle and realistic compressor surge/flutter on throttle lift-off.
- **VTEC Crossover Cam Shift**: Naturally aspirated scream switching cam lobe resonance at 5,800 RPM.
- **Rev-Limiter Spark-Cut**: Rapid acoustic limiter bouncing and fiery exhaust flame pops.

### 4. Dual Transmission Modes & 4 Dynamic Cameras
- **6-Speed Manual (MT)**: Full control over gear ratios; features engine bogging at low revs and clutch slip.
- **Sport Automatic (AT)**: Intelligent upshifting at 88% redline and kickdown downshifts under braking.
- **4 Dynamic Camera Views**:
  1. *Touge 3/4 Chase*: Low-slung dynamic three-quarter view showing body roll, front wheel steer angles, and underglow.
  2. *Rear Wing Chase*: Locked close behind the GT wing for intense traffic weaving.
  3. *Hood Cockpit POV*: High-velocity action bumper view.
  4. *Cinematic Trackside*: Wide sweeping angle with horizon tracking.

---

## 🎮 Controls Manual

### Keyboard Keybindings

| Function | Primary Key | Secondary Key |
| :--- | :--- | :--- |
| **Throttle (Gas)** | <kbd>W</kbd> | <kbd>▲ Up Arrow</kbd> |
| **Brake / Slowdown** | <kbd>S</kbd> | <kbd>▼ Down Arrow</kbd> |
| **Steer Left** | <kbd>A</kbd> | <kbd>◀ Left Arrow</kbd> |
| **Steer Right** | <kbd>D</kbd> | <kbd>▶ Right Arrow</kbd> |
| **Sequential Gear Up** | <kbd>Shift</kbd> | <kbd>E</kbd> |
| **Sequential Gear Down** | <kbd>Ctrl</kbd> | <kbd>Q</kbd> |
| **Direct Gear Select** | <kbd>1</kbd> - <kbd>6</kbd> | Number row |
| **Transmission Mode (MT / AT)** | <kbd>T</kbd> | Toggle button on HUD |
| **Cycle Camera Mode** | <kbd>C</kbd> | Camera button on HUD |
| **Toggle Audio Mute** | <kbd>M</kbd> | Mute button on HUD |
| **Restart / Drive Again** | <kbd>Space</kbd> | On-screen button |
| **Return to Garage / Select Car** | <kbd>Esc</kbd> | Garage button on HUD |

### Touch / Mobile Controls
- **On-Screen D-Pad**: Steer left and right lanes.
- **Gas & Brake Pedals**: Progressive touch buttons for acceleration and braking.
- **Paddle Shifters**: Tap `+` and `-` to shift gears up and down.
- **Quick Toggles**: Tap on-screen camera and transmission pills for instant switching.

---

## 🛠️ Tech Stack & Architecture

- **Framework**: React 18 with Vite
- **3D Graphics Engine**: Three.js (`three`)
- **Post-Processing**: `EffectComposer`, `RenderPass`, `UnrealBloomPass`
- **Audio Synthesis**: Native Web Audio API (`AudioContext`, `BiquadFilterNode`, `WaveShaperNode`)
- **Styling**: Tailwind CSS
- **Icons**: Lucide React

---

## 🚀 Development & Build

### Install Dependencies
```bash
npm install
```

### Run Development Server
```bash
npm run dev
```

### Production Build
```bash
npm run build
```

---

## 📜 License
MIT License. Created for the high-speed racing community.
