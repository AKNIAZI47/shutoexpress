import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CarSpecs, HighwayHUDState, TrafficCar } from '../types';
import { sound } from '../utils/audio';

export interface HighwayEngineOptions {
  canvas: HTMLCanvasElement;
  carSpecs: CarSpecs;
  onHUDUpdate: (hud: HighwayHUDState) => void;
  onCrash: (distanceKm: number, maxSpeedKmh: number) => void;
}

interface TrafficCarInternal extends TrafficCar {
  mesh: THREE.Group;
  wheels: THREE.Group[];
  laneChangeTimer?: number;
  isSpecialRacer?: boolean;
}

export class HighwayEngine {
  private canvas: HTMLCanvasElement;
  private carSpecs: CarSpecs;
  private onHUDUpdate: (hud: HighwayHUDState) => void;
  private onCrash: (distanceKm: number, maxSpeedKmh: number) => void;

  // Three.js Core & Post-processing
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private animationFrameId: number | null = null;
  private isDisposed = false;
  private isPaused = false;
  private lastTime = 0;

  // Environment Groups
  private roadGroup: THREE.Group = new THREE.Group();
  private groundGroup: THREE.Group = new THREE.Group();
  private sceneryGroup: THREE.Group = new THREE.Group();
  private streetlights: THREE.Group = new THREE.Group();
  private overpassesGroup: THREE.Group = new THREE.Group();
  private roadsidePropsGroup: THREE.Group = new THREE.Group();
  private trafficGroup: THREE.Group = new THREE.Group();
  private skyGroup: THREE.Group = new THREE.Group();

  // Road Tracking & Meshes
  private roadSegments: THREE.Mesh[] = [];
  private groundSegments: THREE.Mesh[] = [];
  private laneMarkingSegments: THREE.Mesh[] = [];
  private guardrails: THREE.Group = new THREE.Group();
  private overpassList: THREE.Group[] = [];

  // Player Vehicle 3D Model & Dynamic Elements
  private playerCarGroup: THREE.Group = new THREE.Group();
  private playerWheels: THREE.Group[] = [];
  private playerTaillights: THREE.Mesh[] = [];
  private playerHeadlights: THREE.Mesh[] = [];
  private playerHeadlightBeams: THREE.SpotLight[] = [];
  private playerUnderglowLight: THREE.PointLight | null = null;
  private playerUnderglowMesh: THREE.Mesh | null = null;
  private playerExhaustFlame: THREE.Group | null = null;
  private flameLight: THREE.PointLight | null = null;
  private isFlameActive = false;
  private flameTimer = 0;

  // Player Physics & Manual Transmission
  private playerX = 0; // forward position along highway
  private playerZ = 1.5; // lateral lane position (lanes: -4.5, -1.5, 1.5, 4.5)
  private targetLaneIndex = 2; // default lane (0..3)
  private currentLaneIndex = 2;
  private lanePositions = [-4.5, -1.5, 1.5, 4.5];
  private playerSpeed = 0; // m/s
  private maxSpeedKmhReached = 0;
  private distanceTravelledMeters = 0;

  // Manual Transmission Engine State
  private gear = 1;
  private rpm = 1000;
  private boostPsi = 0;
  private isRedlineBouncing = false;
  private isCrashed = false;
  private crashTimer = 0;
  private crashRotation = { x: 0, y: 0, z: 0 };

  // Inputs
  private throttleInput = 0;
  private brakeInput = 0;

  // Traffic Manager & Continuous Loop
  private trafficCars: TrafficCarInternal[] = [];
  private trafficIdCounter = 1;
  private specialRacerTimer = 0;
  private specialRacerInterval = 24.0; // Spawns a high-speed weaving racer every ~24 seconds

  // Visual Effects & Camera
  private cameraShake = 0;
  private starsParticles: THREE.Points | null = null;

  constructor(options: HighwayEngineOptions) {
    this.canvas = options.canvas;
    this.carSpecs = options.carSpecs;
    this.onHUDUpdate = options.onHUDUpdate;
    this.onCrash = options.onCrash;

    // 1. WebGL Renderer with High-Precision ACES Filmic Tone Mapping
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    // 2. Scene & Night Atmosphere Fog (Calibrated distance to prevent early fog blackout)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#060919'); // Midnight blue indigo
    this.scene.fog = new THREE.FogExp2('#0c0f26', 0.0035); // Gentle haze

    // 3. Fixed Side / 3-Quarter Camera Angle
    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      1400
    );
    this.updateCamera(0);

    // 4. Setup Post-Processing Unreal Bloom (Tightly calibrated, non-overexposed glow)
    this.setupPostProcessing();

    // 5. Build Environment & Scenery
    this.setupLighting();
    this.buildSkyAndStars();
    this.buildGroundPlane();
    this.buildHighway();
    this.buildTokyoSkyline();
    this.buildOverpasses();
    this.buildRoadsideDetails();

    // 6. Build High-Detail Player Car
    this.buildPlayerCar();

    // 7. Add Groups to Scene
    this.scene.add(this.skyGroup);
    this.scene.add(this.groundGroup);
    this.scene.add(this.roadGroup);
    this.scene.add(this.sceneryGroup);
    this.scene.add(this.streetlights);
    this.scene.add(this.overpassesGroup);
    this.scene.add(this.roadsidePropsGroup);
    this.scene.add(this.trafficGroup);
    this.scene.add(this.playerCarGroup);

    // 8. Audio Init
    sound.init();
    sound.setCarEngine(this.carSpecs.engineType);
    this.rpm = this.carSpecs.idleRpm;

    // 9. Event Listeners
    window.addEventListener('resize', this.handleResize);

    // 10. Populate Traffic
    this.seedInitialTraffic();

    // 11. Start Loop
    this.lastTime = performance.now();
    this.animate();
  }

  private handleResize = () => {
    if (this.isDisposed) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
  };

  // Bloom Post-Processing: Tight radius & controlled strength to keep glow contained
  private setupPostProcessing() {
    try {
      const renderPass = new RenderPass(this.scene, this.camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.42, // Strength (restrained, pinpoint glow)
        0.18, // Radius (tightly contained around actual sources)
        0.82 // Threshold (only genuine light sources and neon edges bloom)
      );
      this.bloomPass = bloomPass;

      const composer = new EffectComposer(this.renderer);
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      this.composer = composer;
    } catch (e) {
      console.warn('Post-processing bloom unavailable, fallback to standard render:', e);
      this.composer = null;
    }
  }

  // Scene Lighting
  private setupLighting() {
    // Ambient night sky light (Cool Cyan/Indigo base fill so road & cars have body)
    const ambientLight = new THREE.AmbientLight('#33416b', 1.2);
    this.scene.add(ambientLight);

    // Directional moonlight from above-left (Moody Violet)
    const moonLight = new THREE.DirectionalLight('#a78bfa', 1.1);
    moonLight.position.set(-40, 70, 50);
    this.scene.add(moonLight);

    // Crisp Roadside Rim Light (Cyan/Electric Blue)
    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.8);
    rimLight.position.set(60, 35, -45);
    this.scene.add(rimLight);
  }

  // Gradient Night Sky Dome & Twinkling Stars
  private buildSkyAndStars() {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 512;
    skyCanvas.height = 512;
    const ctx = skyCanvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#040714'); // Top Zenith: Deep Black-Blue
    grad.addColorStop(0.4, '#0f0e26'); // Upper Sky: Midnight Indigo
    grad.addColorStop(0.75, '#260f3d'); // Mid Sky: Deep Purple / Violet
    grad.addColorStop(0.92, '#3b1254'); // Horizon Glow: Magenta haze
    grad.addColorStop(1.0, '#0d1127'); // Ground baseline

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const skyTex = new THREE.CanvasTexture(skyCanvas);
    const skyGeo = new THREE.CylinderGeometry(750, 750, 450, 32, 1, true);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
    });

    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(0, 120, 0);
    this.skyGroup.add(skyMesh);

    // 450+ Sparkling Stars Field
    const starsCount = 450;
    const starPositions = new Float32Array(starsCount * 3);
    const starColors = new Float32Array(starsCount * 3);

    for (let i = 0; i < starsCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const radius = 350 + Math.random() * 300;
      const y = 45 + Math.random() * 240;

      starPositions[i * 3] = Math.cos(theta) * radius;
      starPositions[i * 3 + 1] = y;
      starPositions[i * 3 + 2] = Math.sin(theta) * radius;

      const colorType = Math.random();
      if (colorType < 0.5) {
        starColors[i * 3] = 0.95;
        starColors[i * 3 + 1] = 0.98;
        starColors[i * 3 + 2] = 1.0;
      } else if (colorType < 0.8) {
        starColors[i * 3] = 0.4;
        starColors[i * 3 + 1] = 0.85;
        starColors[i * 3 + 2] = 1.0;
      } else {
        starColors[i * 3] = 0.9;
        starColors[i * 3 + 1] = 0.6;
        starColors[i * 3 + 2] = 1.0;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 2.0,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });

    this.starsParticles = new THREE.Points(starGeo, starMat);
    this.skyGroup.add(this.starsParticles);
  }

  // Visible Ground Plane & Foundation Terrains
  private buildGroundPlane() {
    const groundLength = 800;
    const groundWidth = 600;

    // Ground Canvas Texture (Tokyo urban subgrade, concrete foundations, dark soil/gravel)
    const groundCanvas = document.createElement('canvas');
    groundCanvas.width = 512;
    groundCanvas.height = 512;
    const gCtx = groundCanvas.getContext('2d')!;
    gCtx.fillStyle = '#090d1a';
    gCtx.fillRect(0, 0, 512, 512);

    // City grid concrete blocks & ground noise
    for (let i = 0; i < 4000; i++) {
      const gx = Math.random() * 512;
      const gy = Math.random() * 512;
      const shade = Math.floor(18 + Math.random() * 16);
      gCtx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 9})`;
      gCtx.fillRect(gx, gy, 3, 3);
    }

    const groundTex = new THREE.CanvasTexture(groundCanvas);
    groundTex.wrapS = THREE.RepeatWrapping;
    groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(16, 12);

    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      color: '#131826',
      roughness: 0.85,
      metalness: 0.15,
    });

    const groundGeo = new THREE.PlaneGeometry(groundLength, groundWidth);

    for (let i = 0; i < 2; i++) {
      const groundMesh = new THREE.Mesh(groundGeo, groundMat);
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.set(i * groundLength, -0.2, 0);
      this.groundGroup.add(groundMesh);
      this.groundSegments.push(groundMesh);
    }
  }

  // Create High-Contrast Wet Asphalt Road Texture with Crisp Lane Details
  private createWetRoadTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Rich dark slate blue-gray base (clearly distinguished from black voids)
    ctx.fillStyle = '#182033';
    ctx.fillRect(0, 0, 1024, 512);

    // Asphalt aggregate speckling & subtle texture
    for (let i = 0; i < 18000; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 512;
      const gray = Math.floor(32 + Math.random() * 35);
      const alpha = 0.25 + Math.random() * 0.35;
      ctx.fillStyle = `rgba(${gray}, ${gray + 6}, ${gray + 16}, ${alpha})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }

    // Wet tire-track glossy grooves with specular contrast
    const lanesY = [64, 192, 320, 448];
    for (const ly of lanesY) {
      for (const trackOffset of [-25, 25]) {
        const trackY = ly + trackOffset;
        const grad = ctx.createLinearGradient(0, trackY - 16, 0, trackY + 16);
        grad.addColorStop(0, 'rgba(18, 24, 38, 0)');
        grad.addColorStop(0.5, 'rgba(38, 52, 82, 0.6)');
        grad.addColorStop(1, 'rgba(18, 24, 38, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, trackY - 16, 1024, 32);
      }
    }

    // High-specular wet puddle reflections
    for (let i = 0; i < 45; i++) {
      const rx = Math.random() * 1024;
      const ry = Math.random() * 512;
      const rRad = 25 + Math.random() * 55;
      const puddleGrad = ctx.createRadialGradient(rx, ry, 2, rx, ry, rRad);
      puddleGrad.addColorStop(0, 'rgba(60, 84, 130, 0.45)');
      puddleGrad.addColorStop(0.7, 'rgba(30, 44, 70, 0.2)');
      puddleGrad.addColorStop(1, 'rgba(24, 32, 51, 0)');
      ctx.fillStyle = puddleGrad;
      ctx.beginPath();
      ctx.arc(rx, ry, rRad, 0, Math.PI * 2);
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(16, 1);
    return texture;
  }

  // Build Procedural 4-Lane Highway with High-Contrast Wet Asphalt, Permanent Attached Markings & Guardrails
  private buildHighway() {
    const roadWidth = 16.5;
    const roadLength = 700;
    const roadTex = this.createWetRoadTexture();

    // High-specular, visible wet asphalt material
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      color: '#26344d', // Rich navy slate tarmac
      roughness: 0.28, // Wet glossy surface
      metalness: 0.62, // Specular sheen catching ambient & street lights
    });

    const roadGeo = new THREE.PlaneGeometry(roadLength, roadWidth);

    // Concrete Road Shoulders / Curbs Material
    const curbMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.6,
      metalness: 0.3,
    });
    const curbGeo = new THREE.BoxGeometry(roadLength, 0.35, 1.4);

    // High-Visibility Lane Dividers (Dashed bright white-cyan lines with emissive pop)
    const laneDashGeo = new THREE.PlaneGeometry(4.2, 0.28);
    const laneDashMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#38bdf8',
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });

    // Solid Edge Lines (Glowing White & High-Vis Yellow)
    const edgeLineGeo = new THREE.PlaneGeometry(roadLength, 0.32);
    const edgeLineMatWhite = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#e2e8f0',
      emissiveIntensity: 0.35,
    });
    const edgeLineMatYellow = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.4,
    });

    const dividerZ = [-3.0, 0.0, 3.0];

    for (let i = 0; i < 2; i++) {
      const roadTileGroup = new THREE.Group();
      roadTileGroup.position.set(i * roadLength, 0, 0);

      // Base tarmac plane
      const roadMesh = new THREE.Mesh(roadGeo, roadMat);
      roadMesh.rotation.x = -Math.PI / 2;
      roadTileGroup.add(roadMesh);

      // Concrete curbs
      const leftCurb = new THREE.Mesh(curbGeo, curbMat);
      leftCurb.position.set(0, 0.15, -8.7);
      roadTileGroup.add(leftCurb);

      const rightCurb = new THREE.Mesh(curbGeo, curbMat);
      rightCurb.position.set(0, 0.15, 8.7);
      roadTileGroup.add(rightCurb);

      // Dashed lane divider markings attached directly to each looping road segment
      for (const z of dividerZ) {
        for (let x = -roadLength / 2 + 5; x < roadLength / 2; x += 11) {
          const dash = new THREE.Mesh(laneDashGeo, laneDashMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(x, 0.03, z);
          roadTileGroup.add(dash);
        }
      }

      // Edge lines
      const leftEdgeLine = new THREE.Mesh(edgeLineGeo, edgeLineMatYellow);
      leftEdgeLine.rotation.x = -Math.PI / 2;
      leftEdgeLine.position.set(0, 0.03, -6.5);
      roadTileGroup.add(leftEdgeLine);

      const rightEdgeLine = new THREE.Mesh(edgeLineGeo, edgeLineMatWhite);
      rightEdgeLine.rotation.x = -Math.PI / 2;
      rightEdgeLine.position.set(0, 0.03, 6.5);
      roadTileGroup.add(rightEdgeLine);

      this.roadGroup.add(roadTileGroup);
      this.roadSegments.push(roadTileGroup as unknown as THREE.Mesh);
    }

    // 3D Corrugated Highway Guardrails & Clean Neon Strip Barriers
    this.buildGuardrails();

    // Highway Streetlights with Light Cones
    for (let x = -60; x < 600; x += 32) {
      const pole = this.createStreetlight(x);
      this.streetlights.add(pole);
    }
  }

  // Corrugated Metal Guardrails with Clean Neon Glow Lines & Reflectors
  private buildGuardrails() {
    const railLength = 700;
    const postInterval = 5;

    const railMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.35,
      metalness: 0.85,
    });

    // Clean, intentional neon glow strip materials
    const neonMatLeft = new THREE.MeshBasicMaterial({ color: '#06b6d4' }); // Vivid Cyan line
    const neonMatRight = new THREE.MeshBasicMaterial({ color: '#ec4899' }); // Vivid Rose line

    const railGeo = new THREE.BoxGeometry(railLength, 0.45, 0.12);

    // Left Guardrail
    const leftRail = new THREE.Mesh(railGeo, railMat);
    leftRail.position.set(250, 0.65, -8.0);
    this.guardrails.add(leftRail);

    const leftNeonStrip = new THREE.Mesh(new THREE.BoxGeometry(railLength, 0.06, 0.04), neonMatLeft);
    leftNeonStrip.position.set(250, 0.88, -7.94);
    this.guardrails.add(leftNeonStrip);

    // Right Guardrail
    const rightRail = new THREE.Mesh(railGeo, railMat);
    rightRail.position.set(250, 0.65, 8.0);
    this.guardrails.add(rightRail);

    const rightNeonStrip = new THREE.Mesh(new THREE.BoxGeometry(railLength, 0.06, 0.04), neonMatRight);
    rightNeonStrip.position.set(250, 0.88, 7.94);
    this.guardrails.add(rightNeonStrip);

    // Support Posts & Roadside Reflectors
    const postGeo = new THREE.BoxGeometry(0.14, 0.85, 0.14);
    const postMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.9 });
    const studGeo = new THREE.BoxGeometry(0.22, 0.06, 0.16);
    const studMatCyan = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const studMatAmber = new THREE.MeshBasicMaterial({ color: '#fbbf24' });

    for (let x = -80; x < 600; x += postInterval) {
      const pLeft = new THREE.Mesh(postGeo, postMat);
      pLeft.position.set(x, 0.4, -8.0);
      this.guardrails.add(pLeft);

      const pRight = new THREE.Mesh(postGeo, postMat);
      pRight.position.set(x, 0.4, 8.0);
      this.guardrails.add(pRight);

      // Road Studs
      const studL = new THREE.Mesh(studGeo, studMatAmber);
      studL.position.set(x, 0.04, -6.5);
      this.guardrails.add(studL);

      const studR = new THREE.Mesh(studGeo, studMatCyan);
      studR.position.set(x, 0.04, 6.5);
      this.guardrails.add(studR);
    }

    this.roadGroup.add(this.guardrails);
  }

  // Modern Curved Streetlights with Clean Halogen Light
  private createStreetlight(x: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, 0, -8.8);

    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.85, roughness: 0.2 });

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 9, 8);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 4.5;
    group.add(pole);

    const armGeo = new THREE.BoxGeometry(0.15, 0.15, 4.2);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0, 8.8, 2.0);
    arm.rotation.x = 0.12;
    group.add(arm);

    const lampGeo = new THREE.BoxGeometry(0.6, 0.18, 1.1);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fef08a' }); // Clean halogen
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(0, 8.6, 3.8);
    group.add(lamp);

    const spot = new THREE.PointLight('#fef08a', 0.85, 18, 1.6);
    spot.position.set(0, 8.2, 3.8);
    group.add(spot);

    return group;
  }

  // Overpass Structures & Overhead Highway Destination Gantries with Solid Pillars
  private buildOverpasses() {
    for (let x = 60; x < 650; x += 140) {
      const overpass = this.createOverpassStructure(x);
      this.overpassesGroup.add(overpass);
      this.overpassList.push(overpass);
    }
  }

  private createOverpassStructure(x: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, 0, 0);

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.8,
      metalness: 0.1,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.9,
      roughness: 0.3,
    });

    // Massive overhead bridge deck
    const deckGeo = new THREE.BoxGeometry(8, 2.2, 34);
    const deck = new THREE.Mesh(deckGeo, concreteMat);
    deck.position.set(0, 8.2, 0);
    group.add(deck);

    // Support Pillars extending deep into ground foundations
    const pillarGeo = new THREE.CylinderGeometry(0.9, 1.1, 9.5, 12);
    const pillarLeft = new THREE.Mesh(pillarGeo, concreteMat);
    pillarLeft.position.set(0, 4.0, -11.8);
    const pillarRight = new THREE.Mesh(pillarGeo, concreteMat);
    pillarRight.position.set(0, 4.0, 11.8);
    group.add(pillarLeft, pillarRight);

    // Safety Railings
    const railGeo = new THREE.BoxGeometry(8, 0.9, 0.2);
    const railTopL = new THREE.Mesh(railGeo, steelMat);
    railTopL.position.set(0, 9.7, -16.5);
    const railTopR = new THREE.Mesh(railGeo, steelMat);
    railTopR.position.set(0, 9.7, 16.5);
    group.add(railTopL, railTopR);

    // Overhead Japanese Expressway Gantries
    const signBoardGeo = new THREE.PlaneGeometry(6.5, 2.2);
    const signBoardMat = new THREE.MeshStandardMaterial({
      color: '#047857', // Expressway Green
      roughness: 0.4,
      metalness: 0.5,
      emissive: '#065f46',
      emissiveIntensity: 0.35,
    });

    const signL = new THREE.Mesh(signBoardGeo, signBoardMat);
    signL.position.set(-4.02, 7.8, -3.5);
    signL.rotation.y = -Math.PI / 2;
    group.add(signL);

    const signBoardBlueMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8', // Expressway Blue
      roughness: 0.4,
      metalness: 0.5,
      emissive: '#1e40af',
      emissiveIntensity: 0.35,
    });

    const signR = new THREE.Mesh(signBoardGeo, signBoardBlueMat);
    signR.position.set(-4.02, 7.8, 3.5);
    signR.rotation.y = -Math.PI / 2;
    group.add(signR);

    // Digital Speed Limit Sign ("80" circle)
    const speedSignGeo = new THREE.CircleGeometry(0.8, 16);
    const speedSignMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const speedSign = new THREE.Mesh(speedSignGeo, speedSignMat);
    speedSign.position.set(-4.03, 8.4, 0);
    speedSign.rotation.y = -Math.PI / 2;
    group.add(speedSign);

    const speedInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.65, 16),
      new THREE.MeshBasicMaterial({ color: '#020617' })
    );
    speedInner.position.set(-4.04, 8.4, 0);
    speedInner.rotation.y = -Math.PI / 2;
    group.add(speedInner);

    // Amber Caution Light
    const cautionLight = new THREE.PointLight('#f59e0b', 0.5, 14);
    cautionLight.position.set(0, 7.0, 0);
    group.add(cautionLight);

    return group;
  }

  // Passing Roadside Details
  private buildRoadsideDetails() {
    const markerMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const greenMat = new THREE.MeshBasicMaterial({ color: '#10b981' });

    for (let x = -40; x < 600; x += 45) {
      const postGroup = new THREE.Group();
      postGroup.position.set(x, 0, 8.8);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), markerMat);
      post.position.y = 0.7;
      postGroup.add(post);

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.35), greenMat);
      plate.position.set(0, 1.2, 0);
      postGroup.add(plate);

      this.roadsidePropsGroup.add(postGroup);
    }
  }

  // Distant Tokyo Skyline with Concrete Foundations Anchored to Ground
  private buildTokyoSkyline() {
    const buildingMatDark = new THREE.MeshStandardMaterial({
      color: '#0e1424',
      roughness: 0.85,
      metalness: 0.2,
    });

    const foundationMat = new THREE.MeshStandardMaterial({
      color: '#131826',
      roughness: 0.9,
      metalness: 0.1,
    });

    const windowMatCyan = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const windowMatAmber = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const windowMatMagenta = new THREE.MeshBasicMaterial({ color: '#f472b6' });
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

    // Midground & Background Towers
    for (let i = 0; i < 48; i++) {
      const bWidth = 14 + Math.random() * 26;
      const bHeight = 50 + Math.random() * 95;
      const bDepth = 18 + Math.random() * 30;

      const buildingGroup = new THREE.Group();
      const bX = (i - 12) * 20;
      const bZ = -48 - Math.random() * 55;
      buildingGroup.position.set(bX, 0, bZ);

      // Solid ground foundation pedestal (Anchors building into ground)
      const baseGeo = new THREE.BoxGeometry(bWidth + 3, 6, bDepth + 3);
      const baseMesh = new THREE.Mesh(baseGeo, foundationMat);
      baseMesh.position.set(0, 3, 0);
      buildingGroup.add(baseMesh);

      // Tower body
      const towerMesh = new THREE.Mesh(
        new THREE.BoxGeometry(bWidth, bHeight, bDepth),
        buildingMatDark
      );
      towerMesh.position.set(0, bHeight / 2 + 5, 0);
      buildingGroup.add(towerMesh);

      // Lit Window Grids
      const windowRows = Math.floor(bHeight / 7);
      const windowCols = Math.floor(bWidth / 5);

      for (let r = 2; r < windowRows - 1; r++) {
        if (Math.random() < 0.25) continue;

        for (let c = 0; c < windowCols; c++) {
          if (Math.random() < 0.3) continue;

          const winGeo = new THREE.PlaneGeometry(1.6, 2.2);
          const winColor =
            Math.random() < 0.55
              ? windowMatAmber
              : Math.random() < 0.75
              ? windowMatCyan
              : windowMatMagenta;
          const winMesh = new THREE.Mesh(winGeo, winColor);

          const wX = -bWidth / 2 + (c + 0.5) * (bWidth / windowCols);
          const wY = 5 + r * 6.5;
          const wZ = bDepth / 2 + 0.08;

          winMesh.position.set(wX, wY, wZ);
          buildingGroup.add(winMesh);
        }
      }

      // Rooftop Antennas with Red Beacon
      if (Math.random() < 0.6) {
        const spireHeight = 10 + Math.random() * 18;
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.3, spireHeight, 6),
          buildingMatDark
        );
        spire.position.set(0, bHeight + 5 + spireHeight / 2, 0);
        buildingGroup.add(spire);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), beaconMat);
        beacon.position.set(0, bHeight + 5 + spireHeight, 0);
        buildingGroup.add(beacon);
      }

      // Neon Rooftop Signs with Clean Edges
      if (Math.random() < 0.4) {
        const billboardGeo = new THREE.PlaneGeometry(bWidth * 0.7, 5.0);
        const billboardMat =
          Math.random() < 0.5
            ? new THREE.MeshStandardMaterial({
                color: '#06b6d4',
                emissive: '#0891b2',
                emissiveIntensity: 0.6,
              })
            : new THREE.MeshStandardMaterial({
                color: '#ec4899',
                emissive: '#db2777',
                emissiveIntensity: 0.6,
              });

        const billboard = new THREE.Mesh(billboardGeo, billboardMat);
        billboard.position.set(0, bHeight + 1, bDepth / 2 + 0.15);
        buildingGroup.add(billboard);
      }

      this.sceneryGroup.add(buildingGroup);
    }
  }

  // Build High-Detail 3D Player Car with Sharp Body Panel Shading & Defined Lighting
  private buildPlayerCar() {
    this.playerCarGroup.clear();
    this.playerWheels = [];
    this.playerTaillights = [];
    this.playerHeadlights = [];
    this.playerHeadlightBeams = [];

    // Metallic Car Paint Material with Sharp Specular Highlights
    const bodyMat = new THREE.MeshStandardMaterial({
      color: this.carSpecs.bodyColor,
      roughness: 0.22, // Glossy clearcoat with clear form definition
      metalness: 0.78, // High-contrast metallic specular pop
    });

    const carbonTrimMat = new THREE.MeshStandardMaterial({
      color: '#090d16',
      roughness: 0.4,
      metalness: 0.8,
    });

    const tintedGlassMat = new THREE.MeshStandardMaterial({
      color: '#020617',
      roughness: 0.06,
      metalness: 0.96,
    });

    const panelGapMat = new THREE.MeshBasicMaterial({ color: '#030712' });

    // 1. Aerodynamic Lower Chassis & Sculpted Side Skirts
    const chassisGeo = new THREE.BoxGeometry(4.4, 0.58, 1.95);
    const chassis = new THREE.Mesh(chassisGeo, bodyMat);
    chassis.position.y = 0.52;
    this.playerCarGroup.add(chassis);

    // Door cutline seams & panel relief
    const seamL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.02), panelGapMat);
    seamL.position.set(0.4, 0.54, -0.98);
    const seamR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.02), panelGapMat);
    seamR.position.set(0.4, 0.54, 0.98);
    this.playerCarGroup.add(seamL, seamR);

    // Front Splitter / Air Dam
    const splitterGeo = new THREE.BoxGeometry(0.65, 0.08, 2.05);
    const splitter = new THREE.Mesh(splitterGeo, carbonTrimMat);
    splitter.position.set(2.18, 0.22, 0);
    this.playerCarGroup.add(splitter);

    // Front Intercooler in Bumper Intake Grille
    const intercoolerMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.95,
      roughness: 0.3,
    });
    const intercooler = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 1.1), intercoolerMat);
    intercooler.position.set(2.12, 0.38, 0);
    this.playerCarGroup.add(intercooler);

    // Rear Aero Diffuser with Vertical Fins
    const diffuserGeo = new THREE.BoxGeometry(0.6, 0.12, 1.85);
    const diffuser = new THREE.Mesh(diffuserGeo, carbonTrimMat);
    diffuser.position.set(-2.15, 0.26, 0);
    this.playerCarGroup.add(diffuser);

    for (let finZ of [-0.6, -0.2, 0.2, 0.6]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.04), carbonTrimMat);
      fin.position.set(-2.15, 0.22, finZ);
      this.playerCarGroup.add(fin);
    }

    // Side Skirts
    const skirtGeo = new THREE.BoxGeometry(3.0, 0.1, 0.12);
    const skirtL = new THREE.Mesh(skirtGeo, carbonTrimMat);
    skirtL.position.set(0, 0.25, -1.02);
    const skirtR = new THREE.Mesh(skirtGeo, carbonTrimMat);
    skirtR.position.set(0, 0.25, 1.02);
    this.playerCarGroup.add(skirtL, skirtR);

    // 2. Custom Cabin & Aero per Model
    if (this.carSpecs.engineType === 'rotary') {
      // Sleek Fastback RX-7 Shape
      const cabinGeo = new THREE.BoxGeometry(2.3, 0.54, 1.62);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.3, 0.96, 0);
      this.playerCarGroup.add(cabin);

      // Fastback Slope
      const slopeGeo = new THREE.BoxGeometry(1.2, 0.45, 1.58);
      const slope = new THREE.Mesh(slopeGeo, tintedGlassMat);
      slope.position.set(-1.2, 0.82, 0);
      slope.rotation.z = 0.35;
      this.playerCarGroup.add(slope);

      // Hood air scoop
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.6), carbonTrimMat);
      scoop.position.set(0.95, 0.83, 0);
      this.playerCarGroup.add(scoop);

      // Pop-up Headlight Pods
      const popupGeo = new THREE.BoxGeometry(0.38, 0.14, 0.42);
      const popL = new THREE.Mesh(popupGeo, bodyMat);
      popL.position.set(1.72, 0.82, -0.62);
      const popR = new THREE.Mesh(popupGeo, bodyMat);
      popR.position.set(1.72, 0.82, 0.62);
      this.playerCarGroup.add(popL, popR);

      // Sleek Integrated Rear Lip Spoiler
      const lipGeo = new THREE.BoxGeometry(0.35, 0.1, 1.75);
      const lip = new THREE.Mesh(lipGeo, bodyMat);
      lip.position.set(-2.15, 0.86, 0);
      this.playerCarGroup.add(lip);
    } else if (this.carSpecs.engineType === 'vtec') {
      // Hot Hatch Kanjo EK9 Style
      const cabinGeo = new THREE.BoxGeometry(2.6, 0.64, 1.68);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.4, 1.02, 0);
      this.playerCarGroup.add(cabin);

      // High Rear Carbon Wing Spoiler
      const wingGeo = new THREE.BoxGeometry(0.45, 0.08, 1.75);
      const wing = new THREE.Mesh(wingGeo, carbonTrimMat);
      wing.position.set(-2.0, 1.38, 0);
      wing.rotation.z = -0.15;
      this.playerCarGroup.add(wing);

      // Wing Stems
      const stemGeo = new THREE.BoxGeometry(0.08, 0.3, 0.08);
      const stemL = new THREE.Mesh(stemGeo, carbonTrimMat);
      stemL.position.set(-1.95, 1.22, -0.6);
      const stemR = new THREE.Mesh(stemGeo, carbonTrimMat);
      stemR.position.set(-1.95, 1.22, 0.6);
      this.playerCarGroup.add(stemL, stemR);
    } else {
      // Muscular Skyline GT-R Coupe
      const cabinGeo = new THREE.BoxGeometry(2.45, 0.58, 1.72);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.25, 1.0, 0);
      this.playerCarGroup.add(cabin);

      // Hood vents
      const ventL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.25), carbonTrimMat);
      ventL.position.set(0.85, 0.82, -0.45);
      const ventR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.25), carbonTrimMat);
      ventR.position.set(0.85, 0.82, 0.45);
      this.playerCarGroup.add(ventL, ventR);

      // Tall GT Wing Spoiler with Endplates
      const gtWingGeo = new THREE.BoxGeometry(0.55, 0.08, 1.9);
      const gtWing = new THREE.Mesh(gtWingGeo, carbonTrimMat);
      gtWing.position.set(-2.05, 1.32, 0);
      gtWing.rotation.z = -0.1;
      this.playerCarGroup.add(gtWing);

      const endplateGeo = new THREE.BoxGeometry(0.45, 0.25, 0.05);
      const endL = new THREE.Mesh(endplateGeo, carbonTrimMat);
      endL.position.set(-2.05, 1.32, -0.95);
      const endR = new THREE.Mesh(endplateGeo, carbonTrimMat);
      endR.position.set(-2.05, 1.32, 0.95);
      this.playerCarGroup.add(endL, endR);

      // Wing Stems
      const stemGeo = new THREE.BoxGeometry(0.08, 0.4, 0.08);
      const stemL = new THREE.Mesh(stemGeo, carbonTrimMat);
      stemL.position.set(-2.0, 1.15, -0.65);
      const stemR = new THREE.Mesh(stemGeo, carbonTrimMat);
      stemR.position.set(-2.0, 1.15, 0.65);
      this.playerCarGroup.add(stemL, stemR);
    }

    // 3. Projector Xenon Headlights + Taillights (Calibrated crisp intensity)
    const headMat = new THREE.MeshStandardMaterial({
      color: '#f0f9ff',
      emissive: '#bae6fd',
      emissiveIntensity: 0.95,
      roughness: 0.1,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#ff1e42',
      emissive: '#dc2626',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });

    const headGeo = new THREE.BoxGeometry(0.12, 0.18, 0.4);
    const headL = new THREE.Mesh(headGeo, headMat);
    headL.position.set(2.21, 0.56, -0.66);
    const headR = new THREE.Mesh(headGeo, headMat);
    headR.position.set(2.21, 0.56, 0.66);
    this.playerCarGroup.add(headL, headR);
    this.playerHeadlights.push(headL, headR);

    // Front Forward Projecting Headlight Beams (Restrained intensity to avoid road blowout)
    const headlightBeamL = new THREE.SpotLight('#e0f2fe', 1.6, 75, Math.PI / 8, 0.5);
    headlightBeamL.position.set(2.2, 0.56, -0.66);
    headlightBeamL.target.position.set(35, 0.0, -0.66);
    this.playerCarGroup.add(headlightBeamL);
    this.playerCarGroup.add(headlightBeamL.target);
    this.playerHeadlightBeams.push(headlightBeamL);

    const headlightBeamR = new THREE.SpotLight('#e0f2fe', 1.6, 75, Math.PI / 8, 0.5);
    headlightBeamR.position.set(2.2, 0.56, 0.66);
    headlightBeamR.target.position.set(35, 0.0, 0.66);
    this.playerCarGroup.add(headlightBeamR);
    this.playerCarGroup.add(headlightBeamR.target);
    this.playerHeadlightBeams.push(headlightBeamR);

    // Rear Taillights
    if (this.carSpecs.engineType === 'turbo') {
      const quadGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12).rotateZ(Math.PI / 2);
      const t1 = new THREE.Mesh(quadGeo, tailMat);
      t1.position.set(-2.21, 0.62, -0.75);
      const t2 = new THREE.Mesh(quadGeo, tailMat);
      t2.position.set(-2.21, 0.62, -0.48);
      const t3 = new THREE.Mesh(quadGeo, tailMat);
      t3.position.set(-2.21, 0.62, 0.48);
      const t4 = new THREE.Mesh(quadGeo, tailMat);
      t4.position.set(-2.21, 0.62, 0.75);
      this.playerCarGroup.add(t1, t2, t3, t4);
      this.playerTaillights.push(t1, t2, t3, t4);
    } else {
      const tailGeo = new THREE.BoxGeometry(0.12, 0.16, 0.55);
      const tailL = new THREE.Mesh(tailGeo, tailMat);
      tailL.position.set(-2.21, 0.58, -0.65);
      const tailR = new THREE.Mesh(tailGeo, tailMat);
      tailR.position.set(-2.21, 0.58, 0.65);
      this.playerCarGroup.add(tailL, tailR);
      this.playerTaillights.push(tailL, tailR);
    }

    // 4. Controlled Neon Underglow: Clean neon tube strips beneath side skirts + subtle ground pooling
    this.playerUnderglowLight = new THREE.PointLight(this.carSpecs.accentColor, 1.2, 5.0, 2.0);
    this.playerUnderglowLight.position.set(0, 0.12, 0);
    this.playerCarGroup.add(this.playerUnderglowLight);

    // Defined Underglow Neon Tube Line
    const tubeMat = new THREE.MeshBasicMaterial({ color: this.carSpecs.accentColor });
    const tubeGeo = new THREE.BoxGeometry(2.8, 0.04, 0.04);
    const tubeL = new THREE.Mesh(tubeGeo, tubeMat);
    tubeL.position.set(0, 0.16, -0.96);
    const tubeR = new THREE.Mesh(tubeGeo, tubeMat);
    tubeR.position.set(0, 0.16, 0.96);
    this.playerCarGroup.add(tubeL, tubeR);

    // Subtle Ground Reflection Disc (Tightly bound underneath car body)
    const underglowGeo = new THREE.PlaneGeometry(3.8, 1.8);
    const underglowMat = new THREE.MeshBasicMaterial({
      color: this.carSpecs.accentColor,
      transparent: true,
      opacity: 0.28,
    });
    this.playerUnderglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
    this.playerUnderglowMesh.rotation.x = -Math.PI / 2;
    this.playerUnderglowMesh.position.set(0, 0.03, 0);
    this.playerCarGroup.add(this.playerUnderglowMesh);

    // 5. Four 3D Wheels with Multi-Spoke Rims & Red Brembo Calipers
    const wheelPositions = [
      { x: 1.42, y: 0.35, z: -1.0 },
      { x: 1.42, y: 0.35, z: 1.0 },
      { x: -1.42, y: 0.35, z: -1.0 },
      { x: -1.42, y: 0.35, z: 1.0 },
    ];

    for (const pos of wheelPositions) {
      const wheelGroup = this.createDetailedWheel(pos.z > 0);
      wheelGroup.position.set(pos.x, pos.y, pos.z);
      this.playerCarGroup.add(wheelGroup);
      this.playerWheels.push(wheelGroup);
    }

    // 6. Dual-Layer Fiery Exhaust Tailpipe Flame
    const pipeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.35, 8).rotateZ(Math.PI / 2);
    const pipe = new THREE.Mesh(pipeGeo, carbonTrimMat);
    pipe.position.set(-2.26, 0.28, 0.58);
    this.playerCarGroup.add(pipe);

    this.playerExhaustFlame = new THREE.Group();
    this.playerExhaustFlame.position.set(-2.7, 0.28, 0.58);

    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.1, 0.6, 8).rotateZ(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.95 })
    );
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.85, 8).rotateZ(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.85 })
    );
    this.playerExhaustFlame.add(outerFlame);
    this.playerExhaustFlame.add(innerFlame);
    this.playerExhaustFlame.visible = false;
    this.playerCarGroup.add(this.playerExhaustFlame);

    this.flameLight = new THREE.PointLight('#f97316', 0, 7);
    this.flameLight.position.set(-2.7, 0.35, 0.58);
    this.playerCarGroup.add(this.flameLight);

    // Initial Position
    this.playerZ = this.lanePositions[this.currentLaneIndex];
    this.playerCarGroup.position.set(this.playerX, 0, this.playerZ);
  }

  // Create High-Detail 3D Wheel with Rubber Tire, Spoke Rim & Red Brake Caliper
  private createDetailedWheel(isRightSide: boolean): THREE.Group {
    const group = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({
      color: '#0f141f',
      roughness: 0.9,
      metalness: 0.1,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: this.carSpecs.rimColor,
      roughness: 0.25,
      metalness: 0.9,
    });
    const caliperMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.3,
      metalness: 0.6,
    });
    const rotorMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.95,
      roughness: 0.2,
    });

    const tireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.28, 16);
    tireGeo.rotateX(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    group.add(tire);

    const rimBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.29, 14).rotateX(Math.PI / 2),
      rimMat
    );
    group.add(rimBarrel);

    const spokeGeo = new THREE.BoxGeometry(0.04, 0.24, 0.04);
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(Math.cos(angle) * 0.12, Math.sin(angle) * 0.12, isRightSide ? 0.14 : -0.14);
      spoke.rotation.z = angle;
      group.add(spoke);
    }

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.3, 10).rotateX(Math.PI / 2),
      rimMat
    );
    group.add(cap);

    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12).rotateX(Math.PI / 2),
      rotorMat
    );
    rotor.position.z = isRightSide ? 0.05 : -0.05;
    group.add(rotor);

    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.06), caliperMat);
    caliper.position.set(0, 0.14, isRightSide ? 0.06 : -0.06);
    group.add(caliper);

    return group;
  }

  // Seed Initial Traffic Loop
  private seedInitialTraffic() {
    for (let x = 45; x < 340; x += 38 + Math.random() * 26) {
      this.spawnTrafficCarAt(x);
    }
  }

  // Continuous Traffic Spawner (Supports normal cars and fast weaving racer)
  private spawnTrafficCarAt(x: number, forceRacer = false): TrafficCarInternal | null {
    const laneIndex = Math.floor(Math.random() * 4);
    const laneZ = this.lanePositions[laneIndex];

    const tooClose = this.trafficCars.some(
      (c) => Math.abs(c.x - x) < 24 && c.lane === laneIndex
    );
    if (tooClose && !forceRacer) return null;

    let selectedType: 'sedan' | 'suv' | 'truck' | 'racer' = 'sedan';
    let speedKmh = 100;
    let length = 4.4;
    let width = 1.9;
    let height = 1.3;
    let color = '#475569';
    let isSpecialRacer = forceRacer;

    if (forceRacer) {
      selectedType = 'racer';
      // Fast weaving racer that overtakes normal traffic at 210-240 km/h
      speedKmh = 215 + Math.random() * 30;
      length = 4.3;
      width = 1.95;
      height = 1.22;
      color = Math.random() < 0.5 ? '#f59e0b' : '#ec4899'; // Vivid Gold or Hot Magenta
    } else {
      const types: ('sedan' | 'suv' | 'truck')[] = ['sedan', 'suv', 'truck'];
      const rand = Math.random();
      if (rand < 0.5) selectedType = 'sedan';
      else if (rand < 0.8) selectedType = 'suv';
      else selectedType = 'truck';

      if (selectedType === 'truck') {
        speedKmh = 80 + Math.random() * 15;
        length = 7.8;
        width = 2.4;
        height = 2.9;
        color = '#e2e8f0';
      } else if (selectedType === 'suv') {
        speedKmh = 100 + Math.random() * 20;
        length = 4.8;
        width = 2.1;
        height = 1.65;
        color = '#1e293b';
      } else {
        speedKmh = 95 + Math.random() * 30;
        length = 4.4;
        width = 1.85;
        height = 1.35;
        color = Math.random() < 0.33 ? '#2563eb' : Math.random() < 0.66 ? '#dc2626' : '#64748b';
      }
    }

    // Build Traffic Mesh
    const mesh = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: isSpecialRacer ? 0.18 : 0.3,
      metalness: isSpecialRacer ? 0.85 : 0.6,
    });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#030712', roughness: 0.1, metalness: 0.9 });

    const bodyGeo = new THREE.BoxGeometry(length, height * 0.6, width);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = height * 0.3 + 0.22;
    mesh.add(body);

    const cabinGeo = new THREE.BoxGeometry(length * 0.55, height * 0.45, width * 0.9);
    const cabin = new THREE.Mesh(cabinGeo, glassMat);
    cabin.position.set(-length * 0.08, height * 0.72 + 0.1, 0);
    mesh.add(cabin);

    // Racer GT Wing
    if (isSpecialRacer) {
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.08, 1.8),
        new THREE.MeshStandardMaterial({ color: '#090d16', metalness: 0.9, roughness: 0.2 })
      );
      wing.position.set(-length * 0.45, height * 0.92, 0);
      mesh.add(wing);

      // Neon underglow line on special racer
      const racerGlow = new THREE.PointLight(color, 1.0, 4.0);
      racerGlow.position.set(0, 0.15, 0);
      mesh.add(racerGlow);
    }

    // Taillights & Headlights
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#ff1e42',
      emissive: '#dc2626',
      emissiveIntensity: 0.75,
    });
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.4), tailMat);
    tailL.position.set(-length / 2 - 0.05, height * 0.42, -width / 3);
    const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.4), tailMat);
    tailR.position.set(-length / 2 - 0.05, height * 0.42, width / 3);
    mesh.add(tailL, tailR);

    const headMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fde047',
      emissiveIntensity: 0.8,
    });
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.4), headMat);
    headL.position.set(length / 2 + 0.05, height * 0.38, -width / 3);
    const headR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.4), headMat);
    headR.position.set(length / 2 + 0.05, height * 0.38, width / 3);
    mesh.add(headL, headR);

    // Wheels
    const wheels: THREE.Group[] = [];
    const wheelPositions = [
      { x: length * 0.3, z: -width / 2 },
      { x: length * 0.3, z: width / 2 },
      { x: -length * 0.3, z: -width / 2 },
      { x: -length * 0.3, z: width / 2 },
    ];

    const tireMat = new THREE.MeshStandardMaterial({ color: '#0f141f', roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.3 });

    for (const wp of wheelPositions) {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.25, 12).rotateX(Math.PI / 2),
        tireMat
      );
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.26, 8).rotateX(Math.PI / 2),
        rimMat
      );
      wg.add(tire, rim);
      wg.position.set(wp.x, 0.34, wp.z);
      mesh.add(wg);
      wheels.push(wg);
    }

    mesh.position.set(x, 0, laneZ);
    this.trafficGroup.add(mesh);

    const trafficCarItem: TrafficCarInternal = {
      id: this.trafficIdCounter++,
      lane: laneIndex,
      targetLane: laneIndex,
      x,
      speed: speedKmh / 3.6,
      length,
      width,
      color,
      type: selectedType,
      modelType: 'standard',
      isBraking: false,
      mesh,
      wheels,
      laneChangeTimer: Math.random() * 4,
      isSpecialRacer,
    };

    this.trafficCars.push(trafficCarItem);
    return trafficCarItem;
  }

  // Controls API
  public setInput(input: { throttle?: number; brake?: number }) {
    if (input.throttle !== undefined) this.throttleInput = Math.max(0, Math.min(1, input.throttle));
    if (input.brake !== undefined) this.brakeInput = Math.max(0, Math.min(1, input.brake));
  }

  public shiftLane(direction: -1 | 1) {
    if (this.isCrashed) return;
    const nextLane = this.targetLaneIndex + direction;
    if (nextLane >= 0 && nextLane < this.lanePositions.length) {
      this.targetLaneIndex = nextLane;
      sound.playTireScreech();
    }
  }

  public shiftUp() {
    if (this.isCrashed) return;
    if (this.gear < 6) {
      this.gear += 1;
      sound.playGearShift();
      this.triggerExhaustFlame(130);
      if (this.carSpecs.hasTurbo && this.boostPsi > 4.0) {
        sound.playBlowOffValveFlutter(this.boostPsi);
      }
    }
  }

  public shiftDown() {
    if (this.isCrashed) return;
    if (this.gear > 1) {
      this.gear -= 1;
      sound.playGearShift();
      sound.playExhaustBackfire();
      this.triggerExhaustFlame(160);
    }
  }

  public triggerExhaustFlame(durationMs = 120) {
    this.isFlameActive = true;
    this.flameTimer = durationMs;
    if (this.playerExhaustFlame) this.playerExhaustFlame.visible = true;
    if (this.flameLight) this.flameLight.intensity = 2.5;
  }

  // Camera tracking fixed side / 3-quarter view with speed zoom and shake
  private updateCamera(delta: number) {
    const speedRatio = this.playerSpeed / 80;
    const targetCamX = this.playerX - 9.0 - speedRatio * 1.5;
    const targetCamY = 7.5 + speedRatio * 0.4;
    const targetCamZ = 13.5;

    this.camera.position.x = targetCamX;
    this.camera.position.y = targetCamY + (Math.random() - 0.5) * this.cameraShake;
    this.camera.position.z = targetCamZ + (Math.random() - 0.5) * this.cameraShake;

    this.camera.lookAt(this.playerX + 16, 1.0, 0);

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - delta * 2.5);
    }
  }

  // Animation Loop
  private animate = () => {
    if (this.isDisposed) return;
    this.animationFrameId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const delta = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.isPaused) return;

    this.updatePhysics(delta);
    this.updateTraffic(delta);
    this.updateScenery();
    this.updateCamera(delta);

    // Render with Bloom Post-Processing
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  // Manual Transmission Physics & Engine Simulation
  private updatePhysics(delta: number) {
    if (this.isCrashed) {
      this.updateCrashPhysics(delta);
      return;
    }

    const currentGearRatio = this.carSpecs.gearRatios[this.gear - 1];
    const totalDriveRatio = currentGearRatio * this.carSpecs.finalDriveRatio;
    const wheelRadius = 0.35;

    const theoreticalRpm = (this.playerSpeed * totalDriveRatio * 60) / (2 * Math.PI * wheelRadius);
    const minIdleRpm = this.carSpecs.idleRpm;
    const redline = this.carSpecs.redlineRpm;

    // Direct, immediate RPM engagement with realistic clutch slip model at low speeds
    if (this.throttleInput > 0) {
      const targetClutchRpm = minIdleRpm + this.throttleInput * 1800;
      this.rpm = Math.max(theoreticalRpm, Math.min(redline, targetClutchRpm));
    } else {
      this.rpm = Math.max(minIdleRpm, theoreticalRpm);
    }

    if (this.rpm >= redline) {
      this.rpm = redline;
      this.isRedlineBouncing = this.throttleInput > 0.3;
      if (this.isRedlineBouncing) {
        this.cameraShake = Math.max(this.cameraShake, 0.08);
      }
    } else {
      this.isRedlineBouncing = false;
    }

    // Smooth torque curve across the entire rev range with responsive low-end pickup
    let engineTorqueFactor = 1.0;
    if (this.rpm < 2500) {
      engineTorqueFactor = 0.7 + ((this.rpm - minIdleRpm) / (2500 - minIdleRpm)) * 0.25;
    } else if (this.rpm >= 2500 && this.rpm < 6500) {
      engineTorqueFactor = 0.95 + ((this.rpm - 2500) / 4000) * 0.15;
    } else {
      engineTorqueFactor = 1.1;
    }

    const isVtecActive =
      this.carSpecs.engineType === 'vtec' && this.rpm >= (this.carSpecs.vtecCrossoverRpm || 5800);
    if (isVtecActive) {
      engineTorqueFactor *= 1.25;
    }

    if (this.carSpecs.hasTurbo) {
      const targetBoost = this.throttleInput * (this.carSpecs.maxBoostPsi || 15) * Math.min(1.0, this.rpm / 3500);
      this.boostPsi = THREE.MathUtils.lerp(this.boostPsi, targetBoost, delta * 6.0);
      engineTorqueFactor *= 1.0 + (this.boostPsi / (this.carSpecs.maxBoostPsi || 15)) * 0.45;
    } else {
      this.boostPsi = 0;
    }

    const maxSpeedInCurrentGear = ((redline / 60) * (2 * Math.PI * wheelRadius)) / totalDriveRatio;

    let accelForce = 0;
    if (this.throttleInput > 0 && !this.isRedlineBouncing) {
      const baseAccel = (this.carSpecs.horsepower / this.carSpecs.weightKg) * 45;
      accelForce = this.throttleInput * baseAccel * (currentGearRatio / 2.2) * engineTorqueFactor;
    }

    const brakeForce = this.brakeInput * 42.0;
    const aerodynamicDrag = 0.00075 * this.playerSpeed * this.playerSpeed;
    const rollingResistance = 1.2;

    const netAccel = accelForce - brakeForce - aerodynamicDrag - rollingResistance;
    this.playerSpeed = Math.max(0, this.playerSpeed + netAccel * delta);

    if (this.playerSpeed > maxSpeedInCurrentGear && this.throttleInput > 0) {
      this.playerSpeed = maxSpeedInCurrentGear;
    }

    this.playerX += this.playerSpeed * delta;
    this.distanceTravelledMeters += this.playerSpeed * delta;

    const currentSpeedKmh = this.playerSpeed * 3.6;
    if (currentSpeedKmh > this.maxSpeedKmhReached) {
      this.maxSpeedKmhReached = currentSpeedKmh;
    }

    // Smooth Lane Switching & Subtle Body Roll
    const targetZ = this.lanePositions[this.targetLaneIndex];
    this.playerZ = THREE.MathUtils.lerp(this.playerZ, targetZ, delta * 7.5);
    this.currentLaneIndex = this.targetLaneIndex;

    const laneDiff = targetZ - this.playerZ;
    this.playerCarGroup.position.set(this.playerX, 0, this.playerZ);
    this.playerCarGroup.rotation.y = THREE.MathUtils.degToRad(laneDiff * -2.5);
    this.playerCarGroup.rotation.z = THREE.MathUtils.degToRad(laneDiff * 3.5);

    // Spin Player Wheels
    const wheelRot = (this.playerSpeed * delta) / wheelRadius;
    for (const w of this.playerWheels) {
      w.rotation.z -= wheelRot;
    }

    // Taillight Brake Brightness
    for (const t of this.playerTaillights) {
      const mat = t.material as THREE.MeshStandardMaterial;
      if (mat.emissive) {
        mat.emissive.set(this.brakeInput > 0.1 ? '#ff0033' : '#dc2626');
        mat.emissiveIntensity = this.brakeInput > 0.1 ? 1.4 : 0.85;
      }
    }

    // Exhaust Flame Decay & Flicker
    if (this.isFlameActive) {
      this.flameTimer -= delta * 1000;
      if (this.playerExhaustFlame) {
        this.playerExhaustFlame.scale.set(
          0.8 + Math.random() * 0.4,
          0.8 + Math.random() * 0.4,
          0.8 + Math.random() * 0.4
        );
      }
      if (this.flameTimer <= 0) {
        this.isFlameActive = false;
        if (this.playerExhaustFlame) this.playerExhaustFlame.visible = false;
        if (this.flameLight) this.flameLight.intensity = 0;
      }
    }

    // Sound Synthesis Update (Rev-limiter trigger & callback)
    sound.update(
      this.rpm,
      this.carSpecs.redlineRpm,
      this.throttleInput,
      this.boostPsi,
      this.isRedlineBouncing,
      () => this.triggerExhaustFlame(90)
    );

    // HUD Update
    this.onHUDUpdate({
      speedKmh: Math.round(currentSpeedKmh),
      speedMph: Math.round(currentSpeedKmh * 0.621371),
      rpm: Math.round(this.rpm),
      redlineRpm: this.carSpecs.redlineRpm,
      gear: this.gear,
      isRedlineBouncing: this.isRedlineBouncing,
      isVtecActive,
      boostPsi: Math.round(this.boostPsi * 10) / 10,
      throttle: this.throttleInput,
      brake: this.brakeInput,
      distanceKm: Math.round((this.distanceTravelledMeters / 1000) * 100) / 100,
      isCrashed: false,
      exhaustFlameActive: this.isFlameActive,
      laneIndex: this.currentLaneIndex,
    });
  }

  // Crash Physics & Spinout
  private updateCrashPhysics(delta: number) {
    this.crashTimer += delta;
    this.playerSpeed = Math.max(0, this.playerSpeed - 35 * delta);
    this.playerX += this.playerSpeed * delta;

    this.crashRotation.y += 12 * delta;
    this.crashRotation.z += 8 * delta;
    this.playerCarGroup.position.set(
      this.playerX,
      Math.max(0, 1.2 - this.crashTimer * 0.5),
      this.playerZ
    );
    this.playerCarGroup.rotation.y = this.crashRotation.y;
    this.playerCarGroup.rotation.z = this.crashRotation.z;

    this.rpm = THREE.MathUtils.lerp(this.rpm, 0, delta * 4);
    sound.update(this.rpm, this.carSpecs.redlineRpm, 0, 0, false);

    this.onHUDUpdate({
      speedKmh: Math.round(this.playerSpeed * 3.6),
      speedMph: Math.round(this.playerSpeed * 3.6 * 0.621371),
      rpm: Math.round(this.rpm),
      redlineRpm: this.carSpecs.redlineRpm,
      gear: this.gear,
      isRedlineBouncing: false,
      isVtecActive: false,
      boostPsi: 0,
      throttle: 0,
      brake: 1,
      distanceKm: Math.round((this.distanceTravelledMeters / 1000) * 100) / 100,
      isCrashed: true,
      exhaustFlameActive: false,
      laneIndex: this.currentLaneIndex,
    });
  }

  // Dynamic Traffic Loop & Fast Weaving Racer Interval
  private updateTraffic(delta: number) {
    if (this.isCrashed) return;

    // 1. Special Fast Racer Timer & Recurring Spawn Loop
    this.specialRacerTimer += delta;
    if (this.specialRacerTimer >= this.specialRacerInterval) {
      this.specialRacerTimer = 0;
      // Spawn fast racer behind player or far ahead to overtake / weave through traffic
      const spawnX = Math.random() < 0.6 ? this.playerX - 50 : this.playerX + 220;
      this.spawnTrafficCarAt(spawnX, true);
    }

    // 2. Update all active traffic cars
    for (let i = this.trafficCars.length - 1; i >= 0; i--) {
      const car = this.trafficCars[i];
      car.x += car.speed * delta;
      car.mesh.position.x = car.x;

      // Special Racer AI: Weave between lanes dynamically
      if (car.isSpecialRacer) {
        car.laneChangeTimer = (car.laneChangeTimer || 0) + delta;
        if (car.laneChangeTimer > 2.2) {
          car.laneChangeTimer = 0;
          // Pick a random adjacent lane
          const step = Math.random() < 0.5 ? -1 : 1;
          const nextLane = Math.max(0, Math.min(3, car.targetLane + step));
          car.targetLane = nextLane;
        }

        const targetZ = this.lanePositions[car.targetLane];
        car.mesh.position.z = THREE.MathUtils.lerp(car.mesh.position.z, targetZ, delta * 5.0);
        const zDiff = targetZ - car.mesh.position.z;
        car.mesh.rotation.y = THREE.MathUtils.degToRad(zDiff * -4.0);
      }

      // Spin Wheels
      for (const w of car.wheels) {
        w.rotation.z -= (car.speed * delta) / 0.34;
      }

      // Player Collision Check
      const dx = Math.abs(this.playerX - car.x);
      const dz = Math.abs(this.playerZ - car.mesh.position.z);
      const playerLength = 4.4;
      const playerWidth = 1.95;

      if (dx < (playerLength + car.length) * 0.45 && dz < (playerWidth + car.width) * 0.45) {
        this.triggerCrash();
        return;
      }

      // Despawn traffic cars that fell far behind or raced too far ahead
      if (car.x < this.playerX - 80 || car.x > this.playerX + 450) {
        this.trafficGroup.remove(car.mesh);
        this.trafficCars.splice(i, 1);
      }
    }

    // 3. Continuous Looping Traffic Population
    if (this.trafficCars.length < 11) {
      const maxX = Math.max(this.playerX + 80, ...this.trafficCars.map((c) => c.x));
      if (maxX < this.playerX + 320) {
        this.spawnTrafficCarAt(maxX + 36 + Math.random() * 32);
      }
    }
  }

  private triggerCrash() {
    if (this.isCrashed) return;
    this.isCrashed = true;
    this.cameraShake = 1.4;
    sound.playCrash();
    this.triggerExhaustFlame(400);

    const distanceKm = Math.round((this.distanceTravelledMeters / 1000) * 100) / 100;
    this.onCrash(distanceKm, Math.round(this.maxSpeedKmhReached));
  }

  // Infinite Scrolling Scenery, Ground Planes & Overpasses
  private updateScenery() {
    const roadLength = 700;
    for (const road of this.roadSegments) {
      if (road.position.x < this.playerX - roadLength) {
        road.position.x += roadLength * 2;
      }
    }

    // Ground Plane Segments
    const groundLength = 800;
    for (const ground of this.groundSegments) {
      if (ground.position.x < this.playerX - groundLength) {
        ground.position.x += groundLength * 2;
      }
    }

    // Streetlights
    this.streetlights.children.forEach((pole) => {
      if (pole.position.x < this.playerX - 80) {
        pole.position.x += 640;
      }
    });

    // Overpasses
    for (const overpass of this.overpassList) {
      if (overpass.position.x < this.playerX - 60) {
        overpass.position.x += 560;
      }
    }

    // Roadside markers
    this.roadsidePropsGroup.children.forEach((prop) => {
      if (prop.position.x < this.playerX - 60) {
        prop.position.x += 640;
      }
    });

    // Parallax Tokyo Skyline
    this.sceneryGroup.children.forEach((building) => {
      if (building.position.x < this.playerX - 250) {
        building.position.x += 960;
      }
    });

    // Follow Sky Dome with Player
    this.skyGroup.position.x = this.playerX;
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    if (paused) {
      sound.stopEngine();
    } else {
      sound.startEngine();
    }
  }

  public resetRace() {
    this.playerX = 0;
    this.playerZ = this.lanePositions[2];
    this.targetLaneIndex = 2;
    this.currentLaneIndex = 2;
    this.playerSpeed = 0;
    this.gear = 1;
    this.rpm = this.carSpecs.idleRpm;
    this.boostPsi = 0;
    this.isCrashed = false;
    this.crashTimer = 0;
    this.distanceTravelledMeters = 0;
    this.maxSpeedKmhReached = 0;
    this.specialRacerTimer = 0;
    this.playerCarGroup.rotation.set(0, 0, 0);

    for (const car of this.trafficCars) {
      this.trafficGroup.remove(car.mesh);
    }
    this.trafficCars = [];
    this.seedInitialTraffic();

    sound.startEngine();
  }

  public dispose() {
    this.isDisposed = true;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    sound.stopEngine();
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
