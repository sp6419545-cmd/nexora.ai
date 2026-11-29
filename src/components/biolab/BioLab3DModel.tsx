import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, Layers, Sparkles } from 'lucide-react';

export type BioSpecimenType = 'animal_cell' | 'plant_cell' | 'human_heart' | 'dna_helix';

export interface Bio3DPartInfo {
  id: string;
  label: string;
  summary: string;
}

export const SPECIMEN_PART_CATALOG: Record<BioSpecimenType, Bio3DPartInfo[]> = {
  animal_cell: [
    { id: 'membrane', label: 'Plasma Membrane', summary: 'Fluid phospholipid bilayer controlling selective transport.' },
    { id: 'nucleus', label: 'Nucleus & Nucleolus', summary: 'Double-membrane organelle storing chromatin DNA and ribosomal RNA assembly.' },
    { id: 'mitochondria', label: 'Mitochondria', summary: 'Cristae-folded powerhouse synthesizing ATP via oxidative phosphorylation.' },
    { id: 'golgi', label: 'Golgi Apparatus', summary: 'Stacked cisternae sorting proteins and lipids into secretory vesicles.' },
    { id: 'centrosome', label: 'Centrosome & Lysosome', summary: 'Organizes spindle microtubules during mitosis and recycles cellular debris.' },
  ],
  plant_cell: [
    { id: 'cell_wall', label: 'Cellulose Cell Wall', summary: 'Rigid outer structural shell preventing osmotic lysis and maintaining shape.' },
    { id: 'vacuole', label: 'Central Vacuole', summary: 'Tonoplast-enclosed sap reservoir generating turgor pressure.' },
    { id: 'chloroplast', label: 'Chloroplasts', summary: 'Green thylakoid-grana organelles converting sunlight into glucose.' },
    { id: 'nucleus', label: 'Peripheral Nucleus', summary: 'Pushed toward the edge by the expanded central vacuole.' },
    { id: 'mitochondria', label: 'Mitochondria', summary: 'Supplies continuous ATP for active phloem transport and biosynthesis.' },
  ],
  human_heart: [
    { id: 'ventricles', label: 'Left & Right Ventricles', summary: 'Thick muscular lower chambers pumping systemic and pulmonary circuits.' },
    { id: 'atria', label: 'Left & Right Atria', summary: 'Upper receiving chambers collecting returning pulmonary and vena caval blood.' },
    { id: 'aorta', label: 'Aortic Arch', summary: 'Largest elastic artery distributing oxygenated blood at high pressure.' },
    { id: 'pulmonary', label: 'Pulmonary Artery', summary: 'Carries deoxygenated blood from right ventricle to alveolar capillaries.' },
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
  const [explodeLevel, setExplodeLevel] = useState(0); // 0..1
  const [resetCounter, setResetCounter] = useState(0);

  const explodeTargetRef = useRef(0);
  explodeTargetRef.current = explodeLevel;

  const selectedPartRef = useRef<string | null>(selectedPartId);
  selectedPartRef.current = selectedPartId;

  const onSelectPartRef = useRef(onSelectPart);
  onSelectPartRef.current = onSelectPart;

  const requestRenderFnRef = useRef<(() => void) | null>(null);
  const resetCameraFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    requestRenderFnRef.current?.();
  }, [explodeLevel, selectedPartId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(300, container.clientWidth || 540);
    const height = Math.max(260, container.clientHeight || 360);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1224);
    scene.fog = new THREE.FogExp2(0x0b1224, 0.032);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 2.4, 7.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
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

    // 3-point warm/cool laboratory lighting
    const hemi = new THREE.HemisphereLight(0xcbe7ff, 0x162238, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.55);
    keyLight.position.set(5.5, 7.5, 6);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-6, 3.5, -5);
    scene.add(rimLight);

    // Subtle scientific stage disc beneath specimen
    const baseGeo = new THREE.CylinderGeometry(3.4, 3.6, 0.14, 48);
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
    const partCatalog = SPECIMEN_PART_CATALOG[specimen];

    const registerPart = (
      mesh: THREE.Object3D,
      partId: string,
      explodeDir: THREE.Vector3
    ) => {
      mesh.userData.partId = partId;
      explodableItems.push({
        obj: mesh,
        basePos: mesh.position.clone(),
        offsetDir: explodeDir.clone(),
      });
      mesh.traverse((child) => {
        child.userData.partId = partId;
        if ((child as THREE.Mesh).isMesh) {
          clickableMeshes.push(child);
        }
      });
    };

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };

    if (specimen === 'animal_cell') {
      // Translucent cutaway cell membrane
      const outerGeo = trackGeo(new THREE.SphereGeometry(2.1, 32, 24, 0, Math.PI * 1.45));
      const outerMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          roughness: 0.28,
          metalness: 0.05,
          transparent: true,
          opacity: 0.38,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const outerShell = new THREE.Mesh(outerGeo, outerMat);
      outerShell.rotation.y = -0.5;
      specimenGroup.add(outerShell);
      registerPart(outerShell, 'membrane', new THREE.Vector3(0, 0, -0.55));

      // Nucleus + Nucleolus
      const nucGroup = new THREE.Group();
      const nucMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x6366f1,
          roughness: 0.4,
          metalness: 0.15,
          transparent: true,
          opacity: 0.85,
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
      registerPart(nucGroup, 'nucleus', new THREE.Vector3(0, 0.75, 0.2));

      // Mitochondria capsules
      const mitoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.1 }));
      const mitoCoords = [
        new THREE.Vector3(-1.15, -0.4, 0.55),
        new THREE.Vector3(1.12, 0.55, 0.45),
        new THREE.Vector3(-0.7, 0.95, -0.55),
      ];
      mitoCoords.forEach((pos, idx) => {
        const mito = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.18, 0.42, 8, 16)), mitoMat);
        mito.position.copy(pos);
        mito.rotation.set(0.4 * idx, 0.8, 0.7);
        specimenGroup.add(mito);
        registerPart(mito, 'mitochondria', pos.clone().normalize().multiplyScalar(0.85));
      });

      // Golgi stacked torus segments
      const golgiGroup = new THREE.Group();
      const golgiMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.3, metalness: 0.2 }));
      for (let i = 0; i < 4; i++) {
        const arc = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.32 + i * 0.08, 0.055, 10, 24, Math.PI * 0.85)), golgiMat);
        arc.position.y = i * 0.09 - 0.14;
        arc.rotation.x = Math.PI / 2;
        golgiGroup.add(arc);
      }
      golgiGroup.position.set(0.95, -0.55, 0.65);
      specimenGroup.add(golgiGroup);
      registerPart(golgiGroup, 'golgi', new THREE.Vector3(0.8, -0.5, 0.7));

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
      centroGroup.position.set(-0.9, 0.45, 0.82);
      specimenGroup.add(centroGroup);
      registerPart(centroGroup, 'centrosome', new THREE.Vector3(-0.7, 0.4, 0.75));
    } else if (specimen === 'plant_cell') {
      // Rigid polyhedral cell wall
      const wallGeo = trackGeo(new THREE.BoxGeometry(3.7, 2.75, 2.75));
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
      registerPart(wallGroup, 'cell_wall', new THREE.Vector3(0, 0, -0.7));

      // Large Central Vacuole
      const vac = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.95, 24, 18)),
        trackMat(
          new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            roughness: 0.15,
            metalness: 0.1,
            transparent: true,
            opacity: 0.62,
          })
        )
      );
      vac.scale.set(1.25, 0.85, 0.82);
      vac.position.set(-0.32, -0.05, 0);
      specimenGroup.add(vac);
      registerPart(vac, 'vacuole', new THREE.Vector3(-0.4, 0.5, 0.5));

      // Peripheral Nucleus
      const nuc = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.46, 20, 16)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.35 }))
      );
      nuc.position.set(1.15, 0.45, 0.2);
      specimenGroup.add(nuc);
      registerPart(nuc, 'nucleus', new THREE.Vector3(0.8, 0.6, 0.4));

      // Chloroplasts
      const chloroMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3, metalness: 0.1 }));
      const chloroPos = [
        new THREE.Vector3(0.95, -0.75, 0.55),
        new THREE.Vector3(-1.15, 0.78, 0.45),
        new THREE.Vector3(0.15, 0.92, -0.55),
        new THREE.Vector3(-1.05, -0.78, -0.45),
      ];
      chloroPos.forEach((p) => {
        const chl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 16, 12)), chloroMat);
        chl.scale.set(1.4, 0.65, 0.9);
        chl.position.copy(p);
        specimenGroup.add(chl);
        registerPart(chl, 'chloroplast', p.clone().normalize().multiplyScalar(0.8));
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
    } else if (specimen === 'human_heart') {
      // Ventricles muscular cone
      const ventGroup = new THREE.Group();
      const ventMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.42, metalness: 0.08 }));
      const lv = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.82, 24, 20)), ventMat);
      lv.scale.set(0.85, 1.35, 0.85);
      lv.position.set(0.32, -0.42, 0);
      lv.rotation.z = 0.18;
      const rv = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.7, 22, 18)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45 }))
      );
      rv.scale.set(0.82, 1.2, 0.82);
      rv.position.set(-0.34, -0.35, 0.15);
      rv.rotation.z = -0.14;
      ventGroup.add(lv, rv);
      specimenGroup.add(ventGroup);
      registerPart(ventGroup, 'ventricles', new THREE.Vector3(0, -0.65, 0.35));

      // Atria
      const atriaGroup = new THREE.Group();
      const la = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.52, 20, 16)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 }))
      );
      la.position.set(0.48, 0.58, -0.1);
      const ra = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.5, 20, 16)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.4 }))
      );
      ra.position.set(-0.5, 0.55, 0.08);
      atriaGroup.add(la, ra);
      specimenGroup.add(atriaGroup);
      registerPart(atriaGroup, 'atria', new THREE.Vector3(0, 0.55, 0.3));

      // Aortic Arch curve
      const aortaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.2, 0.55, 0),
        new THREE.Vector3(0.35, 1.42, 0),
        new THREE.Vector3(-0.18, 1.55, -0.15),
        new THREE.Vector3(-0.22, 0.85, -0.45),
      ]);
      const aorta = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(aortaCurve, 28, 0.2, 14, false)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 }))
      );
      specimenGroup.add(aorta);
      registerPart(aorta, 'aorta', new THREE.Vector3(0.2, 0.9, 0));

      // Pulmonary Trunk
      const pulmCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.24, 0.25, 0.32),
        new THREE.Vector3(-0.12, 1.05, 0.26),
        new THREE.Vector3(-0.78, 1.15, 0.05),
      ]);
      const pulm = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(pulmCurve, 22, 0.16, 12, false)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35 }))
      );
      specimenGroup.add(pulm);
      registerPart(pulm, 'pulmonary', new THREE.Vector3(-0.6, 0.65, 0.45));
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
        registerPart(rung, isGC ? 'base_gc' : 'base_at', new THREE.Vector3(isGC ? 0.55 : -0.4, 0, 0.45));
      }
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.6;
    controls.maxDistance = 12;
    controls.target.set(0, 0, 0);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentExplode = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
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
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const delta = Math.min(0.08, clock.getDelta() || 0.016);
        const targetExplode = explodeTargetRef.current;
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 7, delta);
        const stillExploding = Math.abs(currentExplode - targetExplode) > 0.005;

        for (const item of explodableItems) {
          item.obj.position
            .copy(item.basePos)
            .addScaledVector(item.offsetDir, currentExplode);
        }

        const activeId = selectedPartRef.current;
        for (const obj of clickableMeshes) {
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat && 'emissive' in mat) {
            const isSelected = obj.userData.partId === activeId;
            mat.emissive.setHex(isSelected ? 0x38bdf8 : 0x000000);
            mat.emissiveIntensity = isSelected ? 0.38 : 0;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const finishFrame = () => {
          renderBusy = false;
          if (renderDirty || stillExploding) {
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
    resetCameraFnRef.current = () => {
      camera.position.set(0, 2.4, 7.2);
      controls.target.set(0, 0, 0);
      controls.update();
      requestRender();
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Dragging camera, not clicking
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
      if (!mountRef.current) return;
      const w = Math.max(300, mountRef.current.clientWidth || 540);
      const h = Math.max(260, mountRef.current.clientHeight || 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('change', handleControlChange);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [specimen, resetCounter]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-700/60 bg-slate-950">
      <div
        ref={mountRef}
        data-testid="biolab-3d-canvas-host"
        className="w-full h-[320px] sm:h-[380px] cursor-grab active:cursor-grabbing"
      />

      {/* Top Left Minimal Instruction */}
      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-[11px] font-semibold text-slate-200 pointer-events-none">
        Drag to rotate &middot; Scroll to zoom &middot; Click any structure to inspect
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExplodeLevel(0);
              resetCameraFnRef.current?.();
              setResetCounter((c) => c + 1);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset View</span>
          </button>
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-semibold whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5" />
            Interactive 3D
          </span>
        </div>
      </div>
    </div>
  );
};
