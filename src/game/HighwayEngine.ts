import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CarSpecs, HighwayHUDState, TrafficCar, CameraMode, TransmissionMode } from '../types';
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
  private canyonGroup: THREE.Group = new THREE.Group();
  private streetlights: THREE.Group = new THREE.Group();
  private overpassesGroup: THREE.Group = new THREE.Group();
  private roadsidePropsGroup: THREE.Group = new THREE.Group();
  private trafficGroup: THREE.Group = new THREE.Group();
  private skyGroup: THREE.Group = new THREE.Group();
  private driftParticlesGroup: THREE.Group = new THREE.Group();
  private sprayParticlesGroup: THREE.Group = new THREE.Group();

  // Need for Speed: Carbon Canyon Lighting & FX
  private lightningLight: THREE.DirectionalLight | null = null;
  private lightningTimer = 8.0;
  private lightningDuration = 0;

  // Manga Drift Smoke Particles & Wet Road Tire Mist Spray
  private driftParticles: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    scale: number;
    maxScale: number;
    life: number;
    maxLife: number;
  }> = [];

  private sprayParticles: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    scale: number;
    maxScale: number;
    life: number;
    maxLife: number;
  }> = [];

  private canyonSegments: THREE.Group[] = [];

  // Road Tracking & Meshes
  private roadSegments: THREE.Mesh[] = [];
  private groundSegments: THREE.Mesh[] = [];
  private laneMarkingSegments: THREE.Mesh[] = [];
  private guardrails: THREE.Group = new THREE.Group();
  private overpassList: THREE.Group[] = [];

  // Player Vehicle 3D Model & Dynamic Elements
  private playerCarGroup: THREE.Group = new THREE.Group();
  private playerWheels: THREE.Group[] = [];
  private playerFrontWheels: THREE.Group[] = [];
  private rotorMaterials: THREE.MeshStandardMaterial[] = [];
  private playerTaillights: THREE.Mesh[] = [];
  private playerHeadlights: THREE.Mesh[] = [];
  private playerHeadlightBeams: THREE.SpotLight[] = [];
  private playerUnderglowLight: THREE.PointLight | null = null;
  private playerUnderglowMesh: THREE.Mesh | null = null;
  private playerExhaustFlame: THREE.Group | null = null;
  private flameLight: THREE.PointLight | null = null;
  private isFlameActive = false;
  private flameTimer = 0;

  // Player Physics & Transmission
  private playerX = 0; // forward position along highway
  private playerZ = 1.5; // lateral lane position (lanes: -4.5, -1.5, 1.5, 4.5)
  private targetLaneIndex = 2; // default lane (0..3)
  private currentLaneIndex = 2;
  private lanePositions = [-4.5, -1.5, 1.5, 4.5];
  private playerSpeed = 0; // m/s
  private maxSpeedKmhReached = 0;
  private distanceTravelledMeters = 0;
  private lateralG = 0;

  // Modes & Controls
  private cameraMode: CameraMode = 'touge';
  private transmissionMode: TransmissionMode = 'manual';
  private activeKeys: string[] = [];
  private autoShiftCooldown = 0;

  // Engine State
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
    this.buildCarbonCanyon();
    this.buildTokyoSkyline();
    this.buildOverpasses();
    this.buildRoadsideDetails();

    // 6. Build High-Detail Player Car
    this.buildPlayerCar();

    // 7. Add Groups to Scene
    this.scene.add(this.skyGroup);
    this.scene.add(this.groundGroup);
    this.scene.add(this.canyonGroup);
    this.scene.add(this.roadGroup);
    this.scene.add(this.sceneryGroup);
    this.scene.add(this.streetlights);
    this.scene.add(this.overpassesGroup);
    this.scene.add(this.roadsidePropsGroup);
    this.scene.add(this.trafficGroup);
    this.scene.add(this.driftParticlesGroup);
    this.scene.add(this.sprayParticlesGroup);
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

  // Bloom Post-Processing: Tight radius & controlled strength to keep glow contained with crisp falloff edge
  private setupPostProcessing() {
    try {
      const renderPass = new RenderPass(this.scene, this.camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.22, // Strength (restrained, pinpoint glow with no large soft blobs)
        0.06, // Radius (tightly contained right at light fixtures with crisp falloff)
        0.88 // Threshold (only intense genuine light sources bloom)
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
    // Ambient night sky light (Deep Midnight Indigo/Teal base fill)
    const ambientLight = new THREE.AmbientLight('#18253d', 1.35);
    this.scene.add(ambientLight);

    // Directional moonlight with sharp specular highlights
    const moonLight = new THREE.DirectionalLight('#93c5fd', 1.4);
    moonLight.position.set(-60, 95, 60);
    this.scene.add(moonLight);

    // Dynamic Roadside Rim & Wet Tarmac Reflection Light (Cyan/Electric Blue)
    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.05);
    rimLight.position.set(70, 45, -50);
    this.scene.add(rimLight);

    // Warm sodium ground bounce
    const groundBounce = new THREE.DirectionalLight('#f59e0b', 0.35);
    groundBounce.position.set(0, -20, 0);
    this.scene.add(groundBounce);

    // Distant Canyon Storm Lightning Flash (Illuminates mountain ridges dynamically)
    this.lightningLight = new THREE.DirectionalLight('#c7d2fe', 0);
    this.lightningLight.position.set(50, 140, -80);
    this.scene.add(this.lightningLight);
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

      // Elevated highway viaduct concrete foundation beam (eliminates floating road gap)
      const viaductGeo = new THREE.BoxGeometry(roadLength, 1.4, 18.2);
      const viaductMat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.9,
        metalness: 0.1,
      });
      const viaduct = new THREE.Mesh(viaductGeo, viaductMat);
      viaduct.position.set(0, -0.65, 0);
      roadTileGroup.add(viaduct);

      // Dashed lane divider markings & Raised Cat's-Eye Reflective Road Studs
      const studGeo = new THREE.BoxGeometry(0.24, 0.08, 0.16);
      const studMatAmber = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
      const studMatWhite = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

      for (const z of dividerZ) {
        for (let x = -roadLength / 2 + 5; x < roadLength / 2; x += 11) {
          const dash = new THREE.Mesh(laneDashGeo, laneDashMat);
          dash.rotation.x = -Math.PI / 2;
          dash.position.set(x, 0.03, z);
          roadTileGroup.add(dash);

          // Reflective Road Stud on divider
          const stud = new THREE.Mesh(studGeo, z === 0 ? studMatAmber : studMatWhite);
          stud.position.set(x + 2.1, 0.045, z);
          roadTileGroup.add(stud);
        }
      }

      // Edge lines (Double Yellow Touge Divider Left & Crisp White Right)
      const leftEdgeLine = new THREE.Mesh(edgeLineGeo, edgeLineMatYellow);
      leftEdgeLine.rotation.x = -Math.PI / 2;
      leftEdgeLine.position.set(0, 0.03, -6.5);
      roadTileGroup.add(leftEdgeLine);

      const leftEdgeLineInner = new THREE.Mesh(edgeLineGeo, edgeLineMatYellow);
      leftEdgeLineInner.rotation.x = -Math.PI / 2;
      leftEdgeLineInner.position.set(0, 0.03, -6.15);
      roadTileGroup.add(leftEdgeLineInner);

      const rightEdgeLine = new THREE.Mesh(edgeLineGeo, edgeLineMatWhite);
      rightEdgeLine.rotation.x = -Math.PI / 2;
      rightEdgeLine.position.set(0, 0.03, 6.5);
      roadTileGroup.add(rightEdgeLine);

      // Transverse Touge Deceleration Hazard Bars (Image 2 style - full lane red rumble stripes)
      const hazardBarGeo = new THREE.PlaneGeometry(1.6, 12.0);
      const hazardBarMat = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#991b1b',
        emissiveIntensity: 0.45,
        roughness: 0.35,
      });

      // Spawn clusters of red Touge deceleration bars every 140 meters along the route
      for (let hx = -roadLength / 2 + 35; hx < roadLength / 2; hx += 140) {
        for (let stripe = 0; stripe < 7; stripe++) {
          const bar = new THREE.Mesh(hazardBarGeo, hazardBarMat);
          bar.rotation.x = -Math.PI / 2;
          bar.rotation.z = 0.12; // Slight diagonal slant matching Image 2
          bar.position.set(hx + stripe * 3.6, 0.032, 0);
          roadTileGroup.add(bar);
        }
      }

      // Touge Hazard Alternating Red/White Angled Rumble Strips (Image 2 style)
      const rumbleWhiteMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#f8fafc',
        emissiveIntensity: 0.35,
        roughness: 0.35,
      });
      const rumbleRedMat = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#b91c1c',
        emissiveIntensity: 0.5,
        roughness: 0.35,
      });
      const rumbleGeo = new THREE.PlaneGeometry(1.2, 0.5);

      for (let rx = -roadLength / 2; rx < roadLength / 2; rx += 1.8) {
        const isRed = Math.floor(Math.abs(rx) / 1.8) % 2 === 0;
        const mat = isRed ? rumbleRedMat : rumbleWhiteMat;

        const rL = new THREE.Mesh(rumbleGeo, mat);
        rL.rotation.x = -Math.PI / 2;
        rL.rotation.z = 0.28;
        rL.position.set(rx, 0.035, -7.35);
        roadTileGroup.add(rL);

        const rR = new THREE.Mesh(rumbleGeo, mat);
        rR.rotation.x = -Math.PI / 2;
        rR.rotation.z = -0.28;
        rR.position.set(rx, 0.035, 7.35);
        roadTileGroup.add(rR);
      }

      // Japanese Asphalt Speed Stencils ("80" km/h Painted Markings on Lanes)
      const speedStencilTex = this.createRoadSpeedStencilTexture('80');
      const stencilGeo = new THREE.PlaneGeometry(3.6, 2.2);
      const stencilMat = new THREE.MeshBasicMaterial({
        map: speedStencilTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });

      for (let sx = -roadLength / 2 + 60; sx < roadLength / 2; sx += 110) {
        // Stencil on inner-left lane
        const stL = new THREE.Mesh(stencilGeo, stencilMat);
        stL.rotation.x = -Math.PI / 2;
        stL.rotation.z = -Math.PI / 2;
        stL.position.set(sx, 0.033, -1.5);
        roadTileGroup.add(stL);

        // Stencil on inner-right lane
        const stR = new THREE.Mesh(stencilGeo, stencilMat);
        stR.rotation.x = -Math.PI / 2;
        stR.rotation.z = -Math.PI / 2;
        stR.position.set(sx + 35, 0.033, 1.5);
        roadTileGroup.add(stR);
      }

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

    // Support Posts & Roadside Reflectors with Ground Anchors
    const postGeo = new THREE.BoxGeometry(0.14, 1.1, 0.14);
    const postMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.9 });
    const studGeo = new THREE.BoxGeometry(0.22, 0.06, 0.16);
    const studMatCyan = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const studMatAmber = new THREE.MeshBasicMaterial({ color: '#fbbf24' });

    for (let x = -80; x < 600; x += postInterval) {
      const pLeft = new THREE.Mesh(postGeo, postMat);
      pLeft.position.set(x, 0.35, -8.0);
      this.guardrails.add(pLeft);

      const pRight = new THREE.Mesh(postGeo, postMat);
      pRight.position.set(x, 0.35, 8.0);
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

  // Need for Speed: Carbon Canyon Cliffs, Mountain Crags & Rockfall Barriers
  private buildCarbonCanyon() {
    const canyonLength = 700;
    for (let i = 0; i < 2; i++) {
      const segment = this.createCanyonSegment(i * canyonLength, canyonLength);
      this.canyonGroup.add(segment);
      this.canyonSegments.push(segment);
    }
  }

  private createCanyonSegment(startX: number, length: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(startX, 0, 0);

    // Dark craggy canyon rock materials (Shale, granite & basalt)
    const rockMatDark = new THREE.MeshStandardMaterial({
      color: '#131926',
      roughness: 0.95,
      metalness: 0.15,
      flatShading: true,
    });

    const rockMatLight = new THREE.MeshStandardMaterial({
      color: '#1f293d',
      roughness: 0.92,
      metalness: 0.2,
      flatShading: true,
    });

    const fenceMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.4,
      metalness: 0.85,
    });

    const chevronMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    const signMat = new THREE.MeshBasicMaterial({ color: '#090d16' });

    // Generate Left & Right Canyon Walls with Jagged Crags & Pinnacles
    for (const isLeft of [true, false]) {
      const zBase = isLeft ? -22 : 22;
      const zOffsetSign = isLeft ? -1 : 1;

      for (let x = 0; x < length; x += 18) {
        // Multi-tiered rock formation
        const cragHeight = 35 + ((Math.sin(x * 0.05) + Math.cos(x * 0.02) + 2) / 4) * 45;
        const cragWidth = 24 + (x % 9) * 2;
        const cragDepth = 20 + (x % 7) * 3;

        const rockGeo = new THREE.DodecahedronGeometry(cragHeight * 0.5, 1);
        const rock = new THREE.Mesh(rockGeo, (x / 18) % 2 === 0 ? rockMatDark : rockMatLight);
        rock.scale.set(cragWidth / 15, cragHeight / 15, cragDepth / 15);
        rock.position.set(x, cragHeight * 0.35, zBase + (x % 5) * zOffsetSign * 2.5);
        rock.rotation.set((x % 3) * 0.2, (x % 5) * 0.4, (x % 4) * 0.1);
        group.add(rock);

        // Rockfall catch fence along base of canyon
        if (x % 36 === 0) {
          const fence = new THREE.Mesh(new THREE.BoxGeometry(32, 3.2, 0.15), fenceMat);
          fence.position.set(x + 16, 1.8, isLeft ? -10.5 : 10.5);
          group.add(fence);

          // Support poles for fence
          for (let fx = 0; fx < 32; fx += 8) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.8, 6), fenceMat);
            pole.position.set(x + fx, 1.9, isLeft ? -10.5 : 10.5);
            group.add(pole);
          }
        }

        // Carbon Canyon High-Vis Yellow & Black Curve Chevron Warning Signs (">>>")
        if (x % 54 === 0) {
          const boardGeo = new THREE.BoxGeometry(4.2, 1.8, 0.15);
          const board = new THREE.Mesh(boardGeo, signMat);
          board.position.set(x + 10, 3.2, isLeft ? -9.8 : 9.8);
          if (!isLeft) board.rotation.y = Math.PI;

          // Chevron Arrow Blades
          for (let ch = -1.2; ch <= 1.2; ch += 1.2) {
            const arr = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 3), chevronMat);
            arr.rotation.z = isLeft ? -Math.PI / 2 : Math.PI / 2;
            arr.position.set(x + 10 + ch, 3.2, isLeft ? -9.7 : 9.7);
            group.add(arr);
          }
          group.add(board);
        }

        // Industrial Canyon Floodlight illuminating rock face
        if (x % 90 === 0) {
          const spot = new THREE.PointLight(isLeft ? '#38bdf8' : '#f59e0b', 0.85, 35, 1.8);
          spot.position.set(x, 6, isLeft ? -14 : 14);
          group.add(spot);
        }
      }
    }

    return group;
  }

  // Modern Curved Streetlights with Solid Concrete Foundation Bases & Volumetric Light Cones
  private createStreetlight(x: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, 0, -8.8);

    const concreteMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.9, roughness: 0.15 });

    // Solid concrete ground base
    const baseGeo = new THREE.BoxGeometry(0.65, 0.6, 0.65);
    const base = new THREE.Mesh(baseGeo, concreteMat);
    base.position.y = 0.3;
    group.add(base);

    // Steel mounting flange plate
    const flangeGeo = new THREE.BoxGeometry(0.45, 0.08, 0.45);
    const flange = new THREE.Mesh(flangeGeo, poleMat);
    flange.position.y = 0.64;
    group.add(flange);

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 8.8, 8);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 5.0;
    group.add(pole);

    const armGeo = new THREE.BoxGeometry(0.15, 0.15, 4.2);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0, 9.2, 2.0);
    arm.rotation.x = 0.12;
    group.add(arm);

    // Fixture Head Housing
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 1.2), poleMat);
    housing.position.set(0, 9.15, 3.8);
    group.add(housing);

    const lampGeo = new THREE.BoxGeometry(0.42, 0.06, 1.0);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fef08a' }); // Clean halogen
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(0, 9.02, 3.8);
    group.add(lamp);

    // Volumetric Streetlight Cone (Simulating humid Tokyo night air & light cone)
    const coneGeo = new THREE.ConeGeometry(3.8, 9.0, 12, 1, true);
    coneGeo.translate(0, -4.5, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.05,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.position.set(0, 9.0, 3.8);
    group.add(coneMesh);

    const spot = new THREE.PointLight('#fef08a', 0.95, 22, 1.6);
    spot.position.set(0, 8.6, 3.8);
    group.add(spot);

    return group;
  }

  // Overpass Structures & Overhead Highway Destination Gantries with Solid Foundations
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
    const foundationMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.9,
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

    // Support Pillars
    const pillarGeo = new THREE.CylinderGeometry(0.9, 1.1, 9.5, 12);
    const pillarLeft = new THREE.Mesh(pillarGeo, concreteMat);
    pillarLeft.position.set(0, 4.0, -11.8);
    const pillarRight = new THREE.Mesh(pillarGeo, concreteMat);
    pillarRight.position.set(0, 4.0, 11.8);
    group.add(pillarLeft, pillarRight);

    // Solid concrete footing pedestals anchored to ground
    const footingGeo = new THREE.BoxGeometry(2.8, 1.6, 2.8);
    const footingLeft = new THREE.Mesh(footingGeo, foundationMat);
    footingLeft.position.set(0, 0.8, -11.8);
    const footingRight = new THREE.Mesh(footingGeo, foundationMat);
    footingRight.position.set(0, 0.8, 11.8);
    group.add(footingLeft, footingRight);

    // Safety Railings
    const railGeo = new THREE.BoxGeometry(8, 0.9, 0.2);
    const railTopL = new THREE.Mesh(railGeo, steelMat);
    railTopL.position.set(0, 9.7, -16.5);
    const railTopR = new THREE.Mesh(railGeo, steelMat);
    railTopR.position.set(0, 9.7, 16.5);
    group.add(railTopL, railTopR);

    // Overhead Japanese Expressway Destination Signboards with Canvas Textures
    const signTexL = this.createExpresswaySignTexture('首都高速 C1', 'SHUTOKO EXP', 'C1', '#047857');
    const signMatL = new THREE.MeshBasicMaterial({ map: signTexL });
    const signL = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.0), signMatL);
    signL.position.set(-4.02, 7.8, -3.5);
    signL.rotation.y = -Math.PI / 2;
    group.add(signL);

    const signTexR = this.createExpresswaySignTexture('湾岸線 / 峠', 'WANGAN / TOUGE', 'B', '#1d4ed8');
    const signMatR = new THREE.MeshBasicMaterial({ map: signTexR });
    const signR = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.0), signMatR);
    signR.position.set(-4.02, 7.8, 3.5);
    signR.rotation.y = -Math.PI / 2;
    group.add(signR);

    // Authentic Expressway Electronic Overhead LED Information Sign (Clean rectangular matrix box, no floating ring)
    const matrixBoxGeo = new THREE.BoxGeometry(0.35, 1.4, 2.8);
    const matrixBox = new THREE.Mesh(matrixBoxGeo, steelMat);
    matrixBox.position.set(-4.03, 8.4, 0);
    group.add(matrixBox);

    const matrixScreenMat = new THREE.MeshBasicMaterial({ color: '#090d16' });
    const matrixScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), matrixScreenMat);
    matrixScreen.position.set(-4.21, 8.4, 0);
    matrixScreen.rotation.y = -Math.PI / 2;
    group.add(matrixScreen);

    // LED illuminated "80" limit indicator (Crisp rectangular LED badge)
    const ledBadgeMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    const ledBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), ledBadgeMat);
    ledBadge.position.set(-4.22, 8.4, 0);
    ledBadge.rotation.y = -Math.PI / 2;
    group.add(ledBadge);

    // Amber Caution Light
    const cautionLight = new THREE.PointLight('#f59e0b', 0.5, 14);
    cautionLight.position.set(0, 7.0, 0);
    group.add(cautionLight);

    return group;
  }

  // Passing Roadside Details with Solid Concrete Ground Footings, Arcade Complexes & Touge Forest Trees
  private buildRoadsideDetails() {
    const markerMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const greenMat = new THREE.MeshBasicMaterial({ color: '#10b981' });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });

    for (let x = -40; x < 600; x += 45) {
      const postGroup = new THREE.Group();
      postGroup.position.set(x, 0, 8.8);

      // Solid concrete footing block meeting ground/curb
      const footing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), concreteMat);
      footing.position.y = 0.15;
      postGroup.add(footing);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), markerMat);
      post.position.y = 0.7;
      postGroup.add(post);

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.35), greenMat);
      plate.position.set(0, 1.2, 0);
      postGroup.add(plate);

      this.roadsidePropsGroup.add(postGroup);
    }

    // Roadside Lush Touge Mountain Trees (Image 2 style)
    for (let x = -60; x < 650; x += 22) {
      // Left tree line behind guardrail
      const treeL = this.createTougeTree(x + (Math.random() - 0.5) * 6, -14 - Math.random() * 8);
      this.roadsidePropsGroup.add(treeL);

      // Right tree line
      const treeR = this.createTougeTree(x + (Math.random() - 0.5) * 6, 14 + Math.random() * 8);
      this.roadsidePropsGroup.add(treeR);
    }

    // Iconic Japanese Arcade & Commercial Complexes ("GAME PANIC" & "SEGA TOKYO" - Image 1 style)
    const arcade1 = this.createGamePanicArcade(85, 24);
    const arcade2 = this.createGamePanicArcade(260, -25);
    const arcade3 = this.createGamePanicArcade(460, 24);
    this.roadsidePropsGroup.add(arcade1, arcade2, arcade3);
  }

  // Japanese Arcade Storefront Building ("GAME PANIC" & Katakana Crane Game - Image 1)
  private createGamePanicArcade(x: number, z: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const isLeftSide = z < 0;
    const facingZ = isLeftSide ? 1 : -1;

    const buildingMat = new THREE.MeshStandardMaterial({
      color: '#181f33',
      roughness: 0.7,
      metalness: 0.25,
    });
    const foundationMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.95,
    });

    // Solid base plinth
    const base = new THREE.Mesh(new THREE.BoxGeometry(26, 2, 18), foundationMat);
    base.position.y = 1.0;
    group.add(base);

    // Multi-level Arcade Building Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(24, 22, 16), buildingMat);
    body.position.y = 12;
    group.add(body);

    // Warm glowing ground-level glass storefront entrance
    const entranceMat = new THREE.MeshBasicMaterial({ color: '#fef08a' }); // Golden yellow interior light
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.5), entranceMat);
    glass.position.set(0, 3.25, (8.05) * facingZ);
    if (!isLeftSide) glass.rotation.y = Math.PI;
    group.add(glass);

    // "GAME PANIC" Red Marquee Canopy
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 2.5), canopyMat);
    canopy.position.set(0, 5.8, (9.1) * facingZ);
    group.add(canopy);

    // Illuminated GAME PANIC Sign
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const sCtx = signCanvas.getContext('2d')!;
    sCtx.fillStyle = '#dc2626';
    sCtx.fillRect(0, 0, 512, 128);
    sCtx.fillStyle = '#ffffff';
    sCtx.font = '900 48px sans-serif';
    sCtx.textAlign = 'center';
    sCtx.fillText('GAME PANIC', 256, 82);
    const signTex = new THREE.CanvasTexture(signCanvas);
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 1.0),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signMesh.position.set(0, 5.8, (10.36) * facingZ);
    if (!isLeftSide) signMesh.rotation.y = Math.PI;
    group.add(signMesh);

    // Vertical Katakana Signboard "クレーンゲーム" (Crane Game / UFO Catcher)
    const craneCanvas = document.createElement('canvas');
    craneCanvas.width = 128;
    craneCanvas.height = 512;
    const cCtx = craneCanvas.getContext('2d')!;
    cCtx.fillStyle = '#fef3c7'; // Cream background
    cCtx.fillRect(0, 0, 128, 512);
    cCtx.fillStyle = '#b91c1c'; // Red Japanese Katakana text
    cCtx.font = 'bold 50px "Hiragino Kaku Gothic Pro", sans-serif';
    cCtx.textAlign = 'center';
    const katakana = ['ク', 'レ', '｜', 'ン', 'ゲ', '｜', 'ム'];
    katakana.forEach((k, i) => {
      cCtx.fillText(k, 64, 62 + i * 65);
    });
    const craneTex = new THREE.CanvasTexture(craneCanvas);
    const craneSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 11),
      new THREE.MeshBasicMaterial({ map: craneTex })
    );
    craneSign.position.set(8.5, 12, (8.08) * facingZ);
    if (!isLeftSide) craneSign.rotation.y = Math.PI;
    group.add(craneSign);

    // Lit upper facade windows & star badges
    const starMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    for (let sy of [9, 14, 19]) {
      const star = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), starMat);
      star.position.set(-7, sy, (8.08) * facingZ);
      if (!isLeftSide) star.rotation.y = Math.PI;
      group.add(star);
    }

    // Japanese Vending Machine beside arcade entrance
    const vend = this.createJapaneseVendingMachine();
    vend.position.set(-8.5, 0, (9.0) * facingZ);
    if (!isLeftSide) vend.rotation.y = Math.PI;
    group.add(vend);

    return group;
  }

  // Japanese Beverage Vending Machine
  private createJapaneseVendingMachine(): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 1.0), bodyMat);
    body.position.y = 1.3;
    group.add(body);

    const displayMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const display = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), displayMat);
    display.position.set(0, 1.5, 0.51);
    group.add(display);

    return group;
  }

  // Roadside Touge Mountain Pine Tree
  private createTougeTree(x: number, z: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.95 });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#064e3b',
      roughness: 0.85,
      metalness: 0.05,
    });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 4.0, 6), trunkMat);
    trunk.position.y = 2.0;
    group.add(trunk);

    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(3.2 - i * 0.7, 3.4, 7),
        foliageMat
      );
      cone.position.y = 3.6 + i * 2.0;
      group.add(cone);
    }

    return group;
  }

  // Distant Tokyo Skyline with Iconic Landmarks (Tokyo Tower, Bridge Towers, Neon Kanji Billboards)
  private buildTokyoSkyline() {
    const buildingMatDark = new THREE.MeshStandardMaterial({
      color: '#0e1424',
      roughness: 0.85,
      metalness: 0.2,
    });

    const foundationMat = new THREE.MeshStandardMaterial({
      color: '#111726',
      roughness: 0.95,
      metalness: 0.1,
    });

    const windowMatCyan = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const windowMatAmber = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const windowMatMagenta = new THREE.MeshBasicMaterial({ color: '#f472b6' });
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

    // 1. Distant Iconic Tokyo Tower Lattice Monument (Illuminated in warm orange/white)
    const towerGroup = new THREE.Group();
    towerGroup.position.set(180, 0, -110);

    const towerOrangeMat = new THREE.MeshBasicMaterial({ color: '#ff4d00' });
    const towerWhiteMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

    // Lower 4-leg lattice arch
    const legGeo = new THREE.CylinderGeometry(0.5, 1.4, 45, 6);
    const legFL = new THREE.Mesh(legGeo, towerOrangeMat);
    legFL.position.set(-10, 22.5, -10);
    legFL.rotation.z = -0.16;
    const legFR = new THREE.Mesh(legGeo, towerOrangeMat);
    legFR.position.set(10, 22.5, -10);
    legFR.rotation.z = 0.16;
    const legBL = new THREE.Mesh(legGeo, towerOrangeMat);
    legBL.position.set(-10, 22.5, 10);
    legBL.rotation.z = -0.16;
    const legBR = new THREE.Mesh(legGeo, towerOrangeMat);
    legBR.position.set(10, 22.5, 10);
    legBR.rotation.z = 0.16;
    towerGroup.add(legFL, legFR, legBL, legBR);

    // Main Observatory Deck
    const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(16, 6, 16), towerWhiteMat);
    mainDeck.position.set(0, 48, 0);
    towerGroup.add(mainDeck);

    // Mid tower section
    const midSection = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 6, 45, 8), towerOrangeMat);
    midSection.position.set(0, 72, 0);
    towerGroup.add(midSection);

    // Top Special Observatory Deck
    const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 3.5, 5, 12), towerWhiteMat);
    topDeck.position.set(0, 96, 0);
    towerGroup.add(topDeck);

    // Tower Spire / Antenna
    const towerSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.8, 38, 8), towerOrangeMat);
    towerSpire.position.set(0, 116, 0);
    towerGroup.add(towerSpire);

    const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), beaconMat);
    towerBeacon.position.set(0, 136, 0);
    towerGroup.add(towerBeacon);

    this.sceneryGroup.add(towerGroup);

    // 2. Distant Rainbow Bridge Suspension Tower
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(-80, 0, -125);
    const bridgeTowerMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.3, metalness: 0.6 });
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 110, 3.5), bridgeTowerMat);
    p1.position.set(-14, 55, 0);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 110, 3.5), bridgeTowerMat);
    p2.position.set(14, 55, 0);
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(32, 3.5, 3), bridgeTowerMat);
    cross1.position.set(0, 45, 0);
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(32, 3.5, 3), bridgeTowerMat);
    cross2.position.set(0, 85, 0);
    const cross3 = new THREE.Mesh(new THREE.BoxGeometry(32, 3.5, 3), bridgeTowerMat);
    cross3.position.set(0, 108, 0);
    bridgeGroup.add(p1, p2, cross1, cross2, cross3);
    this.sceneryGroup.add(bridgeGroup);

    // 3. Midground & Background Commercial High-Rise Towers
    for (let i = 0; i < 48; i++) {
      const bWidth = 14 + Math.random() * 26;
      const bHeight = 50 + Math.random() * 95;
      const bDepth = 18 + Math.random() * 30;

      const buildingGroup = new THREE.Group();
      const bX = (i - 12) * 20;
      const bZ = -48 - Math.random() * 55;
      buildingGroup.position.set(bX, 0, bZ);

      // Primary stepped ground foundation plinth extending into ground
      const subBaseGeo = new THREE.BoxGeometry(bWidth + 8, 4, bDepth + 8);
      const subBaseMesh = new THREE.Mesh(subBaseGeo, foundationMat);
      subBaseMesh.position.set(0, 1.0, 0);
      buildingGroup.add(subBaseMesh);

      const baseGeo = new THREE.BoxGeometry(bWidth + 4, 12, bDepth + 4);
      const baseMesh = new THREE.Mesh(baseGeo, foundationMat);
      baseMesh.position.set(0, 5, 0);
      buildingGroup.add(baseMesh);

      // Tower body
      const towerMesh = new THREE.Mesh(
        new THREE.BoxGeometry(bWidth, bHeight, bDepth),
        buildingMatDark
      );
      towerMesh.position.set(0, bHeight / 2 + 8, 0);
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
          const wY = 8 + r * 6.5;
          const wZ = bDepth / 2 + 0.08;

          winMesh.position.set(wX, wY, wZ);
          buildingGroup.add(winMesh);
        }
      }

      // Rooftop Antennas with Micro Red Beacon
      if (Math.random() < 0.6) {
        const spireHeight = 10 + Math.random() * 18;
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.3, spireHeight, 6),
          buildingMatDark
        );
        spire.position.set(0, bHeight + 8 + spireHeight / 2, 0);
        buildingGroup.add(spire);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), beaconMat);
        beacon.position.set(0, bHeight + 8 + spireHeight, 0);
        buildingGroup.add(beacon);
      }

      // Neon Rooftop Signs / Authentic Japanese Commercial Billboards
      if (Math.random() < 0.45) {
        const billboardGeo = new THREE.PlaneGeometry(bWidth * 0.7, 5.5);
        const neonColor =
          i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#f43f5e' : '#a855f7';
        const billboardMat = new THREE.MeshStandardMaterial({
          color: neonColor,
          emissive: neonColor,
          emissiveIntensity: 0.75,
        });

        const billboard = new THREE.Mesh(billboardGeo, billboardMat);
        billboard.position.set(0, bHeight + 9.5, bDepth / 2 + 0.15);
        buildingGroup.add(billboard);

        // Under-billboard support frame
        const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.9 });
        const frame1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.5, 0.2), frameMat);
        frame1.position.set(-bWidth * 0.3, bHeight + 7.5, bDepth / 2 + 0.1);
        const frame2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.5, 0.2), frameMat);
        frame2.position.set(bWidth * 0.3, bHeight + 7.5, bDepth / 2 + 0.1);
        buildingGroup.add(frame1, frame2);
      }

      this.sceneryGroup.add(buildingGroup);
    }
  }

  // Japanese Aluminum License Plate Generator with Canvas Texture
  private createJapaneseLicensePlate(
    prefecture: string,
    classCode: string,
    kana: string,
    numberStr: string
  ): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    // Reflective white aluminum plate with embossed border
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 128);

    // Green border line
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 116);

    // Header: Prefecture + Vehicle Class Number
    ctx.fillStyle = '#166534';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${prefecture} ${classCode}`, 128, 36);

    // Hiragana stamp (Left)
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(kana, 38, 96);

    // Vehicle Registration ID (Large Center/Right)
    ctx.font = '900 46px monospace, sans-serif';
    ctx.fillText(numberStr, 144, 98);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.35,
      metalness: 0.4,
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.44), mat);
    return plate;
  }

  // Japanese Overhead Highway Gantry Destination Sign Texture
  private createExpresswaySignTexture(
    jpText: string,
    enText: string,
    routeCode: string,
    bgColor: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 200;
    const ctx = canvas.getContext('2d')!;

    // Outer white rim
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 200);

    // Inner green/blue background
    ctx.fillStyle = bgColor;
    ctx.fillRect(8, 8, 496, 184);

    // Route Badge Pill (e.g., C1 / B)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(24, 24, 80, 54, 8);
    ctx.fill();
    ctx.fillStyle = bgColor;
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(routeCode, 64, 62);

    // Japanese Destination Text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px "Hiragino Kaku Gothic Pro", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(jpText, 120, 64);

    // English Subtitle
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(enText, 120, 115);

    // Arrow indicator
    ctx.fillStyle = '#fde047'; // High-vis yellow arrow
    ctx.beginPath();
    ctx.moveTo(430, 95);
    ctx.lineTo(465, 95);
    ctx.lineTo(465, 80);
    ctx.lineTo(490, 105);
    ctx.lineTo(465, 130);
    ctx.lineTo(465, 115);
    ctx.lineTo(430, 115);
    ctx.closePath();
    ctx.fill();

    return new THREE.CanvasTexture(canvas);
  }

  // Realistic Headlight Ground Illumination Pool Texture (Images 1 & 2)
  private createHeadlightGroundProjectionTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createRadialGradient(180, 256, 10, 256, 256, 240);
    grad.addColorStop(0, 'rgba(240, 249, 255, 0.95)'); // Pure brilliant white-cyan core
    grad.addColorStop(0.25, 'rgba(224, 242, 254, 0.7)');
    grad.addColorStop(0.55, 'rgba(186, 230, 253, 0.35)');
    grad.addColorStop(0.85, 'rgba(56, 189, 248, 0.1)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  // Japanese Road Surface Speed Stencil ("80" / "100" Painted Road Numbers)
  private createRoadSpeedStencilTexture(speedNum: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;

    // Transparent background
    ctx.clearRect(0, 0, 256, 160);

    // Weathered White Paint Stencil
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 110px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '8px';
    ctx.fillText(speedNum, 128, 80);

    // Distressed pavement edges
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 40; i++) {
      const rx = Math.random() * 256;
      const ry = Math.random() * 160;
      const r = Math.random() * 3 + 1;
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.fill();
    }

    return new THREE.CanvasTexture(canvas);
  }

  // Build High-Detail 3D Player Car with Sharp Body Panel Shading & Defined Lighting per Car
  private buildPlayerCar() {
    this.playerCarGroup.clear();
    this.playerWheels = [];
    this.playerFrontWheels = [];
    this.rotorMaterials = [];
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

    // NFS Carbon Livery & Accent Materials
    const heroBlueMat = new THREE.MeshStandardMaterial({
      color: '#1d4ed8', // Iconic Hero Cobalt Blue
      roughness: 0.25,
      metalness: 0.72,
    });
    const bladeRedMat = new THREE.MeshStandardMaterial({
      color: '#dc2626', // Darius Crimson Red Blade
      roughness: 0.28,
      metalness: 0.65,
    });
    const muscleStripeMat = new THREE.MeshStandardMaterial({
      color: '#0a0a0a', // Matte Black Racing Stripe
      roughness: 0.85,
      metalness: 0.1,
    });
    const carbonWeaveMat = new THREE.MeshStandardMaterial({
      color: '#090d16',
      roughness: 0.35,
      metalness: 0.85,
    });

    const carId = this.carSpecs.id;
    const isM3Gtr = carId === 'm3-gtr-hero';
    const isDarius = carId === 'audi-lemans-darius';
    const isMuscle = carId === 'challenger-muscle';
    const isSupra = carId === 'supra-twin-turbo';
    const isEvo = carId === 'evo-phantom';
    const isGtr = carId === 'phantom-turbo';
    const isRotary = carId === 'apex-rotary';
    const isVtec = carId === 'kanjo-vtec';

    // 1. Aerodynamic Lower Chassis & Widebody Fenders
    const chassisWidth = isDarius ? 2.12 : (isGtr || isM3Gtr || isMuscle) ? 2.08 : isSupra ? 2.02 : isEvo ? 1.98 : isRotary ? 1.92 : 1.84;
    const chassisLength = isDarius ? 4.56 : isMuscle ? 4.62 : (isM3Gtr || isGtr || isSupra) ? 4.5 : isEvo ? 4.38 : 4.1;
    const chassisGeo = new THREE.BoxGeometry(chassisLength, 0.58, chassisWidth);
    const chassis = new THREE.Mesh(chassisGeo, bodyMat);
    chassis.position.y = 0.52;
    this.playerCarGroup.add(chassis);

    // Door cutline seams & panel relief
    const seamL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.02), panelGapMat);
    seamL.position.set(0.4, 0.54, -chassisWidth / 2 - 0.01);
    const seamR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.02), panelGapMat);
    seamR.position.set(0.4, 0.54, chassisWidth / 2 + 0.01);
    this.playerCarGroup.add(seamL, seamR);

    // Front Splitter / Air Dam
    const splitterGeo = new THREE.BoxGeometry(0.65, 0.08, chassisWidth + 0.1);
    const splitter = new THREE.Mesh(splitterGeo, carbonTrimMat);
    splitter.position.set(chassisLength / 2 - 0.05, 0.22, 0);
    this.playerCarGroup.add(splitter);

    // Front Intercooler in Bumper Intake Grille
    const intercoolerMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.95,
      roughness: 0.3,
    });
    const intercoolerWidth = isM3Gtr || isDarius || isSupra || isGtr || isEvo ? 1.35 : isRotary ? 1.0 : 0.85;
    const intercooler = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, intercoolerWidth), intercoolerMat);
    intercooler.position.set(chassisLength / 2 - 0.08, 0.38, 0);
    this.playerCarGroup.add(intercooler);

    // Rear Aero Diffuser with Vertical Fins
    const diffuserGeo = new THREE.BoxGeometry(0.6, 0.12, chassisWidth - 0.1);
    const diffuser = new THREE.Mesh(diffuserGeo, carbonTrimMat);
    diffuser.position.set(-chassisLength / 2 + 0.05, 0.26, 0);
    this.playerCarGroup.add(diffuser);

    for (let finZ of [-0.6, -0.2, 0.2, 0.6]) {
      if (Math.abs(finZ) < chassisWidth / 2 - 0.15) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.04), carbonTrimMat);
        fin.position.set(-chassisLength / 2 + 0.05, 0.22, finZ);
        this.playerCarGroup.add(fin);
      }
    }

    // Side Skirts
    const skirtGeo = new THREE.BoxGeometry(2.9, 0.1, 0.12);
    const skirtL = new THREE.Mesh(skirtGeo, carbonTrimMat);
    skirtL.position.set(0, 0.25, -chassisWidth / 2 - 0.05);
    const skirtR = new THREE.Mesh(skirtGeo, carbonTrimMat);
    skirtR.position.set(0, 0.25, chassisWidth / 2 + 0.05);
    this.playerCarGroup.add(skirtL, skirtR);

    // 2. Custom Cabin, Facia, Spoilers & Decals per Model
    const frontX = chassisLength / 2 + 0.01;
    const rearX = -chassisLength / 2 - 0.01;

    if (isM3Gtr) {
      // =========================================================
      // --- BMW M3 GTR E46 (Need for Speed Hero Machine) ---
      // =========================================================
      // Coupe Greenhouse Cabin
      const cabinGeo = new THREE.BoxGeometry(2.4, 0.58, 1.66);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.25, 0.98, 0);
      this.playerCarGroup.add(cabin);

      // Lightweight Carbon Fiber Roof Panel
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 1.54), carbonWeaveMat);
      roof.position.set(-0.25, 1.28, 0);
      this.playerCarGroup.add(roof);

      // Sloping fastback rear window
      const slope = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.44, 1.58), tintedGlassMat);
      slope.position.set(-1.22, 0.82, 0);
      slope.rotation.z = 0.35;
      this.playerCarGroup.add(slope);

      // Iconic Royal Blue Hood Racing Stripes
      const hoodStripeL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.22), heroBlueMat);
      hoodStripeL.position.set(frontX - 1.0, 0.82, -0.25);
      const hoodStripeR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.22), heroBlueMat);
      hoodStripeR.position.set(frontX - 1.0, 0.82, 0.25);
      this.playerCarGroup.add(hoodStripeL, hoodStripeR);

      // Sweeping Blue Side Slash Vinyl on Doors & Rear Fenders
      const sideSlashL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.03), heroBlueMat);
      sideSlashL.position.set(-0.2, 0.62, -chassisWidth / 2 - 0.02);
      sideSlashL.rotation.y = 0.04;
      const sideSlashR = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.03), heroBlueMat);
      sideSlashR.position.set(-0.2, 0.62, chassisWidth / 2 + 0.02);
      sideSlashR.rotation.y = -0.04;
      this.playerCarGroup.add(sideSlashL, sideSlashR);

      // Vented Bonnet with Dual Heat Extraction Louvers
      const ventL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.28), carbonTrimMat);
      ventL.position.set(frontX - 0.95, 0.83, -0.44);
      const ventR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.28), carbonTrimMat);
      ventR.position.set(frontX - 0.95, 0.83, 0.44);
      this.playerCarGroup.add(ventL, ventR);

      // Flared Box Touring Fenders on all 4 corners
      const flareGeo = new THREE.BoxGeometry(1.2, 0.44, 0.16);
      const fFL = new THREE.Mesh(flareGeo, bodyMat);
      fFL.position.set(1.4, 0.54, -chassisWidth / 2 - 0.04);
      const fFR = new THREE.Mesh(flareGeo, bodyMat);
      fFR.position.set(1.4, 0.54, chassisWidth / 2 + 0.04);
      const fRL = new THREE.Mesh(flareGeo, bodyMat);
      fRL.position.set(-1.4, 0.54, -chassisWidth / 2 - 0.04);
      const fRR = new THREE.Mesh(flareGeo, bodyMat);
      fRR.position.set(-1.4, 0.54, chassisWidth / 2 + 0.04);
      this.playerCarGroup.add(fFL, fFR, fRL, fRR);

      // Massive Dual-Plane Carbon GT Racing Wing
      const wingTop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 1.96), carbonWeaveMat);
      wingTop.position.set(-2.14, 1.42, 0);
      wingTop.rotation.z = -0.08;
      this.playerCarGroup.add(wingTop);

      const wingStanchionL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.08), carbonTrimMat);
      wingStanchionL.position.set(-2.08, 1.2, -0.78);
      const wingStanchionR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.08), carbonTrimMat);
      wingStanchionR.position.set(-2.08, 1.2, 0.78);
      this.playerCarGroup.add(wingStanchionL, wingStanchionR);

      // Carbon Wing Endplates
      const endL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.04), carbonTrimMat);
      endL.position.set(-2.14, 1.42, -1.0);
      const endR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.04), carbonTrimMat);
      endR.position.set(-2.14, 1.42, 1.0);
      this.playerCarGroup.add(endL, endR);

      // Dual Side-Exit Exhausts (Right Flank under door - Signature M3 GTR layout!)
      const sidePipeGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.25, 8).rotateX(Math.PI / 2);
      const sp1 = new THREE.Mesh(sidePipeGeo, carbonTrimMat);
      sp1.position.set(0.65, 0.22, chassisWidth / 2 + 0.07);
      const sp2 = new THREE.Mesh(sidePipeGeo, carbonTrimMat);
      sp2.position.set(0.85, 0.22, chassisWidth / 2 + 0.07);
      this.playerCarGroup.add(sp1, sp2);

      // Angel-Eye Twin Halo Xenon Projector Headlights
      const haloMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
      for (const sideZ of [-0.64, 0.64]) {
        for (let h = 0; h < 2; h++) {
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(0.06, 0.016, 8, 14).rotateY(Math.PI / 2),
            haloMat
          );
          halo.position.set(frontX + 0.02, 0.58, sideZ + (h - 0.5) * 0.16);
          this.playerCarGroup.add(halo);
          this.playerHeadlights.push(halo as unknown as THREE.Mesh);
        }
      }

      // License Plates: "PALMONT 01 M3 GTR"
      const plateF = this.createJapaneseLicensePlate('PALMONT', '01', 'ね', 'M3 GTR');
      plateF.position.set(frontX + 0.02, 0.36, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('PALMONT', '01', 'ね', 'M3 GTR');
      plateR.position.set(rearX - 0.02, 0.52, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

    } else if (isDarius) {
      // =========================================================
      // --- AUDI LE MANS QUATTRO (Darius - Stacked Deck Boss) ---
      // =========================================================
      // Low-Slung Exotic Greenhouse Cabin
      const cabinGeo = new THREE.BoxGeometry(2.35, 0.48, 1.62);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.35, 0.92, 0);
      this.playerCarGroup.add(cabin);

      // Swept Aerodynamic Fastback Engine Cover with Glass Louvers
      const engineDeck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 1.54), tintedGlassMat);
      engineDeck.position.set(-1.35, 0.78, 0);
      engineDeck.rotation.z = 0.28;
      this.playerCarGroup.add(engineDeck);

      // Signature Crimson Red Carbon Sideblade Panels
      const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.54, 0.04), bladeRedMat);
      bladeL.position.set(-0.55, 0.72, -chassisWidth / 2 - 0.02);
      const bladeR = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.54, 0.04), bladeRedMat);
      bladeR.position.set(-0.55, 0.72, chassisWidth / 2 + 0.02);
      this.playerCarGroup.add(bladeL, bladeR);

      // Red Brake Calipers & Carbon Side Intake Ducts
      const ductL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.05), carbonTrimMat);
      ductL.position.set(0.1, 0.65, -chassisWidth / 2 - 0.03);
      const ductR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.05), carbonTrimMat);
      ductR.position.set(0.1, 0.65, chassisWidth / 2 + 0.03);
      this.playerCarGroup.add(ductL, ductR);

      // Sleek Integrated Carbon Ducktail Spoiler
      const rearAero = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 1.86), carbonWeaveMat);
      rearAero.position.set(-2.2, 0.88, 0);
      this.playerCarGroup.add(rearAero);

      // Swept Horizontal LED Matrix Headlights
      const ledMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
      for (const sideZ of [-0.68, 0.68]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.42), ledMat);
        strip.position.set(frontX, 0.54, sideZ);
        this.playerCarGroup.add(strip);
        this.playerHeadlights.push(strip);
      }

      // Dual High-Mounted Central Oval Exhausts
      const pipeL = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.35, 10).rotateZ(Math.PI / 2),
        carbonTrimMat
      );
      pipeL.position.set(-2.28, 0.54, -0.22);
      const pipeR = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.35, 10).rotateZ(Math.PI / 2),
        carbonTrimMat
      );
      pipeR.position.set(-2.28, 0.54, 0.22);
      this.playerCarGroup.add(pipeL, pipeR);

      // License Plates: "STACKED DECK - DARIUS"
      const plateF = this.createJapaneseLicensePlate('SILVERTON', '01', 'ね', 'DARIUS');
      plateF.position.set(frontX + 0.02, 0.34, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('SILVERTON', '01', 'ね', 'DARIUS');
      plateR.position.set(rearX - 0.02, 0.46, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

    } else if (isMuscle) {
      // =========================================================
      // --- DODGE CHALLENGER SRT8 (21st Street Crew - Angie) ---
      // =========================================================
      // Boxy, Muscular American Muscle Cabin with Thick C-Pillar
      const cabinGeo = new THREE.BoxGeometry(2.55, 0.62, 1.74);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.25, 1.02, 0);
      this.playerCarGroup.add(cabin);

      // Wide C-Pillars
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.12), bodyMat);
      pillarL.position.set(-1.18, 0.95, -chassisWidth / 2 + 0.04);
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.12), bodyMat);
      pillarR.position.set(-1.18, 0.95, chassisWidth / 2 - 0.04);
      this.playerCarGroup.add(pillarL, pillarR);

      // Dual Matte Black Racing Stripes running Nose-to-Tail
      const stripeL = new THREE.Mesh(new THREE.BoxGeometry(chassisLength * 0.92, 0.02, 0.26), muscleStripeMat);
      stripeL.position.set(0, 0.83, -0.32);
      const stripeR = new THREE.Mesh(new THREE.BoxGeometry(chassisLength * 0.92, 0.02, 0.26), muscleStripeMat);
      stripeR.position.set(0, 0.83, 0.32);
      this.playerCarGroup.add(stripeL, stripeR);

      // Dual Ram-Air Hood Shaker Scoops
      const scoopL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.28), carbonTrimMat);
      scoopL.position.set(frontX - 1.1, 0.86, -0.36);
      const scoopR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.28), carbonTrimMat);
      scoopR.position.set(frontX - 1.1, 0.86, 0.36);
      this.playerCarGroup.add(scoopL, scoopR);

      // Quad Circular Headlights inset into dark front grille
      const roundHeadMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
      for (const sideZ of [-0.68, 0.68]) {
        for (let h = 0; h < 2; h++) {
          const roundH = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12).rotateZ(Math.PI / 2),
            roundHeadMat
          );
          roundH.position.set(frontX + 0.01, 0.56, sideZ + (h - 0.5) * 0.22);
          this.playerCarGroup.add(roundH);
          this.playerHeadlights.push(roundH);
        }
      }

      // Matte Black Rear Decklid Ducktail Lip Spoiler
      const ducktail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 1.84), muscleStripeMat);
      ducktail.position.set(-2.24, 0.86, 0);
      ducktail.rotation.z = -0.15;
      this.playerCarGroup.add(ducktail);

      // Dual Chrome Rectangular Exhaust Cannons
      const pipeL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.18), carbonTrimMat);
      pipeL.position.set(-2.3, 0.26, -0.62);
      const pipeR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.18), carbonTrimMat);
      pipeR.position.set(-2.3, 0.26, 0.62);
      this.playerCarGroup.add(pipeL, pipeR);

      // License Plates: "21ST ST - ANGIE"
      const plateF = this.createJapaneseLicensePlate('KEMPTON', '21', 'ね', 'ANGIE');
      plateF.position.set(frontX + 0.02, 0.34, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('KEMPTON', '21', 'ね', 'ANGIE');
      plateR.position.set(rearX - 0.02, 0.52, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

    } else if (isSupra) {
      // ==========================================
      // --- SHINIGAMI MK4 SUPRA (Image 1 Style) ---
      // ==========================================
      const cabinGeo = new THREE.BoxGeometry(2.45, 0.56, 1.64);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.25, 0.96, 0);
      this.playerCarGroup.add(cabin);

      // Fastback sloping rear window hatch
      const slopeGeo = new THREE.BoxGeometry(1.35, 0.48, 1.58);
      const slope = new THREE.Mesh(slopeGeo, tintedGlassMat);
      slope.position.set(-1.25, 0.82, 0);
      slope.rotation.z = 0.38;
      this.playerCarGroup.add(slope);

      // Curved wide rear haunches
      const haunchGeo = new THREE.BoxGeometry(1.2, 0.44, 0.18);
      const hL = new THREE.Mesh(haunchGeo, bodyMat);
      hL.position.set(-1.35, 0.56, -chassisWidth / 2 - 0.04);
      const hR = new THREE.Mesh(haunchGeo, bodyMat);
      hR.position.set(-1.35, 0.56, chassisWidth / 2 + 0.04);
      this.playerCarGroup.add(hL, hR);

      // Iconic Curved Hoop MK4 Rear Wing Spoiler
      const hoopTopGeo = new THREE.BoxGeometry(0.55, 0.08, 1.92);
      const hoopTop = new THREE.Mesh(hoopTopGeo, bodyMat);
      hoopTop.position.set(-2.12, 1.36, 0);
      hoopTop.rotation.z = -0.08;
      this.playerCarGroup.add(hoopTop);

      const pillarGeo = new THREE.BoxGeometry(0.12, 0.45, 0.1);
      const pL = new THREE.Mesh(pillarGeo, bodyMat);
      pL.position.set(-2.08, 1.15, -0.88);
      const pR = new THREE.Mesh(pillarGeo, bodyMat);
      pR.position.set(-2.08, 1.15, 0.88);
      this.playerCarGroup.add(pL, pR);

      // Triple Halo Circular Headlights (Image 1 style)
      const haloMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
      for (const sideZ of [-0.68, 0.68]) {
        for (let h = 0; h < 3; h++) {
          const haloGeo = new THREE.TorusGeometry(0.055, 0.016, 8, 16);
          haloGeo.rotateY(Math.PI / 2);
          const halo = new THREE.Mesh(haloGeo, haloMat);
          const hOffsetZ = (h - 1) * 0.12;
          halo.position.set(frontX + 0.02, 0.58, sideZ + hOffsetZ);
          this.playerCarGroup.add(halo);
          this.playerHeadlights.push(halo as unknown as THREE.Mesh);
        }
      }

      // Windshield Japanese Inspection / Parking Decal (Image 1)
      const decalMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), decalMat);
      decal.position.set(0.92, 0.94, -0.58);
      decal.rotation.y = Math.PI / 2;
      this.playerCarGroup.add(decal);

      // Japanese License Plates: "広島 908 ね SUPRA" (Image 1)
      const plateF = this.createJapaneseLicensePlate('広島', '908', 'ね', 'SUPRA');
      plateF.position.set(frontX + 0.02, 0.36, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('広島', '908', 'ね', 'SUPRA');
      plateR.position.set(rearX - 0.02, 0.52, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

      // Quad Chrome Tailpipe Tips
      const pipeGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.38, 8).rotateZ(Math.PI / 2);
      const pipe1 = new THREE.Mesh(pipeGeo, carbonTrimMat);
      pipe1.position.set(-2.28, 0.26, 0.58);
      const pipe2 = new THREE.Mesh(pipeGeo, carbonTrimMat);
      pipe2.position.set(-2.28, 0.26, 0.74);
      this.playerCarGroup.add(pipe1, pipe2);

    } else if (isEvo) {
      // ===============================================
      // --- TOUGE MONSTER EVO V (Image 2 Style) ---
      // ===============================================
      const cabinGeo = new THREE.BoxGeometry(2.55, 0.64, 1.68);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.2, 1.02, 0);
      this.playerCarGroup.add(cabin);

      // Boxy touring car flared widebody fenders
      const flareGeo = new THREE.BoxGeometry(1.25, 0.44, 0.16);
      const fFL = new THREE.Mesh(flareGeo, bodyMat);
      fFL.position.set(1.35, 0.54, -chassisWidth / 2 - 0.03);
      const fFR = new THREE.Mesh(flareGeo, bodyMat);
      fFR.position.set(1.35, 0.54, chassisWidth / 2 + 0.03);
      const fRL = new THREE.Mesh(flareGeo, bodyMat);
      fRL.position.set(-1.35, 0.54, -chassisWidth / 2 - 0.03);
      const fRR = new THREE.Mesh(flareGeo, bodyMat);
      fRR.position.set(-1.35, 0.54, chassisWidth / 2 + 0.03);
      this.playerCarGroup.add(fFL, fFR, fRL, fRR);

      // Vented Hood with Center Cooling Louvers & NACA Scoop
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.38), carbonTrimMat);
      scoop.position.set(0.9, 0.84, 0);
      this.playerCarGroup.add(scoop);

      // Large Bumper Rally Fog Lamps (Image 2 style)
      const fogMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fef08a',
        emissiveIntensity: 0.98,
      });
      const fogGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14).rotateZ(Math.PI / 2);
      const fogL = new THREE.Mesh(fogGeo, fogMat);
      fogL.position.set(frontX + 0.02, 0.42, -0.42);
      const fogR = new THREE.Mesh(fogGeo, fogMat);
      fogR.position.set(frontX + 0.02, 0.42, 0.42);
      this.playerCarGroup.add(fogL, fogR);
      this.playerHeadlights.push(fogL, fogR);

      // Multi-tier High Rally Rear Wing with Gurney Flap
      const rallyWingGeo = new THREE.BoxGeometry(0.55, 0.09, 1.9);
      const rallyWing = new THREE.Mesh(rallyWingGeo, bodyMat);
      rallyWing.position.set(-2.08, 1.38, 0);
      rallyWing.rotation.z = -0.12;
      this.playerCarGroup.add(rallyWing);

      const wingStanchionGeo = new THREE.BoxGeometry(0.1, 0.45, 0.08);
      const stL = new THREE.Mesh(wingStanchionGeo, carbonTrimMat);
      stL.position.set(-2.02, 1.18, -0.76);
      const stR = new THREE.Mesh(wingStanchionGeo, carbonTrimMat);
      stR.position.set(-2.02, 1.18, 0.76);
      this.playerCarGroup.add(stL, stR);

      // Japanese License Plates: "群馬 58 ね 76-07" (Image 2)
      const plateF = this.createJapaneseLicensePlate('群馬', '58', 'ね', '76-07');
      plateF.position.set(frontX + 0.02, 0.34, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('群馬', '58', 'ね', '76-07');
      plateR.position.set(rearX - 0.02, 0.54, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

      // Windshield Touge Parking Sticker "7607700" (Image 2)
      const sticker = new THREE.Mesh(
        new THREE.PlaneGeometry(0.12, 0.12),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' })
      );
      sticker.position.set(0.96, 0.98, 0.58);
      sticker.rotation.y = Math.PI / 2;
      this.playerCarGroup.add(sticker);

      // Angled Rally Exhaust Cannon
      const pipeGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.42, 8).rotateZ(Math.PI / 2);
      const pipe = new THREE.Mesh(pipeGeo, carbonTrimMat);
      pipe.position.set(-2.26, 0.28, 0.62);
      pipe.rotation.y = 0.12;
      this.playerCarGroup.add(pipe);

    } else if (isRotary) {
      // --- ROTARY COUPE (FD3S / RX-7): Sleek, pop-up headlight sports coupe ---
      const cabinGeo = new THREE.BoxGeometry(2.3, 0.52, 1.58);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.3, 0.94, 0);
      this.playerCarGroup.add(cabin);

      // Sleek fastback teardrop curved rear hatch
      const slopeGeo = new THREE.BoxGeometry(1.3, 0.44, 1.52);
      const slope = new THREE.Mesh(slopeGeo, tintedGlassMat);
      slope.position.set(-1.25, 0.80, 0);
      slope.rotation.z = 0.36;
      this.playerCarGroup.add(slope);

      // Pop-up Headlight Pods on Hood with shutlines
      const popupGeo = new THREE.BoxGeometry(0.42, 0.12, 0.44);
      const popL = new THREE.Mesh(popupGeo, bodyMat);
      popL.position.set(1.68, 0.81, -0.58);
      const popR = new THREE.Mesh(popupGeo, bodyMat);
      popR.position.set(1.68, 0.81, 0.58);
      this.playerCarGroup.add(popL, popR);

      // Low-profile ducktail / curved rear lip spoiler
      const lipGeo = new THREE.BoxGeometry(0.35, 0.1, 1.72);
      const lip = new THREE.Mesh(lipGeo, bodyMat);
      lip.position.set(-2.15, 0.84, 0);
      this.playerCarGroup.add(lip);

      // Japanese License Plates: "多摩 300 ね 13-08"
      const plateF = this.createJapaneseLicensePlate('多摩', '300', 'ね', '13-08');
      plateF.position.set(frontX + 0.02, 0.34, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('多摩', '300', 'ね', '13-08');
      plateR.position.set(rearX - 0.02, 0.50, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

      // Dual polished rotary exhaust tips
      const pipeGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.35, 8).rotateZ(Math.PI / 2);
      const pipeL = new THREE.Mesh(pipeGeo, carbonTrimMat);
      pipeL.position.set(-2.24, 0.28, -0.55);
      const pipeR = new THREE.Mesh(pipeGeo, carbonTrimMat);
      pipeR.position.set(-2.24, 0.28, 0.55);
      this.playerCarGroup.add(pipeL, pipeR);

    } else if (isVtec) {
      // --- VTEC HATCHBACK (EK9 Civic Type-R): Compact 3-door hot hatch ---
      const cabinGeo = new THREE.BoxGeometry(2.5, 0.65, 1.62);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.35, 1.02, 0);
      this.playerCarGroup.add(cabin);

      // Upright hatchback tailgate
      const hatchBackGeo = new THREE.BoxGeometry(0.18, 0.58, 1.58);
      const hatchBack = new THREE.Mesh(hatchBackGeo, tintedGlassMat);
      hatchBack.position.set(-1.62, 0.98, 0);
      this.playerCarGroup.add(hatchBack);

      // High-mounted Type-R carbon roof wing spoiler over rear hatch
      const wingGeo = new THREE.BoxGeometry(0.48, 0.08, 1.68);
      const wing = new THREE.Mesh(wingGeo, carbonTrimMat);
      wing.position.set(-1.95, 1.38, 0);
      wing.rotation.z = -0.12;
      this.playerCarGroup.add(wing);

      // Japanese License Plates: "なにわ 500 ね 58-00"
      const plateF = this.createJapaneseLicensePlate('なにわ', '500', 'ね', '58-00');
      plateF.position.set(frontX + 0.02, 0.34, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('なにわ', '500', 'ね', '58-00');
      plateR.position.set(rearX - 0.02, 0.52, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

      // Single angled Spoon / N1 stainless steel cannon exhaust
      const pipeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8).rotateZ(Math.PI / 2);
      const pipe = new THREE.Mesh(pipeGeo, carbonTrimMat);
      pipe.position.set(-2.08, 0.28, 0.6);
      pipe.rotation.y = 0.15;
      this.playerCarGroup.add(pipe);

    } else {
      // --- TURBO MUSCLE COUPE (R34 Midnight Phantom GT-R): Widebody RB26 monster ---
      const cabinGeo = new THREE.BoxGeometry(2.5, 0.6, 1.76);
      const cabin = new THREE.Mesh(cabinGeo, tintedGlassMat);
      cabin.position.set(-0.25, 1.0, 0);
      this.playerCarGroup.add(cabin);

      // Muscular box fender flares
      const flareGeo = new THREE.BoxGeometry(1.2, 0.42, 0.14);
      const flareFL = new THREE.Mesh(flareGeo, bodyMat);
      flareFL.position.set(1.4, 0.55, -1.04);
      const flareFR = new THREE.Mesh(flareGeo, bodyMat);
      flareFR.position.set(1.4, 0.55, 1.04);
      const flareRL = new THREE.Mesh(flareGeo, bodyMat);
      flareRL.position.set(-1.4, 0.55, -1.04);
      const flareRR = new THREE.Mesh(flareGeo, bodyMat);
      flareRR.position.set(-1.4, 0.55, 1.04);
      this.playerCarGroup.add(flareFL, flareFR, flareRL, flareRR);

      // Dual hood vents / heat extractors
      const ventL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.26), carbonTrimMat);
      ventL.position.set(0.9, 0.82, -0.48);
      const ventR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.26), carbonTrimMat);
      ventR.position.set(0.9, 0.82, 0.48);
      this.playerCarGroup.add(ventL, ventR);

      // Tall adjustable GT Wing with carbon aerofoil and vertical endplates
      const gtWingGeo = new THREE.BoxGeometry(0.58, 0.08, 1.98);
      const gtWing = new THREE.Mesh(gtWingGeo, carbonTrimMat);
      gtWing.position.set(-2.08, 1.34, 0);
      gtWing.rotation.z = -0.1;
      this.playerCarGroup.add(gtWing);

      const endplateGeo = new THREE.BoxGeometry(0.48, 0.28, 0.05);
      const endL = new THREE.Mesh(endplateGeo, carbonTrimMat);
      endL.position.set(-2.08, 1.34, -1.0);
      const endR = new THREE.Mesh(endplateGeo, carbonTrimMat);
      endR.position.set(-2.08, 1.34, 1.0);
      this.playerCarGroup.add(endL, endR);

      // Japanese License Plates: "品川 330 ね 34-99"
      const plateF = this.createJapaneseLicensePlate('品川', '330', 'ね', '34-99');
      plateF.position.set(frontX + 0.02, 0.34, 0);
      plateF.rotation.y = Math.PI / 2;
      const plateR = this.createJapaneseLicensePlate('品川', '330', 'ね', '34-99');
      plateR.position.set(rearX - 0.02, 0.54, 0);
      plateR.rotation.y = -Math.PI / 2;
      this.playerCarGroup.add(plateF, plateR);

      // Titanium 4-inch single exhaust cannon with burnt tip
      const pipeGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.42, 8).rotateZ(Math.PI / 2);
      const pipe = new THREE.Mesh(pipeGeo, carbonTrimMat);
      pipe.position.set(-2.28, 0.28, 0.65);
      this.playerCarGroup.add(pipe);
    }

    // 3. Projector Xenon Headlights & Authentic Taillights (Calibrated crisp intensity)
    const headMat = new THREE.MeshStandardMaterial({
      color: '#f0f9ff',
      emissive: '#bae6fd',
      emissiveIntensity: 0.95,
      roughness: 0.1,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#ff1e42',
      emissive: '#dc2626',
      emissiveIntensity: 0.88,
      roughness: 0.2,
    });

    // Standard Headlight glass fixtures (if not already handled by halo/fog)
    if (isRotary) {
      // Pop-up headlight front glass pods
      const headGeo = new THREE.BoxGeometry(0.1, 0.14, 0.38);
      const headL = new THREE.Mesh(headGeo, headMat);
      headL.position.set(1.9, 0.81, -0.58);
      const headR = new THREE.Mesh(headGeo, headMat);
      headR.position.set(1.9, 0.81, 0.58);
      this.playerCarGroup.add(headL, headR);
      this.playerHeadlights.push(headL, headR);
    } else if (!isSupra && !isEvo) {
      const headGeo = new THREE.BoxGeometry(0.12, 0.18, 0.42);
      const headL = new THREE.Mesh(headGeo, headMat);
      headL.position.set(frontX, 0.56, -chassisWidth * 0.35);
      const headR = new THREE.Mesh(headGeo, headMat);
      headR.position.set(frontX, 0.56, chassisWidth * 0.35);
      this.playerCarGroup.add(headL, headR);
      this.playerHeadlights.push(headL, headR);
    }

    // Forward Projecting Headlight SpotLight Beams (Tightly focused cone with crisp falloff edge)
    const headlightBeamL = new THREE.SpotLight('#e0f2fe', 1.4, 75, Math.PI / 9.5, 0.22);
    headlightBeamL.position.set(frontX, 0.56, -chassisWidth * 0.35);
    headlightBeamL.target.position.set(frontX + 35, 0.0, -chassisWidth * 0.35);
    this.playerCarGroup.add(headlightBeamL);
    this.playerCarGroup.add(headlightBeamL.target);
    this.playerHeadlightBeams.push(headlightBeamL);

    const headlightBeamR = new THREE.SpotLight('#e0f2fe', 1.4, 75, Math.PI / 9.5, 0.22);
    headlightBeamR.position.set(frontX, 0.56, chassisWidth * 0.35);
    headlightBeamR.target.position.set(frontX + 35, 0.0, chassisWidth * 0.35);
    this.playerCarGroup.add(headlightBeamR);
    this.playerCarGroup.add(headlightBeamR.target);
    this.playerHeadlightBeams.push(headlightBeamR);

    // Rear Taillights per model
    if (isGtr || isSupra) {
      // Iconic GT-R & Supra Quad Round Taillights
      const quadGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14).rotateZ(Math.PI / 2);
      const t1 = new THREE.Mesh(quadGeo, tailMat);
      t1.position.set(rearX, 0.62, -0.76);
      const t2 = new THREE.Mesh(quadGeo, tailMat);
      t2.position.set(rearX, 0.62, -0.48);
      const t3 = new THREE.Mesh(quadGeo, tailMat);
      t3.position.set(rearX, 0.62, 0.48);
      const t4 = new THREE.Mesh(quadGeo, tailMat);
      t4.position.set(rearX, 0.62, 0.76);
      this.playerCarGroup.add(t1, t2, t3, t4);
      this.playerTaillights.push(t1, t2, t3, t4);
    } else if (isRotary) {
      // Continuous full-width smoked horizontal taillight bar
      const barGeo = new THREE.BoxGeometry(0.1, 0.14, 1.6);
      const bar = new THREE.Mesh(barGeo, tailMat);
      bar.position.set(rearX, 0.60, 0);
      this.playerCarGroup.add(bar);
      this.playerTaillights.push(bar);
    } else {
      // Dual cluster lights for Evo / Civic
      const tailGeo = new THREE.BoxGeometry(0.12, 0.24, 0.38);
      const tailL = new THREE.Mesh(tailGeo, tailMat);
      tailL.position.set(rearX, 0.64, -0.62);
      const tailR = new THREE.Mesh(tailGeo, tailMat);
      tailR.position.set(rearX, 0.64, 0.62);
      this.playerCarGroup.add(tailL, tailR);
      this.playerTaillights.push(tailL, tailR);
    }

    // 4. Ground Illumination & Drop Shadows (Images 1 & 2)
    // 4A. Contact Underbody Drop Shadow (Dark ambient occlusion shadow beneath tires/chassis)
    const dropShadowGeo = new THREE.PlaneGeometry(chassisLength + 0.6, chassisWidth + 0.4);
    const dropShadowMat = new THREE.MeshBasicMaterial({
      color: '#020617',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const dropShadowMesh = new THREE.Mesh(dropShadowGeo, dropShadowMat);
    dropShadowMesh.rotation.x = -Math.PI / 2;
    dropShadowMesh.position.set(0, 0.025, 0);
    this.playerCarGroup.add(dropShadowMesh);

    // 4B. Realistic Headlight Ground Illumination Pool (Projected forward onto tarmac)
    const groundBeamTex = this.createHeadlightGroundProjectionTexture();
    const groundBeamGeo = new THREE.PlaneGeometry(24.0, 7.8);
    const groundBeamMat = new THREE.MeshBasicMaterial({
      map: groundBeamTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const groundBeamMesh = new THREE.Mesh(groundBeamGeo, groundBeamMat);
    groundBeamMesh.rotation.x = -Math.PI / 2;
    groundBeamMesh.position.set(frontX + 11.5, 0.038, 0);
    this.playerCarGroup.add(groundBeamMesh);

    // 4C. Anime Specular Reflection Streak Lines (Cel-Shaded Gloss Effect)
    const animeSpecularMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.65,
    });
    // Hood Center Highlight Line
    const hoodHighlight = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 0.04), animeSpecularMat);
    hoodHighlight.position.set(frontX - 1.1, 0.84, 0);
    // Shoulder Crease Line Left & Right
    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.02, 0.03), animeSpecularMat);
    shoulderL.position.set(0, 0.78, -chassisWidth / 2 - 0.01);
    const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.02, 0.03), animeSpecularMat);
    shoulderR.position.set(0, 0.78, chassisWidth / 2 + 0.01);
    this.playerCarGroup.add(hoodHighlight, shoulderL, shoulderR);

    // 4D. NFS Carbon Neon Underglow: Ground illuminating point light + soft ground bloom
    const underglowHex = this.carSpecs.underglowColor || this.carSpecs.accentColor || '#00f0ff';
    this.playerUnderglowLight = new THREE.PointLight(underglowHex, 1.8, 6.5, 1.8);
    this.playerUnderglowLight.position.set(0, 0.12, 0);
    this.playerCarGroup.add(this.playerUnderglowLight);

    // Defined Underglow Neon Tube Line
    const tubeMat = new THREE.MeshBasicMaterial({ color: underglowHex });
    const tubeGeo = new THREE.BoxGeometry(2.8, 0.04, 0.04);
    const tubeL = new THREE.Mesh(tubeGeo, tubeMat);
    tubeL.position.set(0, 0.16, -chassisWidth / 2 + 0.02);
    const tubeR = new THREE.Mesh(tubeGeo, tubeMat);
    tubeR.position.set(0, 0.16, chassisWidth / 2 - 0.02);
    this.playerCarGroup.add(tubeL, tubeR);

    // Subtle Ground Reflection Disc (Tightly bound underneath car body)
    const underglowGeo = new THREE.PlaneGeometry(chassisLength * 0.9, chassisWidth * 1.2);
    const underglowMat = new THREE.MeshBasicMaterial({
      color: underglowHex,
      transparent: true,
      opacity: 0.42,
    });
    this.playerUnderglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
    this.playerUnderglowMesh.rotation.x = -Math.PI / 2;
    this.playerUnderglowMesh.position.set(0, 0.03, 0);
    this.playerCarGroup.add(this.playerUnderglowMesh);

    // 5. Four 3D Wheels with Stepped Lip Rims, Camber & Calipers
    const wheelOffsetZ = chassisWidth / 2;
    const wheelPositions = [
      { x: chassisLength * 0.32, y: 0.35, z: -wheelOffsetZ, isFront: true },
      { x: chassisLength * 0.32, y: 0.35, z: wheelOffsetZ, isFront: true },
      { x: -chassisLength * 0.32, y: 0.35, z: -wheelOffsetZ, isFront: false },
      { x: -chassisLength * 0.32, y: 0.35, z: wheelOffsetZ, isFront: false },
    ];

    for (const pos of wheelPositions) {
      const wheelGroup = this.createDetailedWheel(pos.z > 0);
      wheelGroup.position.set(pos.x, pos.y, pos.z);
      this.playerCarGroup.add(wheelGroup);
      this.playerWheels.push(wheelGroup);
      if (pos.isFront) {
        this.playerFrontWheels.push(wheelGroup);
      }
    }

    // 6. Dual-Layer Fiery Exhaust Tailpipe Flame
    let flameX = rearX - 0.45;
    let flameZ = 0.62;
    let flameRotY = 0;

    if (isM3Gtr) {
      // M3 GTR side-exit exhaust flame spitting outward from right door!
      flameX = 0.75;
      flameZ = chassisWidth / 2 + 0.35;
      flameRotY = Math.PI / 2;
    } else if (isDarius) {
      flameX = rearX - 0.45;
      flameZ = 0;
    } else if (isRotary) {
      flameX = rearX - 0.45;
      flameZ = 0.55;
    }

    this.playerExhaustFlame = new THREE.Group();
    this.playerExhaustFlame.position.set(flameX, 0.28, flameZ);
    this.playerExhaustFlame.rotation.y = flameRotY;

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
    this.flameLight.position.set(flameX, 0.35, flameZ);
    this.playerCarGroup.add(this.flameLight);

    // Initial Position
    this.playerZ = this.lanePositions[this.currentLaneIndex];
    this.playerCarGroup.position.set(this.playerX, 0, this.playerZ);
  }

  // Create High-Detail 3D Wheel with Rubber Tire, Deep Dish Rim & Caliper
  private createDetailedWheel(isRightSide: boolean): THREE.Group {
    const group = new THREE.Group();

    const carId = this.carSpecs.id;
    const isVtec = carId === 'kanjo-vtec';
    const isEvo = carId === 'evo-phantom';

    const tireMat = new THREE.MeshStandardMaterial({
      color: '#0f141f',
      roughness: 0.9,
      metalness: 0.1,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: this.carSpecs.rimColor,
      roughness: 0.22,
      metalness: 0.92,
    });
    const caliperColor = isEvo ? '#ef4444' : carId === 'phantom-turbo' ? '#f59e0b' : '#ef4444';
    const caliperMat = new THREE.MeshStandardMaterial({
      color: caliperColor,
      roughness: 0.3,
      metalness: 0.6,
    });
    const rotorMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.95,
      roughness: 0.2,
      emissive: '#ff4500',
      emissiveIntensity: 0,
    });
    this.rotorMaterials.push(rotorMat);

    const tireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.28, 16);
    tireGeo.rotateX(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    group.add(tire);

    const rimBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.29, 14).rotateX(Math.PI / 2),
      rimMat
    );
    group.add(rimBarrel);

    // Deep Dish Stepped Outer Lip
    const lipMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.04, 14).rotateX(Math.PI / 2),
      rimMat
    );
    lipMesh.position.z = isRightSide ? 0.14 : -0.14;
    group.add(lipMesh);

    // Spokes (5-spoke for VTEC, 6-spoke for Turbo/Rotary/Evo/Supra)
    const spokeCount = isVtec ? 5 : 6;
    const spokeGeo = new THREE.BoxGeometry(0.045, 0.24, 0.04);
    for (let i = 0; i < spokeCount; i++) {
      const angle = (i * Math.PI * 2) / spokeCount;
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

  // Controls API & Modes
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

  public setGearDirect(targetGear: number) {
    if (this.isCrashed) return;
    if (targetGear >= 1 && targetGear <= 6 && targetGear !== this.gear) {
      const isDownshift = targetGear < this.gear;
      this.gear = targetGear;
      sound.playGearShift();
      if (isDownshift) {
        sound.playExhaustBackfire();
        this.triggerExhaustFlame(150);
      } else {
        this.triggerExhaustFlame(120);
        if (this.carSpecs.hasTurbo && this.boostPsi > 4.0) {
          sound.playBlowOffValveFlutter(this.boostPsi);
        }
      }
    }
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
  }

  public cycleCameraMode(): CameraMode {
    const modes: CameraMode[] = ['touge', 'rear', 'hood', 'cinematic'];
    const currentIndex = modes.indexOf(this.cameraMode);
    const nextMode = modes[(currentIndex + 1) % modes.length];
    this.cameraMode = nextMode;
    return nextMode;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setTransmissionMode(mode: TransmissionMode) {
    this.transmissionMode = mode;
  }

  public toggleTransmissionMode(): TransmissionMode {
    this.transmissionMode = this.transmissionMode === 'manual' ? 'auto' : 'manual';
    return this.transmissionMode;
  }

  public getTransmissionMode(): TransmissionMode {
    return this.transmissionMode;
  }

  public setActiveKeys(keys: string[]) {
    this.activeKeys = keys;
  }

  public triggerExhaustFlame(durationMs = 120) {
    this.isFlameActive = true;
    this.flameTimer = durationMs;
    if (this.playerExhaustFlame) this.playerExhaustFlame.visible = true;
    if (this.flameLight) this.flameLight.intensity = 2.5;
  }

  // Dynamic Multi-Angle Camera with Speed FOV Warping, Acceleration Squat & Horizon Tracking
  private updateCamera(delta: number) {
    const speedRatio = Math.min(1.2, this.playerSpeed / 80);
    const accelSquat = this.throttleInput * 0.35 - this.brakeInput * 0.45;

    let targetFov = 52 + speedRatio * 18;
    let targetCamX = 0;
    let targetCamY = 0;
    let targetCamZ = 0;
    let lookAtX = 0;
    let lookAtY = 1.0;
    let lookAtZ = 0;

    switch (this.cameraMode) {
      case 'rear':
        // Direct high-speed chase camera centered right behind the rear wing
        targetFov = 50 + speedRatio * 20;
        targetCamX = this.playerX - 7.8 - speedRatio * 2.2;
        targetCamY = 2.8 + speedRatio * 0.3 - accelSquat * 0.25;
        targetCamZ = this.playerZ;
        lookAtX = this.playerX + 26 + speedRatio * 12;
        lookAtY = 1.1;
        lookAtZ = this.playerZ;
        break;

      case 'hood':
        // Hood / cockpit high-speed action POV
        targetFov = 65 + speedRatio * 22;
        targetCamX = this.playerX + 0.6;
        targetCamY = 1.32 - accelSquat * 0.12;
        targetCamZ = this.playerZ;
        lookAtX = this.playerX + 35 + speedRatio * 15;
        lookAtY = 1.05;
        lookAtZ = this.playerZ;
        break;

      case 'cinematic':
        // Wide sweeping trackside anime angle
        targetFov = 46 + speedRatio * 12;
        targetCamX = this.playerX - 14.5;
        targetCamY = 8.2;
        targetCamZ = 16.2 + this.playerZ * 0.3;
        lookAtX = this.playerX + 14 + speedRatio * 6;
        lookAtY = 1.0;
        lookAtZ = this.playerZ * 0.6;
        break;

      case 'touge':
      default:
        // Low-slung dynamic 3/4 Touge chase angle with lateral offset (Images 1 & 2)
        targetFov = 50 + speedRatio * 18;
        targetCamX = this.playerX - 10.2 - speedRatio * 1.6;
        targetCamY = 6.4 + speedRatio * 0.4 - accelSquat * 0.2;
        targetCamZ = 12.6 + this.playerZ * 0.22;
        lookAtX = this.playerX + 17 + speedRatio * 8;
        lookAtY = 1.0;
        lookAtZ = this.playerZ * 0.5;
        break;
    }

    // Dynamic FOV speed-warp
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, delta * 4.5);
    this.camera.updateProjectionMatrix();

    // Smooth camera damping
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, delta * 8.0);
    this.camera.position.y = THREE.MathUtils.lerp(
      this.camera.position.y,
      targetCamY + (Math.random() - 0.5) * this.cameraShake,
      delta * 8.0
    );
    this.camera.position.z = THREE.MathUtils.lerp(
      this.camera.position.z,
      targetCamZ + (Math.random() - 0.5) * this.cameraShake,
      delta * 8.0
    );

    // Lookahead point leads the player along their trajectory
    this.camera.lookAt(lookAtX, lookAtY, lookAtZ);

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
    this.updateDriftParticles(delta);
    this.updateSprayParticles(delta);
    this.updateLightning(delta);
    this.updateCamera(delta);

    // Render with Bloom Post-Processing
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  // Transmission Physics, Engine Simulation & Auto Shift Logic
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

    // Automatic Transmission Logic
    if (this.autoShiftCooldown > 0) {
      this.autoShiftCooldown -= delta;
    }

    if (this.transmissionMode === 'auto' && this.autoShiftCooldown <= 0) {
      // Upshift when reaching 88% of redline under acceleration
      if (this.rpm >= redline * 0.88 && this.gear < 6 && this.throttleInput > 0.35) {
        this.shiftUp();
        this.autoShiftCooldown = 0.65;
      }
      // Downshift when RPM drops too low or when kickdown throttle applied
      else if (this.rpm < 2400 && this.gear > 1 && this.playerSpeed > 4.0) {
        this.shiftDown();
        this.autoShiftCooldown = 0.65;
      }
      // Reset to 1st gear at dead stop
      else if (this.playerSpeed < 1.5 && this.gear > 1) {
        this.gear = 1;
      }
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

    // Smooth Lane Switching & Realistic Body Roll
    const targetZ = this.lanePositions[this.targetLaneIndex];
    this.playerZ = THREE.MathUtils.lerp(this.playerZ, targetZ, delta * 7.5);
    this.currentLaneIndex = this.targetLaneIndex;

    const laneDiff = targetZ - this.playerZ;
    this.playerCarGroup.position.set(this.playerX, 0, this.playerZ);
    this.playerCarGroup.rotation.y = THREE.MathUtils.degToRad(laneDiff * -2.5);
    this.playerCarGroup.rotation.z = THREE.MathUtils.degToRad(laneDiff * 3.5);

    // Calculate Realtime Lateral G-Force
    const targetLateralG = laneDiff * (this.playerSpeed / 20.0);
    this.lateralG = THREE.MathUtils.lerp(this.lateralG, targetLateralG, delta * 6.0);

    // Steer Front Wheels based on lane change
    const steerAngle = THREE.MathUtils.degToRad(laneDiff * -8.0);
    for (const fw of this.playerFrontWheels) {
      fw.rotation.y = steerAngle;
    }

    // Manga Drift Smoke Particles Trigger on hard steering or braking at speed
    const isDrifting = Math.abs(laneDiff) > 0.3 && this.playerSpeed > 14;
    const isHardBraking = this.brakeInput > 0.4 && this.playerSpeed > 14;
    if (isDrifting || isHardBraking) {
      this.spawnDriftParticle(this.playerX - 1.2, this.playerZ - 0.75, laneDiff);
      this.spawnDriftParticle(this.playerX - 1.2, this.playerZ + 0.75, laneDiff);
    }

    // NFS Carbon Wet Asphalt Rear Tire Mist Spray
    if (this.playerSpeed > 13) {
      this.spawnSprayParticle(this.playerX - 1.8, this.playerZ - 0.75);
      this.spawnSprayParticle(this.playerX - 1.8, this.playerZ + 0.75);
    }

    // Spin Player Wheels
    const wheelRot = (this.playerSpeed * delta) / wheelRadius;
    for (const w of this.playerWheels) {
      w.rotation.z -= wheelRot;
    }

    // Brake Disc Rotor Heat Glow
    const targetRotorGlow = this.brakeInput > 0.15 && this.playerSpeed > 8 ? Math.min(1.2, this.brakeInput * 1.6) : 0;
    for (const rotorMat of this.rotorMaterials) {
      rotorMat.emissiveIntensity = THREE.MathUtils.lerp(rotorMat.emissiveIntensity, targetRotorGlow, delta * 4.0);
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
      cameraMode: this.cameraMode,
      transmissionMode: this.transmissionMode,
      lateralG: Math.round(this.lateralG * 100) / 100,
      activeKeys: this.activeKeys,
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
      cameraMode: this.cameraMode,
      transmissionMode: this.transmissionMode,
      lateralG: 0,
      activeKeys: this.activeKeys,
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

    // Carbon Canyon Cliff Segments
    const canyonLength = 700;
    for (const canyon of this.canyonSegments) {
      if (canyon.position.x < this.playerX - canyonLength) {
        canyon.position.x += canyonLength * 2;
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

  // Manga Drift Smoke Puff Spawner
  private spawnDriftParticle(x: number, z: number, lateralBias: number) {
    if (this.driftParticles.length > 48) return;

    const size = 0.3 + Math.random() * 0.25;
    const geo = new THREE.SphereGeometry(size, 6, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.5,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.2, 0.25 + Math.random() * 0.2, z);
    this.driftParticlesGroup.add(mesh);

    this.driftParticles.push({
      mesh,
      vx: -this.playerSpeed * 0.35 - (2 + Math.random() * 3),
      vy: 0.6 + Math.random() * 0.7,
      vz: (Math.random() - 0.5) * 1.2 + lateralBias * 1.5,
      scale: 1.0,
      maxScale: 2.6 + Math.random() * 1.0,
      life: 0,
      maxLife: 0.55 + Math.random() * 0.35,
    });
  }

  // Drift Smoke Simulation Loop
  private updateDriftParticles(delta: number) {
    for (let i = this.driftParticles.length - 1; i >= 0; i--) {
      const p = this.driftParticles[i];
      p.life += delta;

      if (p.life >= p.maxLife) {
        this.driftParticlesGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.driftParticles.splice(i, 1);
        continue;
      }

      const progress = p.life / p.maxLife;
      p.mesh.position.x += p.vx * delta;
      p.mesh.position.y += p.vy * delta;
      p.mesh.position.z += p.vz * delta;

      const currentScale = THREE.MathUtils.lerp(1.0, p.maxScale, progress);
      p.mesh.scale.set(currentScale, currentScale, currentScale);

      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.lerp(0.5, 0.0, progress);
    }
  }

  // Wet Asphalt Tire Spray Mist Spawner
  private spawnSprayParticle(x: number, z: number) {
    if (this.sprayParticles.length > 56) return;

    const size = 0.16 + Math.random() * 0.22;
    const geo = new THREE.SphereGeometry(size, 4, 4);
    const mat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.35,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.2, 0.2 + Math.random() * 0.15, z + (Math.random() - 0.5) * 0.3);
    this.sprayParticlesGroup.add(mesh);

    this.sprayParticles.push({
      mesh,
      vx: -this.playerSpeed * 0.5 - (2 + Math.random() * 3),
      vy: 0.45 + Math.random() * 0.6,
      vz: (Math.random() - 0.5) * 1.6,
      scale: 1.0,
      maxScale: 2.2 + Math.random() * 1.0,
      life: 0,
      maxLife: 0.42 + Math.random() * 0.25,
    });
  }

  // Tire Spray Mist Simulation Loop
  private updateSprayParticles(delta: number) {
    for (let i = this.sprayParticles.length - 1; i >= 0; i--) {
      const p = this.sprayParticles[i];
      p.life += delta;

      if (p.life >= p.maxLife) {
        this.sprayParticlesGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.sprayParticles.splice(i, 1);
        continue;
      }

      const progress = p.life / p.maxLife;
      p.mesh.position.x += p.vx * delta;
      p.mesh.position.y += p.vy * delta;
      p.mesh.position.z += p.vz * delta;

      const currentScale = THREE.MathUtils.lerp(1.0, p.maxScale, progress);
      p.mesh.scale.set(currentScale, currentScale, currentScale);

      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = THREE.MathUtils.lerp(0.35, 0.0, progress);
    }
  }

  // Need for Speed: Carbon Canyon Lightning Flash
  private updateLightning(delta: number) {
    if (!this.lightningLight) return;
    this.lightningTimer -= delta;

    if (this.lightningDuration > 0) {
      this.lightningDuration -= delta;
      if (this.lightningDuration <= 0) {
        this.lightningLight.intensity = 0;
      }
    } else if (this.lightningTimer <= 0) {
      this.lightningLight.intensity = 1.6 + Math.random() * 0.9;
      this.lightningDuration = 0.09 + Math.random() * 0.12;
      this.lightningTimer = 8.5 + Math.random() * 9.5;
    }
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
