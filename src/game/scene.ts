import * as THREE from "three";
import {
  createCeilingTexture,
  createCrtScreenTexture,
  createFloorTexture,
  createServerTexture,
  createSignTexture,
  createSteelDoorTexture,
  createVhsShelfTexture,
  createWallTexture,
} from "./textures";

export type ViewId = "pos" | "c1" | "c2" | "c3" | "c4" | "c5" | "c6";

export interface RoomMeta {
  id: Exclude<ViewId, "pos">;
  code: string;
  name: string;
  lane: "west" | "east";
  offsetX: number;
  camPos: [number, number, number];
  lookAt: [number, number, number];
  entitySpot: [number, number, number];
}

export const ROOMS: RoomMeta[] = [
  {
    id: "c1",
    code: "CAM 01",
    name: "Lobi Utama",
    lane: "west",
    offsetX: 24,
    camPos: [24 + 2.5, 2.65, 3.0],
    lookAt: [24 - 0.3, 1.15, -1.8],
    entitySpot: [24 - 0.45, 0, -1.0],
  },
  {
    id: "c2",
    code: "CAM 02",
    name: "Ruang Arsip",
    lane: "west",
    offsetX: 48,
    camPos: [48 - 2.4, 2.65, 3.0],
    lookAt: [48 + 0.25, 1.15, -1.8],
    entitySpot: [48 + 0.25, 0, -0.9],
  },
  {
    id: "c3",
    code: "CAM 03",
    name: "Koridor Barat",
    lane: "west",
    offsetX: 72,
    camPos: [72 + 0.85, 2.55, 3.3],
    lookAt: [72 - 0.05, 1.1, -3.2],
    entitySpot: [72 - 0.05, 0, -1.0],
  },
  {
    id: "c4",
    code: "CAM 04",
    name: "Ruang Server",
    lane: "east",
    offsetX: 96,
    camPos: [96 + 2.4, 2.65, 3.0],
    lookAt: [96 - 0.15, 1.2, -1.6],
    entitySpot: [96 - 0.2, 0, -0.7],
  },
  {
    id: "c5",
    code: "CAM 05",
    name: "Koridor Timur",
    lane: "east",
    offsetX: 120,
    camPos: [120 - 0.85, 2.55, 3.3],
    lookAt: [120 + 0.05, 1.1, -3.2],
    entitySpot: [120 + 0.05, 0, -1.0],
  },
  {
    id: "c6",
    code: "CAM 06",
    name: "Gudang Kaset",
    lane: "east",
    offsetX: 144,
    camPos: [144 - 2.4, 2.65, 2.95],
    lookAt: [144 + 0.2, 1.1, -1.6],
    entitySpot: [144 + 0.5, 0, -0.8],
  },
];

export interface SceneSnapshot {
  view: ViewId;
  zoom: boolean;
  leftLocked: boolean;
  rightLocked: boolean;
  doorCheck: boolean;
  blackout: boolean;
  westLocation: "c1" | "c2" | "c3" | "doorLeft";
  eastLocation: "c6" | "c4" | "c5" | "doorRight";
  observerCam: Exclude<ViewId, "pos"> | null;
  lureRoom: Exclude<ViewId, "pos"> | null;
  breachSide: "left" | "right" | null;
  panOffset: number;
}

export class KasetScene {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;

  private doorLeftPanel!: THREE.Mesh;
  private doorRightPanel!: THREE.Mesh;
  private leftLed!: THREE.MeshStandardMaterial;
  private rightLed!: THREE.MeshStandardMaterial;
  private deskLampLight!: THREE.PointLight;
  private leftCheckLight!: THREE.PointLight;
  private rightCheckLight!: THREE.PointLight;
  private posAmbient!: THREE.PointLight;
  private fanBlades!: THREE.Group;
  private recLedMat!: THREE.MeshStandardMaterial;
  private lureBeacon!: THREE.PointLight;
  private lureRing!: THREE.Mesh;

  private westEntity!: THREE.Group;
  private eastEntity!: THREE.Group;
  private observerEntity!: THREE.Group;

  private flickerLights: THREE.PointLight[] = [];
  private leftDoorScale = 0.16;
  private rightDoorScale = 0.16;
  private clock = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#090f0c");
    this.scene.fog = new THREE.FogExp2("#090f0c", 0.038);

    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      45
    );

    // Rich eerie ambient night-vision base so every 3D room reads clearly on mobile
    const hemi = new THREE.HemisphereLight("#9cc7b4", "#1b2420", 1.15);
    this.scene.add(hemi);

    const wallTex = createWallTexture();
    const floorTex = createFloorTexture();
    const ceilTex = createCeilingTexture();
    const steelTex = createSteelDoorTexture();
    const serverTex = createServerTexture();
    const vhsTex = createVhsShelfTexture();
    const crtTex = createCrtScreenTexture();

    const mats = {
      wall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.84, metalness: 0.08 }),
      floor: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.65, metalness: 0.16 }),
      ceil: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.9 }),
      steel: new THREE.MeshStandardMaterial({ map: steelTex, roughness: 0.42, metalness: 0.58 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: "#283230", roughness: 0.52, metalness: 0.55 }),
      wood: new THREE.MeshStandardMaterial({ color: "#543c29", roughness: 0.74, metalness: 0.06 }),
      server: new THREE.MeshStandardMaterial({
        map: serverTex,
        emissive: "#1f593b",
        emissiveMap: serverTex,
        emissiveIntensity: 0.9,
        roughness: 0.45,
      }),
      vhs: new THREE.MeshStandardMaterial({ map: vhsTex, roughness: 0.78 }),
      crt: new THREE.MeshStandardMaterial({
        map: crtTex,
        emissive: "#48f7a6",
        emissiveMap: crtTex,
        emissiveIntensity: 1.0,
        roughness: 0.2,
      }),
    };

    this.buildSecurityOffice(mats);
    this.buildCctvRooms(mats);
    this.buildEntities();
    this.buildLureBeacon();

    window.addEventListener("resize", this.onResize);
  }

  private onResize = () => {
    if (this.disposed) return;
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private buildRoomShell(
    cx: number,
    w: number,
    h: number,
    d: number,
    mats: { wall: THREE.Material; floor: THREE.Material; ceil: THREE.Material }
  ) {
    const g = new THREE.Group();
    g.position.set(cx, 0, 0);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.floor);
    floor.rotation.x = -Math.PI / 2;
    g.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.ceil);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = h;
    g.add(ceil);

    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.wall);
    back.position.set(0, h / 2, -d / 2);
    g.add(back);

    const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.wall);
    front.rotation.y = Math.PI;
    front.position.set(0, h / 2, d / 2);
    g.add(front);

    const left = new THREE.Mesh(new THREE.PlaneGeometry(d, h), mats.wall);
    left.rotation.y = Math.PI / 2;
    left.position.set(-w / 2, h / 2, 0);
    g.add(left);

    const right = new THREE.Mesh(new THREE.PlaneGeometry(d, h), mats.wall);
    right.rotation.y = -Math.PI / 2;
    right.position.set(w / 2, h / 2, 0);
    g.add(right);

    this.scene.add(g);
    return g;
  }

  private buildSecurityOffice(mats: Record<string, THREE.Material>) {
    const g = this.buildRoomShell(0, 6.2, 3.3, 6.8, {
      wall: mats.wall,
      floor: mats.floor,
      ceil: mats.ceil,
    });

    // Physically strong warm-amber + cold-green office lights (decay = 1.4 for smooth falloff)
    this.posAmbient = new THREE.PointLight("#98c9b4", 11.0, 12, 1.4);
    this.posAmbient.position.set(0, 2.95, 0.9);
    g.add(this.posAmbient);

    this.deskLampLight = new THREE.PointLight("#ffc470", 14.0, 7.5, 1.5);
    this.deskLampLight.position.set(-0.75, 1.68, -0.55);
    g.add(this.deskLampLight);

    // Desk console (centered neatly between both angled security doors!)
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.1, 1.1), mats.wood);
    deskTop.position.set(0, 0.88, -1.15);
    g.add(deskTop);

    const deskBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.86, 0.92), mats.darkMetal);
    deskBody.position.set(0, 0.43, -1.18);
    g.add(deskBody);

    // Main CRT Monitor Bank
    const crtBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.72, 0.58), mats.darkMetal);
    crtBox.position.set(0.1, 1.32, -1.32);
    g.add(crtBox);

    const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.58), mats.crt);
    crtScreen.position.set(0.1, 1.33, -1.02);
    g.add(crtScreen);

    // VHS Tape Deck under CRT
    const vhsDeck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.15, 0.48), mats.darkMetal);
    vhsDeck.position.set(0.1, 1.0, -1.08);
    g.add(vhsDeck);

    this.recLedMat = new THREE.MeshStandardMaterial({
      color: "#ff3b3b",
      emissive: "#ff2a2a",
      emissiveIntensity: 2.6,
    });
    const recLed = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), this.recLedMat);
    recLed.position.set(0.44, 1.01, -0.83);
    g.add(recLed);

    // Desk lamp (left side of desk)
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.05, 12), mats.darkMetal);
    lampBase.position.set(-0.78, 0.95, -1.15);
    g.add(lampBase);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8), mats.darkMetal);
    lampStem.position.set(-0.78, 1.2, -1.15);
    g.add(lampStem);
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.16, 12, 1, true),
      new THREE.MeshStandardMaterial({
        color: "#2b5e47",
        emissive: "#694d1d",
        side: THREE.DoubleSide,
      })
    );
    lampShade.position.set(-0.72, 1.46, -1.08);
    lampShade.rotation.z = -0.32;
    g.add(lampShade);

    // Coffee mug + VHS stack
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.05, 0.13, 12),
      new THREE.MeshStandardMaterial({ color: "#dfd5bc", roughness: 0.4 })
    );
    mug.position.set(-0.48, 0.99, -0.84);
    g.add(mug);

    for (let i = 0; i < 3; i++) {
      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.044, 0.15),
        new THREE.MeshStandardMaterial({ color: i === 2 ? "#692e2b" : "#262d30" })
      );
      tape.position.set(0.84, 0.95 + i * 0.046, -0.88);
      tape.rotation.y = (i - 1) * 0.16;
      g.add(tape);
    }

    // Back wall sign (clean, never clipped)
    const signTex = createSignTexture("POS JAGA · KASET 99", "#13211b", "#a8f7cb");
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.95, 0.38),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: "#2f855b",
        emissiveMap: signTex,
        emissiveIntensity: 0.6,
      })
    );
    sign.position.set(0, 2.28, -2.9);
    g.add(sign);

    // Ceiling fan
    this.fanBlades = new THREE.Group();
    this.fanBlades.position.set(0, 3.05, -0.2);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10), mats.darkMetal);
    this.fanBlades.add(hub);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.025, 0.18), mats.wood);
      blade.rotation.y = (i * Math.PI) / 2;
      blade.position.set(Math.cos((i * Math.PI) / 2) * 0.55, 0, Math.sin((i * Math.PI) / 2) * 0.55);
      this.fanBlades.add(blade);
    }
    g.add(this.fanBlades);

    // === LEFT & RIGHT REINFORCED SECURITY DOORS (clearly visible in portrait 390x844!) ===
    const buildDoorway = (side: "left" | "right") => {
      const sx = side === "left" ? -1.78 : 1.78;
      const rotY = side === "left" ? 0.42 : -0.42;

      const frame = new THREE.Group();
      frame.position.set(sx, 0, -2.05);
      frame.rotation.y = rotY;

      // Dark corridor recess behind doorway
      const recess = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 2.5, 1.45),
        new THREE.MeshStandardMaterial({ color: "#070b09", side: THREE.BackSide })
      );
      recess.position.set(0, 1.25, -0.72);
      frame.add(recess);

      // Steel doorframe posts
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.58, 0.22), mats.darkMetal);
      postL.position.set(-0.7, 1.29, 0);
      frame.add(postL);
      const postR = postL.clone();
      postR.position.x = 0.7;
      frame.add(postR);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.18, 0.24), mats.darkMetal);
      lintel.position.set(0, 2.54, 0);
      frame.add(lintel);

      // Sliding steel blast door panel
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.42, 0.1), mats.steel);
      panel.position.set(0, 2.48, 0.02);
      frame.add(panel);

      // Magnetic lock indicator LED above door
      const ledMat = new THREE.MeshStandardMaterial({
        color: "#45f59c",
        emissive: "#2ee085",
        emissiveIntensity: 2.2,
      });
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.09), ledMat);
      led.position.set(0, 2.66, 0.11);
      frame.add(led);

      // Door check spotlight inside recess
      const checkLight = new THREE.PointLight("#d8ffec", 2.2, 5.2, 1.4);
      checkLight.position.set(0, 2.15, -0.35);
      frame.add(checkLight);

      g.add(frame);
      if (side === "left") {
        this.doorLeftPanel = panel;
        this.leftLed = ledMat;
        this.leftCheckLight = checkLight;
      } else {
        this.doorRightPanel = panel;
        this.rightLed = ledMat;
        this.rightCheckLight = checkLight;
      }
    };

    buildDoorway("left");
    buildDoorway("right");
  }

  private buildCctvRooms(mats: Record<string, THREE.Material>) {
    for (const r of ROOMS) {
      const isHall = r.id === "c3" || r.id === "c5";
      const w = isHall ? 3.5 : 7.0;
      const d = isHall ? 9.0 : 7.4;
      const g = this.buildRoomShell(r.offsetX, w, 3.2, d, {
        wall: mats.wall,
        floor: mats.floor,
        ceil: mats.ceil,
      });

      // Physically strong CCTV night-vision lights so every room's 3D architecture pops!
      const roomLight = new THREE.PointLight(
        r.id === "c4" ? "#7cffcf" : r.id === "c2" || r.id === "c6" ? "#e5d3a3" : "#b8e6cf",
        18.0,
        14,
        1.4
      );
      roomLight.position.set(0, 2.8, -0.4);
      g.add(roomLight);
      this.flickerLights.push(roomLight);

      // Secondary rim/fill light from camera side
      const fill = new THREE.PointLight("#77b59a", 9.0, 12, 1.4);
      fill.position.set(0, 2.2, 2.4);
      g.add(fill);

      // Fluorescent fixture tube
      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.06, 0.14),
        new THREE.MeshStandardMaterial({
          color: "#f0fff8",
          emissive: "#b8f7d8",
          emissiveIntensity: 1.8,
        })
      );
      tube.position.set(0, 3.12, -0.6);
      g.add(tube);

      if (r.id === "c1") {
        // Lobi Utama: reception desk, PC, glass entrance doors, potted plant, sign
        const recDesk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.02, 0.9), mats.wood);
        recDesk.position.set(-1.3, 0.51, -1.9);
        g.add(recDesk);
        const pc = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.42), mats.darkMetal);
        pc.position.set(-1.4, 1.23, -1.9);
        g.add(pc);
        const pcGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.28), mats.crt);
        pcGlow.position.set(-1.4, 1.25, -1.68);
        g.add(pcGlow);
        const glassDoor = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, 2.35),
          new THREE.MeshStandardMaterial({
            color: "#142c34",
            emissive: "#112a33",
            roughness: 0.18,
            metalness: 0.75,
          })
        );
        glassDoor.position.set(1.35, 1.18, -3.66);
        g.add(glassDoor);
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.3, 0.44),
          new THREE.MeshStandardMaterial({
            map: createSignTexture("LOBI · GEDUNG 99"),
            emissive: "#266146",
            emissiveIntensity: 0.45,
          })
        );
        sign.position.set(-1.15, 2.32, -3.64);
        g.add(sign);
      } else if (r.id === "c2") {
        // Ruang Arsip: tall VHS shelves & filing cabinets
        for (let i = -1; i <= 1; i++) {
          const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.4, 0.55), mats.vhs);
          shelf.position.set(i * 2.1, 1.2, -2.85);
          g.add(shelf);
        }
        const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.65, 0.75), mats.steel);
        cabinet.position.set(2.4, 0.825, 0.2);
        g.add(cabinet);
      } else if (r.id === "c3") {
        // Koridor Barat
        const endDoor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.45, 0.14), mats.steel);
        endDoor.position.set(0, 1.225, -4.4);
        g.add(endDoor);
        const exitSign = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, 0.28),
          new THREE.MeshStandardMaterial({
            map: createSignTexture("POS BARAT", "#0d291a", "#78ffba"),
            emissive: "#22a860",
            emissiveIntensity: 0.95,
          })
        );
        exitSign.position.set(0, 2.68, -4.35);
        g.add(exitSign);
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.2, 0.58, 8),
          new THREE.MeshStandardMaterial({ color: "#e09f24", roughness: 0.45 })
        );
        cone.position.set(-1.1, 0.29, -1.6);
        g.add(cone);
      } else if (r.id === "c4") {
        // Ruang Server: 4 blinking server racks
        for (let i = 0; i < 4; i++) {
          const rack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.45, 0.9), mats.server);
          rack.position.set(-2.1 + i * 1.4, 1.225, -2.5);
          g.add(rack);
        }
      } else if (r.id === "c5") {
        // Koridor Timur
        const endDoor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.45, 0.14), mats.steel);
        endDoor.position.set(0, 1.225, -4.4);
        g.add(endDoor);
        const vend = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 2.05, 0.72),
          new THREE.MeshStandardMaterial({
            color: "#2b464d",
            emissive: "#256673",
            emissiveIntensity: 0.75,
          })
        );
        vend.position.set(1.18, 1.025, -1.4);
        g.add(vend);
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, 0.28),
          new THREE.MeshStandardMaterial({
            map: createSignTexture("POS TIMUR", "#0d291a", "#78ffba"),
            emissive: "#22a860",
            emissiveIntensity: 0.95,
          })
        );
        sign.position.set(0, 2.68, -4.35);
        g.add(sign);
      } else if (r.id === "c6") {
        // Gudang Kaset
        const gen = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.25, 1.1), mats.steel);
        gen.position.set(-1.7, 0.625, -2.1);
        g.add(gen);
        for (let i = 0; i < 3; i++) {
          const tv = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.52), mats.darkMetal);
          tv.position.set(1.65, 0.26 + i * 0.53, -2.15);
          tv.rotation.y = (i - 1) * 0.22;
          g.add(tv);
        }
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.2, 0.55), mats.vhs);
        shelf.position.set(0.1, 1.1, -3.1);
        g.add(shelf);
      }
    }
  }

  private buildEntities() {
    // 1) Penjaga Pita (West Stalker) — eerie analog-horror hooded trenchcoat silhouette
    const coatMat = new THREE.MeshStandardMaterial({
      color: "#0b0f0e",
      emissive: "#030706",
      roughness: 0.94,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: "#141b19",
      roughness: 0.9,
    });
    const socketMat = new THREE.MeshStandardMaterial({
      color: "#020303",
      roughness: 1.0,
    });
    const paleEye = new THREE.MeshStandardMaterial({
      color: "#f2fff9",
      emissive: "#ccffeb",
      emissiveIntensity: 3.8,
    });

    this.westEntity = new THREE.Group();
    // Tapered draped cloak/trenchcoat
    const wCoat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.44, 1.56, 12), coatMat);
    wCoat.position.y = 0.78;
    this.westEntity.add(wCoat);
    // High hunched collar / hood mantle
    const wMantle = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), collarMat);
    wMantle.scale.set(1.15, 0.62, 0.85);
    wMantle.position.set(0, 1.54, 0.02);
    this.westEntity.add(wMantle);
    // Hooded elongated head tilted slightly
    const wHood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), coatMat);
    wHood.scale.set(0.92, 1.18, 1.02);
    wHood.position.set(0, 1.84, 0.03);
    wHood.rotation.z = 0.14;
    this.westEntity.add(wHood);
    // Sunken face shadow plane + twin pinprick VHS eyes
    const wFace = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), socketMat);
    wFace.scale.set(0.85, 1.05, 0.5);
    wFace.position.set(0, 1.83, 0.18);
    this.westEntity.add(wFace);
    const wEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), paleEye);
    wEyeL.position.set(-0.062, 1.86, 0.26);
    const wEyeR = wEyeL.clone();
    wEyeR.position.x = 0.062;
    this.westEntity.add(wEyeL, wEyeR);
    // Gaunt drooping arms along coat
    const armGeo = new THREE.CylinderGeometry(0.045, 0.032, 1.15, 8);
    const wArmL = new THREE.Mesh(armGeo, coatMat);
    wArmL.position.set(-0.31, 1.0, 0.06);
    wArmL.rotation.z = 0.08;
    wArmL.rotation.x = 0.12;
    const wArmR = new THREE.Mesh(armGeo, coatMat);
    wArmR.position.set(0.31, 1.0, 0.06);
    wArmR.rotation.z = -0.08;
    wArmR.rotation.x = 0.12;
    this.westEntity.add(wArmL, wArmR);
    this.scene.add(this.westEntity);

    // 2) Bayangan Sinyal (East Stalker) — hunched crimson-static silhouette
    const signalMat = new THREE.MeshStandardMaterial({
      color: "#29181a",
      emissive: "#2e0c10",
      roughness: 0.8,
    });
    const amberEye = new THREE.MeshStandardMaterial({
      color: "#ffb057",
      emissive: "#ff5c24",
      emissiveIntensity: 3.6,
    });

    this.eastEntity = new THREE.Group();
    const eTorso = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.52, 7), signalMat);
    eTorso.position.y = 0.78;
    this.eastEntity.add(eTorso);
    const eHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 1), signalMat);
    eHead.position.set(0, 1.58, 0.12);
    this.eastEntity.add(eHead);
    const eEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 0.04), amberEye);
    eEyeL.position.set(-0.082, 1.61, 0.33);
    const eEyeR = eEyeL.clone();
    eEyeR.position.x = 0.082;
    this.eastEntity.add(eEyeL, eEyeR);
    this.scene.add(this.eastEntity);

    // 3) Pengamat Kaset 99 (Observer)
    this.observerEntity = new THREE.Group();
    const obsRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.038, 8, 24),
      new THREE.MeshStandardMaterial({
        color: "#ff5a5a",
        emissive: "#ff3030",
        emissiveIntensity: 2.2,
      })
    );
    const obsCore = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), coatMat);
    const obsEye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), paleEye);
    obsEye.position.z = 0.15;
    this.observerEntity.add(obsRing, obsCore, obsEye);
    this.observerEntity.visible = false;
    this.scene.add(this.observerEntity);
  }

  private buildLureBeacon() {
    this.lureBeacon = new THREE.PointLight("#ffd25e", 0, 9, 1.4);
    this.scene.add(this.lureBeacon);

    this.lureRing = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.38, 24),
      new THREE.MeshBasicMaterial({
        color: "#ffd970",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.lureRing.rotation.x = -Math.PI / 2;
    this.lureRing.visible = false;
    this.scene.add(this.lureRing);
  }

  public update(dt: number, snap: SceneSnapshot) {
    if (this.disposed) return;
    this.clock += dt;

    this.fanBlades.rotation.y += dt * (snap.blackout ? 0.35 : 2.1);
    this.recLedMat.emissiveIntensity = Math.sin(this.clock * 4.2) > 0 ? 2.6 : 0.35;

    // Smooth industrial roller-shutter security doors (retract cleanly under lintel!)
    const targetLeftScale = snap.leftLocked && !snap.blackout ? 1.0 : 0.14;
    const targetRightScale = snap.rightLocked && !snap.blackout ? 1.0 : 0.14;
    this.leftDoorScale += (targetLeftScale - this.leftDoorScale) * Math.min(1, dt * 11);
    this.rightDoorScale += (targetRightScale - this.rightDoorScale) * Math.min(1, dt * 11);
    this.doorLeftPanel.scale.y = this.leftDoorScale;
    this.doorLeftPanel.position.y = 2.45 - (2.42 * this.leftDoorScale) / 2;
    this.doorRightPanel.scale.y = this.rightDoorScale;
    this.doorRightPanel.position.y = 2.45 - (2.42 * this.rightDoorScale) / 2;

    if (snap.blackout) {
      this.leftLed.color.set("#222");
      this.leftLed.emissive.set("#000");
      this.rightLed.color.set("#222");
      this.rightLed.emissive.set("#000");
    } else {
      this.leftLed.color.set(snap.leftLocked ? "#ff4a4a" : "#45f59c");
      this.leftLed.emissive.set(snap.leftLocked ? "#ff2626" : "#28d67b");
      this.rightLed.color.set(snap.rightLocked ? "#ff4a4a" : "#45f59c");
      this.rightLed.emissive.set(snap.rightLocked ? "#ff2626" : "#28d67b");
    }

    this.posAmbient.intensity = snap.blackout ? 1.2 : 11.0;
    this.deskLampLight.intensity = snap.blackout
      ? 1.4 + Math.abs(Math.sin(this.clock * 9)) * 1.5
      : 14.0 + Math.sin(this.clock * 14) * 0.45;
    const checkInt = snap.blackout ? 0.6 : snap.doorCheck ? 22.0 : 3.2;
    this.leftCheckLight.intensity = checkInt;
    this.rightCheckLight.intensity = checkInt;

    for (let i = 0; i < this.flickerLights.length; i++) {
      const fl = this.flickerLights[i];
      const wave = Math.sin(this.clock * (7.5 + i * 2.3)) * Math.sin(this.clock * (19 + i));
      fl.intensity = snap.blackout ? 2.5 : wave > 0.92 ? 10.5 : 18.0;
    }

    // West entity position
    if (snap.westLocation === "doorLeft") {
      this.westEntity.position.set(-2.05, 0.02, -2.52);
      this.westEntity.rotation.y = 0.48 + Math.sin(this.clock * 2.2) * 0.08;
    } else {
      const r = ROOMS.find((x) => x.id === snap.westLocation)!;
      this.westEntity.position.set(
        r.entitySpot[0] + Math.sin(this.clock * 1.1) * 0.08,
        r.entitySpot[1],
        r.entitySpot[2]
      );
      this.westEntity.lookAt(r.camPos[0], 1.1, r.camPos[2]);
    }

    // East entity position
    if (snap.eastLocation === "doorRight") {
      this.eastEntity.position.set(2.05, 0.02, -2.52);
      this.eastEntity.rotation.y = -0.48 + Math.cos(this.clock * 3.1) * 0.1;
    } else {
      const r = ROOMS.find((x) => x.id === snap.eastLocation)!;
      const jitter = Math.sin(this.clock * 17) > 0.85 ? 0.09 : 0;
      this.eastEntity.position.set(r.entitySpot[0] + jitter, r.entitySpot[1], r.entitySpot[2]);
      this.eastEntity.lookAt(r.camPos[0], 1.1, r.camPos[2]);
    }

    if (snap.breachSide === "left") {
      this.westEntity.position.set(-0.35, 0.08, 1.35);
      this.westEntity.lookAt(0, 1.5, 3.0);
    } else if (snap.breachSide === "right") {
      this.eastEntity.position.set(0.35, 0.12, 1.35);
      this.eastEntity.lookAt(0, 1.5, 3.0);
    }

    if (snap.observerCam && snap.view === snap.observerCam) {
      const r = ROOMS.find((x) => x.id === snap.observerCam)!;
      const dir = new THREE.Vector3(
        r.lookAt[0] - r.camPos[0],
        r.lookAt[1] - r.camPos[1],
        r.lookAt[2] - r.camPos[2]
      ).normalize();
      this.observerEntity.position
        .set(r.camPos[0], r.camPos[1], r.camPos[2])
        .addScaledVector(dir, 1.65);
      this.observerEntity.position.y += Math.sin(this.clock * 3.6) * 0.08;
      this.observerEntity.lookAt(r.camPos[0], r.camPos[1], r.camPos[2]);
      this.observerEntity.visible = true;
    } else {
      this.observerEntity.visible = false;
    }

    if (snap.lureRoom) {
      const r = ROOMS.find((x) => x.id === snap.lureRoom)!;
      this.lureBeacon.position.set(r.offsetX, 1.4, -0.8);
      this.lureBeacon.intensity = 16 + Math.sin(this.clock * 14) * 8;
      this.lureRing.position.set(r.offsetX, 0.06, -0.8);
      const s = 1 + ((this.clock * 2.2) % 1.4) * 2.2;
      this.lureRing.scale.set(s, s, 1);
      this.lureRing.visible = true;
    } else {
      this.lureBeacon.intensity = 0;
      this.lureRing.visible = false;
    }

    // Dynamic portrait-friendly FOV so both security doors + desk fit cleanly on 390x844!
    const isPortrait = this.camera.aspect < 0.78;
    if (snap.view === "pos") {
      const swayX = Math.sin(this.clock * 0.7) * 0.035;
      const swayY = Math.cos(this.clock * 0.9) * 0.02;
      this.camera.fov = isPortrait ? 82 : 64;
      this.camera.position.set(swayX, 1.56 + swayY, isPortrait ? 2.95 : 2.15);
      this.camera.lookAt(snap.panOffset * 1.45, 1.24, -1.75);
    } else {
      const r = ROOMS.find((x) => x.id === snap.view)!;
      this.camera.fov = snap.zoom ? (isPortrait ? 46 : 38) : isPortrait ? 72 : 60;
      this.camera.position.set(r.camPos[0], r.camPos[1], r.camPos[2]);
      const autoPan = Math.sin(this.clock * 0.55) * 0.45 + snap.panOffset * 1.05;
      this.camera.lookAt(r.lookAt[0] + autoPan, r.lookAt[1], r.lookAt[2]);
    }
    this.camera.updateProjectionMatrix();

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.disposed = true;
    window.removeEventListener("resize", this.onResize);
    this.renderer.dispose();
  }
}
