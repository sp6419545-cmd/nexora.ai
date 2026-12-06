import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  RotateCcw,
  Layers,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Tag,
  Scissors,
} from 'lucide-react';

export type BioSpecimenType = 'animal_cell' | 'plant_cell' | 'human_heart' | 'dna_helix';
export type BioViewMode = 'front' | 'side' | 'cutaway';

export interface Bio3DPartInfo {
  id: string;
  label: string;
  summary: string;
}

export const SPECIMEN_PART_CATALOG: Record<BioSpecimenType, Bio3DPartInfo[]> = {
  animal_cell: [
    { id: 'membrane', label: 'Plasma Membrane', summary: 'Selectively permeable phospholipid bilayer enclosing the cytoplasm.' },
    { id: 'nucleus', label: 'Nucleus & Nucleolus', summary: 'Double nuclear envelope housing DNA chromatin and dense nucleolus.' },
    { id: 'er', label: 'Rough & Smooth ER', summary: 'Continuous membrane cisternae synthesizing secretory proteins and lipids.' },
    { id: 'mitochondria', label: 'Mitochondria', summary: 'Cristae-folded powerhouse synthesizing ATP via aerobic respiration.' },
    { id: 'golgi', label: 'Golgi Apparatus', summary: 'Curved cisternae sorting proteins into secretory vesicles and lysosomes.' },
    { id: 'ribosomes', label: 'Ribosomes (80S)', summary: 'Translates mRNA codons into polypeptide chains throughout the cytosol.' },
    { id: 'centrosome', label: 'Centrosome & Lysosome', summary: 'Organizes mitotic spindle microtubules and hydrolyzes worn organelles.' },
  ],
  plant_cell: [
    { id: 'cell_wall', label: 'Cellulose Cell Wall', summary: 'Rigid outer structural shell preventing osmotic bursting and maintaining shape.' },
    { id: 'membrane', label: 'Plasma Membrane', summary: 'Inner semi-permeable lipid membrane pressed against the cell wall.' },
    { id: 'vacuole', label: 'Central Vacuole', summary: 'Large tonoplast-bound sap reservoir generating turgor pressure.' },
    { id: 'chloroplast', label: 'Chloroplasts (Grana)', summary: 'Green thylakoid-grana organelles converting sunlight into glucose.' },
    { id: 'nucleus', label: 'Peripheral Nucleus', summary: 'Pushed toward the cell periphery by the expanded central vacuole.' },
    { id: 'mitochondria', label: 'Mitochondria', summary: 'Supplies continuous ATP for active phloem transport and biosynthesis.' },
    { id: 'golgi', label: 'Golgi & ER', summary: 'Processes pectins, cell-wall polysaccharides, and secretory proteins.' },
  ],
  human_heart: [
    { id: 'right_atrium', label: 'Right Atrium', summary: 'Receives deoxygenated blood from the body via superior & inferior vena cava.' },
    { id: 'right_ventricle', label: 'Right Ventricle', summary: 'Pumps deoxygenated blood through the pulmonary valve toward both lungs.' },
    { id: 'left_atrium', label: 'Left Atrium', summary: 'Receives freshly oxygenated blood returning from lungs via pulmonary veins.' },
    { id: 'left_ventricle', label: 'Left Ventricle', summary: 'Thickest myocardial wall; drives oxygenated blood into systemic aorta.' },
    { id: 'septum', label: 'Interventricular Septum', summary: 'Muscular partition keeping oxygenated and deoxygenated blood separated.' },
    { id: 'aorta', label: 'Aorta & Arch', summary: 'Main elastic systemic artery arching upward with carotid/subclavian branches.' },
    { id: 'pulmonary', label: 'Pulmonary Artery', summary: 'Carries deoxygenated blood from right ventricle to alveolar capillaries.' },
    { id: 'vena_cava', label: 'Superior & Inferior Vena Cava', summary: 'Great systemic veins draining deoxygenated venous blood into right atrium.' },
    { id: 'valves', label: 'Heart Valves (4)', summary: 'Tricuspid, Mitral (Bicuspid), Pulmonary, and Aortic valves ensure one-way flow.' },
  ],
  dna_helix: [
    { id: 'backbone', label: 'Sugar-Phosphate Backbone', summary: 'Alternating deoxyribose sugars and phosphate groups coiled antiparallel.' },
    { id: 'base_at', label: 'Adenine – Thymine (A=T)', summary: 'Purine-pyrimidine complementary pair joined by 2 hydrogen bonds.' },
    { id: 'base_gc', label: 'Guanine – Cytosine (G≡C)', summary: 'High-stability complementary pair joined by 3 hydrogen bonds.' },
  ],
};

interface BioLab3DModelProps {
  specimen: BioSpecimenType;
  selectedPartId: string | null;
  onSelectPart: (part: Bio3DPartInfo | null) => void;
}

// Reusable scratch objects (zero allocations inside RAF loop)
const _scratchV1 = new THREE.Vector3();
const _scratchWorld = new THREE.Vector3();
const _scratchDir = new THREE.Vector3();
const _scratchCamPos = new THREE.Vector3();
const _scratchTargetPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const BioLab3DModel: React.FC<BioLab3DModelProps> = ({
  specimen,
  selectedPartId,
  onSelectPart,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const labelOverlayRef = useRef<HTMLDivElement>(null);

  const [explodeLevel, setExplodeLevel] = useState(0); // 0..1
  const [viewMode, setViewMode] = useState<BioViewMode>('front');
  const [showLabels, setShowLabels] = useState(true);
  const [flowPlaying, setFlowPlaying] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resetCounter, setResetCounter] = useState(0);

  const explodeTargetRef = useRef(0);
  explodeTargetRef.current = explodeLevel;

  const viewModeRef = useRef<BioViewMode>('front');
  viewModeRef.current = viewMode;

  const showLabelsRef = useRef(true);
  showLabelsRef.current = showLabels;

  const flowPlayingRef = useRef(true);
  flowPlayingRef.current = flowPlaying;

  const selectedPartRef = useRef<string | null>(selectedPartId);
  selectedPartRef.current = selectedPartId;

  const onSelectPartRef = useRef(onSelectPart);
  onSelectPartRef.current = onSelectPart;

  const requestRenderFnRef = useRef<(() => void) | null>(null);
  const setCameraPresetFnRef = useRef<((mode: BioViewMode) => void) | null>(null);
  const zoomFnRef = useRef<((factor: number) => void) | null>(null);
  const resizeFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    requestRenderFnRef.current?.();
  }, [explodeLevel, selectedPartId, viewMode, showLabels, flowPlaying]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      resizeFnRef.current?.();
    }, 30);
    return () => window.clearTimeout(t);
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(300, container.clientWidth || 540);
    const height = Math.max(260, container.clientHeight || 380);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1224);
    scene.fog = new THREE.FogExp2(0x0b1224, 0.028);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.8, 6.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // 3-point warm/cool scientific laboratory lighting
    const hemi = new THREE.HemisphereLight(0xd8efff, 0x162238, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.65);
    keyLight.position.set(5.5, 7.5, 6);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-6, 3.5, -5);
    scene.add(rimLight);

    // Scientific specimen pedestal
    const baseGeo = new THREE.CylinderGeometry(3.3, 3.5, 0.14, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x142038,
      metalness: 0.45,
      roughness: 0.35,
    });
    const basePlate = new THREE.Mesh(baseGeo, baseMat);
    basePlate.position.y = -2.25;
    basePlate.receiveShadow = !isSoftwareGl;
    scene.add(basePlate);

    const specimenGroup = new THREE.Group();
    scene.add(specimenGroup);

    const disposables: Array<{ dispose: () => void }> = [baseGeo, baseMat, envTarget];
    const explodableItems: Array<{ obj: THREE.Object3D; basePos: THREE.Vector3; offsetDir: THREE.Vector3 }> = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const cutawayShells: Array<{ mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; normalOpacity: number; cutawayOpacity: number }> = [];
    const labelAnchors: Array<{ partId: string; label: string; anchor: THREE.Object3D; localOffset?: THREE.Vector3 }> = [];

    const partCatalog = SPECIMEN_PART_CATALOG[specimen];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };

    const registerPart = (
      mesh: THREE.Object3D,
      partId: string,
      explodeDir: THREE.Vector3,
      addAnchor = true,
      localOffset?: THREE.Vector3
    ) => {
      mesh.userData.partId = partId;
      explodableItems.push({
        obj: mesh,
        basePos: mesh.position.clone(),
        offsetDir: explodeDir.clone(),
      });
      if (addAnchor && !labelAnchors.some((a) => a.partId === partId)) {
        const info = partCatalog.find((p) => p.id === partId);
        if (info) {
          labelAnchors.push({ partId, label: info.label, anchor: mesh, localOffset });
        }
      }
      mesh.traverse((child) => {
        child.userData.partId = partId;
        if ((child as THREE.Mesh).isMesh) {
          clickableMeshes.push(child);
        }
      });
    };

    // Heart circulation animation structures
    interface BloodParticle {
      mesh: THREE.Mesh;
      curve: THREE.CatmullRomCurve3;
      offset: number;
      speed: number;
    }
    const bloodParticles: BloodParticle[] = [];
    let heartBeatTargetGroup: THREE.Group | null = null;

    if (specimen === 'human_heart') {
      heartBeatTargetGroup = specimenGroup;

      // Exterior anterior translucent pericardial casing (fades smoothly in Cutaway mode)
      const pericardiumMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xf43f5e,
          roughness: 0.3,
          metalness: 0.05,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          side: THREE.FrontSide,
        })
      );
      const outerCase = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(1.75, 28, 22, -0.35, Math.PI * 1.15)),
        pericardiumMat
      );
      outerCase.scale.set(0.95, 1.18, 0.78);
      outerCase.position.set(0, -0.1, 0.12);
      specimenGroup.add(outerCase);
      cutawayShells.push({ mat: pericardiumMat, normalOpacity: 0.24, cutawayOpacity: 0.04 });

      // Right Atrium (Deoxygenated Indigo/Crimson)
      const raMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.42, metalness: 0.08 }));
      const rightAtrium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.56, 22, 18)), raMat);
      rightAtrium.scale.set(1.0, 0.92, 0.85);
      rightAtrium.position.set(-0.78, 0.56, 0.08);
      specimenGroup.add(rightAtrium);
      registerPart(rightAtrium, 'right_atrium', new THREE.Vector3(-0.65, 0.45, 0.25), true, new THREE.Vector3(-0.32, 0.08, 0.15));

      // Left Atrium (Oxygenated Coral-Crimson)
      const laMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.38, metalness: 0.08 }));
      const leftAtrium = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.54, 22, 18)), laMat);
      leftAtrium.scale.set(1.0, 0.92, 0.85);
      leftAtrium.position.set(0.76, 0.58, -0.04);
      specimenGroup.add(leftAtrium);
      registerPart(leftAtrium, 'left_atrium', new THREE.Vector3(0.65, 0.45, 0.25), true, new THREE.Vector3(0.32, 0.08, 0.15));

      // Right Ventricle
      const rvMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.05 }));
      const rightVentricle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.72, 24, 20)), rvMat);
      rightVentricle.scale.set(0.86, 1.28, 0.76);
      rightVentricle.position.set(-0.46, -0.52, 0.16);
      rightVentricle.rotation.z = -0.16;
      specimenGroup.add(rightVentricle);
      registerPart(rightVentricle, 'right_ventricle', new THREE.Vector3(-0.55, -0.5, 0.35), true, new THREE.Vector3(-0.48, -0.08, 0.2));

      // Left Ventricle (Thickest apex wall)
      const lvMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.36, metalness: 0.1 }));
      const leftVentricle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.84, 26, 22)), lvMat);
      leftVentricle.scale.set(0.88, 1.4, 0.82);
      leftVentricle.position.set(0.46, -0.58, -0.02);
      leftVentricle.rotation.z = 0.2;
      specimenGroup.add(leftVentricle);
      registerPart(leftVentricle, 'left_ventricle', new THREE.Vector3(0.55, -0.55, 0.25), true, new THREE.Vector3(0.52, -0.04, 0.2));

      // Muscular Interventricular Septum
      const septumMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.55, metalness: 0.04 }));
      const septum = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 1.68, 0.92)), septumMat);
      septum.position.set(0, -0.35, 0.06);
      septum.rotation.z = 0.06;
      specimenGroup.add(septum);
      registerPart(septum, 'septum', new THREE.Vector3(0, -0.35, 0.85), true, new THREE.Vector3(0, -0.78, 0.35));

      // 4 Cardiac Valve Rings (Tricuspid, Mitral, Pulmonary, Aortic)
      const valvesGroup = new THREE.Group();
      const valveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3, metalness: 0.2 }));
      const valvePositions: Array<[number, number, number]> = [
        [-0.58, 0.12, 0.18], // Tricuspid
        [0.58, 0.12, 0.06],  // Mitral (Bicuspid)
        [-0.22, 0.35, 0.32], // Pulmonary
        [0.18, 0.36, 0.06],  // Aortic
      ];
      valvePositions.forEach(([x, y, z]) => {
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.16, 0.045, 10, 22)), valveMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(x, y, z);
        valvesGroup.add(ring);
      });
      specimenGroup.add(valvesGroup);
      registerPart(valvesGroup, 'valves', new THREE.Vector3(0, 0.15, 0.95), false);

      // Aortic Arch + 3 Superior Branches (Red oxygenated)
      const aortaGroup = new THREE.Group();
      const aortaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.12 }));
      const aortaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.2, 0.38, 0.02),
        new THREE.Vector3(0.35, 1.48, 0.02),
        new THREE.Vector3(-0.18, 1.64, -0.15),
        new THREE.Vector3(-0.22, 0.72, -0.46),
        new THREE.Vector3(-0.12, -1.35, -0.52),
      ]);
      aortaGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(aortaCurve, 36, 0.2, 14, false)), aortaMat));
      for (let b = -1; b <= 1; b++) {
        const branch = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.07, 0.45, 10)), aortaMat);
        branch.position.set(0.06 + b * 0.18, 1.78, -0.06);
        aortaGroup.add(branch);
      }
      specimenGroup.add(aortaGroup);
      registerPart(aortaGroup, 'aorta', new THREE.Vector3(0.15, 0.85, -0.25), true, new THREE.Vector3(0.65, 1.48, 0.1));

      // Pulmonary Trunk & Left/Right Arteries + Pulmonary Veins
      const pulmGroup = new THREE.Group();
      const pulmMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.32, metalness: 0.1 }));
      const pulmTrunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, 0.25, 0.32),
        new THREE.Vector3(-0.12, 1.05, 0.26),
        new THREE.Vector3(-0.98, 1.18, 0.02),
      ]);
      const pulmRightBranch = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.12, 1.05, 0.26),
        new THREE.Vector3(0.55, 1.12, -0.12),
        new THREE.Vector3(1.1, 1.08, -0.18),
      ]);
      pulmGroup.add(
        new THREE.Mesh(trackGeo(new THREE.TubeGeometry(pulmTrunkCurve, 24, 0.16, 12, false)), pulmMat),
        new THREE.Mesh(trackGeo(new THREE.TubeGeometry(pulmRightBranch, 20, 0.13, 12, false)), pulmMat)
      );
      specimenGroup.add(pulmGroup);
      registerPart(pulmGroup, 'pulmonary', new THREE.Vector3(-0.5, 0.75, 0.45), true, new THREE.Vector3(0.0, 1.02, 0.32));

      // Superior & Inferior Vena Cava
      const vcGroup = new THREE.Group();
      const vcMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.1 }));
      const svc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.18, 1.2, 14)), vcMat);
      svc.position.set(-0.88, 1.25, -0.08);
      const ivc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.19, 1.2, 14)), vcMat);
      ivc.position.set(-0.85, -1.05, -0.14);
      vcGroup.add(svc, ivc);
      specimenGroup.add(vcGroup);
      registerPart(vcGroup, 'vena_cava', new THREE.Vector3(-0.85, 0.2, -0.35), true, new THREE.Vector3(-1.05, 1.32, 0.05));

      // Blood Flow Particle Circuits (Deoxygenated Blue + Oxygenated Red)
      const blueCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.88, 1.75, -0.06),
        new THREE.Vector3(-0.78, 0.56, 0.14),
        new THREE.Vector3(-0.58, 0.12, 0.22),
        new THREE.Vector3(-0.46, -0.62, 0.25),
        new THREE.Vector3(-0.22, 0.35, 0.34),
        new THREE.Vector3(-0.12, 1.05, 0.28),
        new THREE.Vector3(-0.98, 1.18, 0.04),
      ]);
      const redCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.22, 0.72, -0.12),
        new THREE.Vector3(0.76, 0.58, 0.06),
        new THREE.Vector3(0.58, 0.12, 0.14),
        new THREE.Vector3(0.46, -0.68, 0.12),
        new THREE.Vector3(0.18, 0.38, 0.08),
        new THREE.Vector3(0.35, 1.48, 0.05),
        new THREE.Vector3(-0.18, 1.64, -0.14),
        new THREE.Vector3(-0.22, 0.72, -0.45),
      ]);

      const particleGeo = trackGeo(new THREE.SphereGeometry(0.065, 10, 8));
      const blueFlowMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        })
      );
      const redFlowMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xff4444,
          emissive: 0xef4444,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        })
      );

      for (let i = 0; i < 12; i++) {
        const bMesh = new THREE.Mesh(particleGeo, blueFlowMat);
        specimenGroup.add(bMesh);
        bloodParticles.push({ mesh: bMesh, curve: blueCurve, offset: i / 12, speed: 0.28 });

        const rMesh = new THREE.Mesh(particleGeo, redFlowMat);
        specimenGroup.add(rMesh);
        bloodParticles.push({ mesh: rMesh, curve: redCurve, offset: i / 12, speed: 0.28 });
      }
    } else if (specimen === 'animal_cell') {
      // Translucent cutaway cell membrane
      const outerGeo = trackGeo(new THREE.SphereGeometry(2.15, 32, 24, 0, Math.PI * 1.45));
      const outerMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          roughness: 0.25,
          metalness: 0.05,
          transparent: true,
          opacity: 0.36,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const outerShell = new THREE.Mesh(outerGeo, outerMat);
      outerShell.rotation.y = -0.5;
      specimenGroup.add(outerShell);
      cutawayShells.push({ mat: outerMat, normalOpacity: 0.36, cutawayOpacity: 0.14 });
      registerPart(outerShell, 'membrane', new THREE.Vector3(0, 0, -0.6));

      // Nucleus + Nucleolus
      const nucGroup = new THREE.Group();
      const nucMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x6366f1,
          roughness: 0.38,
          metalness: 0.15,
          transparent: true,
          opacity: 0.88,
        })
      );
      const nucShell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.68, 28, 22)), nucMat);
      const nucleolus = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.24, 20, 16)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.25, metalness: 0.2 }))
      );
      nucGroup.add(nucShell, nucleolus);
      nucGroup.position.set(0, 0.12, 0);
      specimenGroup.add(nucGroup);
      registerPart(nucGroup, 'nucleus', new THREE.Vector3(0, 0.78, 0.2));

      // Rough & Smooth Endoplasmic Reticulum wrapping nucleus
      const erGroup = new THREE.Group();
      const erMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.35, metalness: 0.12 }));
      for (let i = 0; i < 3; i++) {
        const fold = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.84 + i * 0.14, 0.055, 10, 26, Math.PI * 0.78)),
          erMat
        );
        fold.rotation.set(Math.PI / 2.3, i * 0.35, 0.4);
        fold.position.y = (i - 1) * 0.15;
        erGroup.add(fold);
      }
      erGroup.position.set(0.22, 0.1, 0.15);
      specimenGroup.add(erGroup);
      registerPart(erGroup, 'er', new THREE.Vector3(0.65, 0.25, 0.45));

      // Mitochondria capsules with inner cristae bands
      const mitoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.1 }));
      const mitoCoords = [
        new THREE.Vector3(-1.22, -0.42, 0.55),
        new THREE.Vector3(1.18, 0.55, 0.45),
        new THREE.Vector3(-0.72, 0.98, -0.55),
      ];
      mitoCoords.forEach((pos, idx) => {
        const mito = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.18, 0.44, 8, 16)), mitoMat);
        mito.position.copy(pos);
        mito.rotation.set(0.4 * idx, 0.8, 0.7);
        specimenGroup.add(mito);
        registerPart(mito, 'mitochondria', pos.clone().normalize().multiplyScalar(0.85), idx === 0);
      });

      // Golgi stacked torus segments
      const golgiGroup = new THREE.Group();
      const golgiMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.3, metalness: 0.2 }));
      for (let i = 0; i < 4; i++) {
        const arc = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.32 + i * 0.08, 0.055, 10, 24, Math.PI * 0.85)),
          golgiMat
        );
        arc.position.y = i * 0.09 - 0.14;
        arc.rotation.x = Math.PI / 2;
        golgiGroup.add(arc);
      }
      golgiGroup.position.set(0.95, -0.58, 0.65);
      specimenGroup.add(golgiGroup);
      registerPart(golgiGroup, 'golgi', new THREE.Vector3(0.8, -0.5, 0.7));

      // Ribosomes (InstancedMesh > 20 spheres)
      const riboCount = 28;
      const riboGeo = trackGeo(new THREE.SphereGeometry(0.052, 8, 8));
      const riboMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.35 }));
      const riboInstanced = new THREE.InstancedMesh(riboGeo, riboMat, riboCount);
      riboInstanced.frustumCulled = false;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < riboCount; i++) {
        const angle = (i / riboCount) * Math.PI * 4.5;
        const r = 1.05 + (i % 5) * 0.18;
        dummy.position.set(Math.cos(angle) * r, ((i % 7) - 3) * 0.32, Math.sin(angle) * r * 0.8);
        dummy.updateMatrix();
        riboInstanced.setMatrixAt(i, dummy.matrix);
      }
      riboInstanced.instanceMatrix.needsUpdate = true;
      riboInstanced.computeBoundingSphere();
      specimenGroup.add(riboInstanced);
      registerPart(riboInstanced, 'ribosomes', new THREE.Vector3(0, -0.35, 0.55));

      // Centrosome + Lysosome cluster
      const centroGroup = new THREE.Group();
      const centroMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.28, metalness: 0.35 }));
      const rod1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 12)), centroMat);
      const rod2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 12)), centroMat);
      rod2.rotation.z = Math.PI / 2;
      const lyso = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.2, 16, 14)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }))
      );
      lyso.position.set(-0.45, -0.35, 0.2);
      centroGroup.add(rod1, rod2, lyso);
      centroGroup.position.set(-0.92, 0.48, 0.82);
      specimenGroup.add(centroGroup);
      registerPart(centroGroup, 'centrosome', new THREE.Vector3(-0.7, 0.4, 0.75));
    } else if (specimen === 'plant_cell') {
      // Rigid Cellulose Cell Wall
      const wallGeo = trackGeo(new THREE.BoxGeometry(3.75, 2.75, 2.75));
      const wallMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x16a34a,
          roughness: 0.55,
          metalness: 0.05,
          transparent: true,
          opacity: 0.32,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const cellWall = new THREE.Mesh(wallGeo, wallMat);
      const edges = new THREE.LineSegments(
        trackGeo(new THREE.EdgesGeometry(wallGeo)),
        trackMat(new THREE.LineBasicMaterial({ color: 0x4ade80 }))
      );
      const wallGroup = new THREE.Group();
      wallGroup.add(cellWall, edges);
      specimenGroup.add(wallGroup);
      cutawayShells.push({ mat: wallMat, normalOpacity: 0.32, cutawayOpacity: 0.1 });
      registerPart(wallGroup, 'cell_wall', new THREE.Vector3(0, 0, -0.75));

      // Inner Plasma Membrane Frame
      const innerMemGeo = trackGeo(new THREE.BoxGeometry(3.48, 2.5, 2.5));
      const innerMemMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x86efac,
          roughness: 0.35,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const innerMem = new THREE.Mesh(innerMemGeo, innerMemMat);
      specimenGroup.add(innerMem);
      cutawayShells.push({ mat: innerMemMat, normalOpacity: 0.16, cutawayOpacity: 0.06 });
      registerPart(innerMem, 'membrane', new THREE.Vector3(0, 0, -0.45));

      // Large Central Vacuole
      const vac = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.95, 24, 18)),
        trackMat(
          new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            roughness: 0.15,
            metalness: 0.1,
            transparent: true,
            opacity: 0.64,
          })
        )
      );
      vac.scale.set(1.25, 0.85, 0.82);
      vac.position.set(-0.34, -0.05, 0);
      specimenGroup.add(vac);
      registerPart(vac, 'vacuole', new THREE.Vector3(-0.4, 0.5, 0.55));

      // Peripheral Nucleus + Nucleolus
      const nucGroup = new THREE.Group();
      const nucShell = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.46, 20, 16)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.35 }))
      );
      const nucleolus = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.16, 14, 12)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.25 }))
      );
      nucGroup.add(nucShell, nucleolus);
      nucGroup.position.set(1.15, 0.45, 0.2);
      specimenGroup.add(nucGroup);
      registerPart(nucGroup, 'nucleus', new THREE.Vector3(0.85, 0.6, 0.4));

      // Chloroplasts with inner grana discs
      const chloroMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3, metalness: 0.1 }));
      const granaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 }));
      const chloroPos = [
        new THREE.Vector3(0.95, -0.75, 0.55),
        new THREE.Vector3(-1.15, 0.78, 0.45),
        new THREE.Vector3(0.15, 0.92, -0.55),
        new THREE.Vector3(-1.05, -0.78, -0.45),
        new THREE.Vector3(1.18, -0.45, -0.45),
      ];
      chloroPos.forEach((p, idx) => {
        const chlGroup = new THREE.Group();
        const outer = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 16, 12)), chloroMat);
        outer.scale.set(1.4, 0.65, 0.9);
        const grana = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 10)), granaMat);
        chlGroup.add(outer, grana);
        chlGroup.position.copy(p);
        specimenGroup.add(chlGroup);
        registerPart(chlGroup, 'chloroplast', p.clone().normalize().multiplyScalar(0.8), idx === 0);
      });

      // Plant Mitochondria
      const mito = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.15, 0.36, 8, 14)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 }))
      );
      mito.position.set(1.05, -0.1, -0.72);
      mito.rotation.z = 0.6;
      specimenGroup.add(mito);
      registerPart(mito, 'mitochondria', new THREE.Vector3(0.8, -0.2, -0.7));

      // Plant Golgi & ER
      const golgiGroup = new THREE.Group();
      const golgiMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.32 }));
      for (let i = 0; i < 3; i++) {
        const arc = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.24 + i * 0.06, 0.04, 8, 20, Math.PI * 0.85)),
          golgiMat
        );
        arc.position.y = i * 0.08;
        arc.rotation.x = Math.PI / 2;
        golgiGroup.add(arc);
      }
      golgiGroup.position.set(0.65, -0.78, -0.42);
      specimenGroup.add(golgiGroup);
      registerPart(golgiGroup, 'golgi', new THREE.Vector3(0.6, -0.7, 0.5));
    } else {
      // DNA Double Helix
      const strandPtsA: THREE.Vector3[] = [];
      const strandPtsB: THREE.Vector3[] = [];
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = (t - 0.5) * 3.8;
        const theta = t * Math.PI * 3.2;
        strandPtsA.push(new THREE.Vector3(Math.cos(theta) * 0.9, y, Math.sin(theta) * 0.9));
        strandPtsB.push(new THREE.Vector3(Math.cos(theta + Math.PI) * 0.9, y, Math.sin(theta + Math.PI) * 0.9));
      }
      const backboneGroup = new THREE.Group();
      const bbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.3 }));
      const tubeA = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsA), 60, 0.09, 10, false)), bbMat);
      const tubeB = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strandPtsB), 60, 0.09, 10, false)), bbMat);
      backboneGroup.add(tubeA, tubeB);
      specimenGroup.add(backboneGroup);
      registerPart(backboneGroup, 'backbone', new THREE.Vector3(-0.7, 0, 0));

      const atMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35 }));
      const gcMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 }));
      let atAdded = false;
      let gcAdded = false;
      for (let i = 1; i < steps; i += 2) {
        const pA = strandPtsA[i];
        const pB = strandPtsB[i];
        const mid = pA.clone().add(pB).multiplyScalar(0.5);
        const len = pA.distanceTo(pB);
        const isGC = i % 4 === 1;
        const rung = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.06, 0.06, len, 10)),
          isGC ? gcMat : atMat
        );
        rung.position.copy(mid);
        rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
        specimenGroup.add(rung);
        registerPart(
          rung,
          isGC ? 'base_gc' : 'base_at',
          new THREE.Vector3(isGC ? 0.55 : -0.4, 0, 0.45),
          isGC ? !gcAdded : !atAdded
        );
        if (isGC) gcAdded = true;
        else atAdded = true;
      }
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 12;
    controls.target.set(0, 0, 0);

    // Pre-create floating 2D DOM label pills updated cleanly without React re-renders
    const overlayEl = labelOverlayRef.current;
    const labelDomMap = new Map<string, HTMLButtonElement>();
    if (overlayEl) {
      overlayEl.innerHTML = '';
      for (const item of labelAnchors) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = item.label;
        btn.className =
          'pointer-events-auto absolute top-0 left-0 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900/90 text-slate-100 border border-slate-700 hover:border-emerald-400 transition-colors cursor-pointer whitespace-nowrap shadow-sm';
        btn.onclick = () => {
          const info = partCatalog.find((p) => p.id === item.partId) || null;
          onSelectPartRef.current(info);
        };
        overlayEl.appendChild(btn);
        labelDomMap.set(item.partId, btn);
      }
    }

    let cameraTransitioning = false;
    _scratchCamPos.copy(camera.position);
    _scratchTargetPos.set(0, 0, 0);

    const setPreset = (mode: BioViewMode) => {
      if (mode === 'front') {
        _scratchCamPos.set(0, 0.9, 6.6);
      } else if (mode === 'side') {
        _scratchCamPos.set(6.5, 0.9, 0.4);
      } else {
        _scratchCamPos.set(1.6, 0.8, 5.4);
      }
      _scratchTargetPos.set(0, 0, 0);
      cameraTransitioning = true;
      requestRender();
    };
    setCameraPresetFnRef.current = setPreset;

    zoomFnRef.current = (factor: number) => {
      _scratchDir.subVectors(camera.position, controls.target);
      const dist = _scratchDir.length();
      const nextDist = Math.max(controls.minDistance, Math.min(controls.maxDistance, dist * factor));
      _scratchDir.setLength(nextDist);
      camera.position.copy(controls.target).add(_scratchDir);
      controls.update();
      requestRender();
    };

    const handleControlStart = () => {
      cameraTransitioning = false;
    };
    controls.addEventListener('start', handleControlStart);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentExplode = 0;
    let elapsedSim = 0;
    let destroyed = false;
    let lastTimeMs = performance.now();

    function updateProjectedLabels() {
      const host = mountRef.current;
      if (!host) return;
      const w = host.clientWidth || 540;
      const h = host.clientHeight || 380;
      const visible = showLabelsRef.current;
      const activeId = selectedPartRef.current;

      for (const item of labelAnchors) {
        const el = labelDomMap.get(item.partId);
        if (!el) continue;
        if (!visible) {
          el.style.display = 'none';
          continue;
        }
        item.anchor.getWorldPosition(_scratchWorld);
        if (item.localOffset) {
          _scratchWorld.add(item.localOffset);
        }
        _scratchWorld.project(camera);
        if (_scratchWorld.z > 1 || _scratchWorld.z < -1) {
          el.style.display = 'none';
          continue;
        }
        const x = (_scratchWorld.x * 0.5 + 0.5) * w;
        const y = (-_scratchWorld.y * 0.5 + 0.5) * h;
        if (x < 24 || x > w - 24 || y < 24 || y > h - 24) {
          el.style.display = 'none';
          continue;
        }
        el.style.display = 'block';
        el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
        const isSel = item.partId === activeId;
        el.style.borderColor = isSel ? '#10b981' : '#334155';
        el.style.backgroundColor = isSel ? '#065f46' : 'rgba(15, 23, 42, 0.92)';
      }
    }

    function afterDraw(cb: () => void) {
      if (destroyed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (destroyed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (destroyed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (destroyed) return;
        renderDirty = false;
        const nowMs = performance.now();
        const delta = Math.min(0.08, Math.max(0.004, (nowMs - lastTimeMs) / 1000));
        lastTimeMs = nowMs;
        elapsedSim += delta;

        // Smooth explode interpolation
        const targetExplode = explodeTargetRef.current;
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 7, delta);
        const stillExploding = Math.abs(currentExplode - targetExplode) > 0.005;

        for (const item of explodableItems) {
          item.obj.position
            .copy(item.basePos)
            .addScaledVector(item.offsetDir, currentExplode);
        }

        // Smooth camera preset damping
        if (cameraTransitioning) {
          const t = 1 - Math.exp(-7 * delta);
          camera.position.lerp(_scratchCamPos, t);
          controls.target.lerp(_scratchTargetPos, t);
          if (camera.position.distanceTo(_scratchCamPos) < 0.03) {
            camera.position.copy(_scratchCamPos);
            controls.target.copy(_scratchTargetPos);
            cameraTransitioning = false;
          }
        }

        // Cutaway exterior opacity adjustment
        const isCutaway = viewModeRef.current === 'cutaway';
        for (const sh of cutawayShells) {
          sh.mat.opacity = isCutaway ? sh.cutawayOpacity : sh.normalOpacity;
        }

        // Highlight selected anatomical part
        const activeId = selectedPartRef.current;
        for (const obj of clickableMeshes) {
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat && 'emissive' in mat) {
            const isSelected = obj.userData.partId === activeId;
            mat.emissive.setHex(isSelected ? 0x38bdf8 : 0x000000);
            mat.emissiveIntensity = isSelected ? 0.36 : 0;
          }
        }

        // Human heart physiological pulse & blood particle circulation
        const heartAnimating =
          specimen === 'human_heart' && flowPlayingRef.current;
        if (heartAnimating) {
          const pulse = 1 + Math.sin(elapsedSim * 7.5) * 0.018;
          if (heartBeatTargetGroup) {
            heartBeatTargetGroup.scale.set(pulse, pulse, pulse);
          }
          for (const bp of bloodParticles) {
            const t = (bp.offset + elapsedSim * bp.speed) % 1;
            bp.curve.getPointAt(t, _scratchV1);
            bp.mesh.position.copy(_scratchV1);
          }
        } else if (heartBeatTargetGroup) {
          heartBeatTargetGroup.scale.set(1, 1, 1);
          for (const bp of bloodParticles) {
            bp.curve.getPointAt(bp.offset, _scratchV1);
            bp.mesh.position.copy(_scratchV1);
          }
        }

        controls.update();
        renderer.render(scene, camera);
        updateProjectedLabels();

        const keepLooping = renderDirty || stillExploding || cameraTransitioning || heartAnimating;
        const finishFrame = () => {
          renderBusy = false;
          if (!destroyed && keepLooping) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(finishFrame);
        } else {
          finishFrame();
        }
      });
    }

    requestRenderFnRef.current = requestRender;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData.partId as string;
        const found = partCatalog.find((p) => p.id === pid) || null;
        onSelectPartRef.current(found);
      } else {
        onSelectPartRef.current(null);
      }
      requestRender();
    };

    const handleControlChange = () => requestRender();
    controls.addEventListener('change', handleControlChange);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!mountRef.current || destroyed) return;
      const w = Math.max(300, mountRef.current.clientWidth || 540);
      const h = Math.max(260, mountRef.current.clientHeight || 380);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    resizeFnRef.current = handleResize;
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      destroyed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('change', handleControlChange);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (overlayEl) overlayEl.innerHTML = '';
    };
  }, [specimen, resetCounter]);

  const handleViewMode = (mode: BioViewMode) => {
    setViewMode(mode);
    setCameraPresetFnRef.current?.(mode);
  };

  return (
    <div
      data-testid="biolab-3d-shell"
      data-nx-preserve="true"
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-950 flex flex-col'
          : 'relative rounded-2xl overflow-hidden border border-slate-700/60 bg-slate-950'
      }
    >
      {/* Top Toolbar Bar (Solid dark background, no backdrop-blur over WebGL) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900 border-b border-slate-800 text-xs text-slate-200">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'front', label: 'Front' },
              { id: 'side', label: 'Side' },
              { id: 'cutaway', label: 'Cutaway' },
            ] as Array<{ id: BioViewMode; label: string }>
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              data-testid={`biolab-3d-mode-${mode.id}`}
              onClick={() => handleViewMode(mode.id)}
              className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
                viewMode === mode.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {mode.id === 'cutaway' && <Scissors className="w-3 h-3" />}
              <span>{mode.label}</span>
            </button>
          ))}

          {specimen === 'human_heart' && (
            <button
              type="button"
              data-testid="biolab-heart-flow-toggle"
              onClick={() => setFlowPlaying((p) => !p)}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              {flowPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{flowPlaying ? 'Pause Flow' : 'Play Flow'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowLabels((s) => !s)}
            className={`px-2 py-1 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
              showLabels
                ? 'bg-emerald-950 border border-emerald-600 text-emerald-300'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            <Tag className="w-3 h-3" />
            <span>Labels</span>
          </button>
          <button
            type="button"
            data-testid="biolab-3d-zoom-in"
            onClick={() => zoomFnRef.current?.(0.82)}
            aria-label="Zoom in 3D specimen"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="biolab-3d-zoom-out"
            onClick={() => zoomFnRef.current?.(1.22)}
            aria-label="Zoom out 3D specimen"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="biolab-3d-fullscreen-btn"
            onClick={() => setIsFullscreen((f) => !f)}
            aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? 'Exit' : 'Full Screen'}</span>
          </button>
        </div>
      </div>

      {/* Interactive 3D Viewport + Label Overlay */}
      <div className={`relative ${isFullscreen ? 'flex-1 min-h-0' : 'h-[340px] sm:h-[400px]'}`}>
        <div
          ref={mountRef}
          data-testid="biolab-3d-canvas-host"
          className="w-full h-full cursor-grab active:cursor-grabbing"
        />
        <div
          ref={labelOverlayRef}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        />
        {specimen === 'human_heart' && (
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-[10px] font-bold text-slate-200">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              Oxygenated (Aorta/Left)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-400" />
              Deoxygenated (Vena Cava/Right)
            </span>
          </div>
        )}
      </div>

      {/* Bottom Compact Control Bar (Solid, no backdrop-blur over WebGL) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-900 border-t border-slate-800 text-xs text-slate-200">
        <label className="flex items-center gap-2.5 flex-1 min-w-[180px]">
          <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-bold whitespace-nowrap">Explode Layers</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(explodeLevel * 100)}
            onChange={(e) => setExplodeLevel(Number(e.target.value) / 100)}
            className="flex-1 accent-emerald-500 cursor-pointer"
          />
          <span className="tabular-nums font-mono text-[11px] w-9 text-right">
            {Math.round(explodeLevel * 100)}%
          </span>
        </label>

        <button
          type="button"
          onClick={() => {
            setExplodeLevel(0);
            setViewMode('front');
            setResetCounter((c) => c + 1);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset View</span>
        </button>
      </div>
    </div>
  );
};
