import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + rad, -hh);
  shape.lineTo(hw - rad, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, -hh + rad);
  shape.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return shape;
}

function createConicRingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  // Fallback gradient for browsers without createConicGradient
  if (typeof ctx.createConicGradient === "function") {
    const grad = ctx.createConicGradient((200 * Math.PI) / 180, cx, cy);
    grad.addColorStop(0.0, "#ff3d8b");
    grad.addColorStop(0.16, "#ff5a5f");
    grad.addColorStop(0.32, "#ff8a3d");
    grad.addColorStop(0.5, "#ffb347");
    grad.addColorStop(0.68, "#ff8a3d");
    grad.addColorStop(0.84, "#ff5a5f");
    grad.addColorStop(1.0, "#ff3d8b");
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#ff3d8b");
    grad.addColorStop(0.35, "#ff5a5f");
    grad.addColorStop(0.65, "#ff8a3d");
    grad.addColorStop(1, "#ffb347");
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48
  );
  g.addColorStop(0, "rgba(10, 9, 8, 0.55)");
  g.addColorStop(0.55, "rgba(10, 9, 8, 0.18)");
  g.addColorStop(1, "rgba(10, 9, 8, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function remapExtrudeUVsToBounds(geometry: THREE.BufferGeometry, w: number, h: number) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x + w / 2) / w, (y + h / 2) / h);
  }
  uv.needsUpdate = true;
}

const _lookAtVec = new THREE.Vector3();

// Camera & pose keyframes matching the editorial robot design spec
const STATE_INTRO = {
  camZ: 11.6,
  camY: 1.1,
  lookY: 0.55,
  bodyYaw: -0.42,
  headYaw: -0.6,
  headPitch: 0.16,
  headRoll: 0.22,
};

const STATE_CLOSE = {
  camZ: 6.9,
  camY: 1.95,
  lookY: 1.72,
  bodyYaw: -0.2,
  headYaw: -0.06,
  headPitch: 0.04,
  headRoll: 0,
};

export function RobotCanvas() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement("canvas").getContext("webgl2");
        if (!gl) return true;
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    const scene = new THREE.Scene();

    // Procedural RoomEnvironment for ceramic clearcoat & metallic reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.9;
    pmremGenerator.dispose();
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(
      30,
      window.innerWidth / window.innerHeight,
      0.1,
      60
    );
    camera.position.set(0, STATE_INTRO.camY, STATE_INTRO.camZ);

    // 4-point warm ceramic studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xfff6ee, 0xd9d2c8, 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3e6, 1.7);
    keyLight.position.set(-3, 5, 4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.radius = 6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfff0e6, 1.2);
    rimLight.position.set(4, 2, -4);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xff9a6a, 2.2, 6);
    fillLight.position.set(-3.2, 1.2, 0.6);
    scene.add(fillLight);

    // Shared PBR materials
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const ringTexture = createConicRingTexture(maxAnisotropy);
    const contactShadowTex = createContactShadowTexture();

    const matShell = new THREE.MeshPhysicalMaterial({
      color: 0xeeebe6,
      roughness: 0.38,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
    });

    const matShellLight = new THREE.MeshPhysicalMaterial({
      color: 0xf8f6f2,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
    });

    const matDark = new THREE.MeshStandardMaterial({
      color: 0x1b1b1f,
      roughness: 0.55,
      metalness: 0.3,
    });

    const matDeepDark = new THREE.MeshStandardMaterial({
      color: 0x0f0f12,
      roughness: 0.48,
      metalness: 0.25,
    });

    const matPedestal = new THREE.MeshStandardMaterial({
      color: 0x2a2928,
      roughness: 0.9,
      metalness: 0.0,
    });

    const matRing = new THREE.MeshPhysicalMaterial({
      map: ringTexture,
      emissive: 0xffffff,
      emissiveMap: ringTexture,
      emissiveIntensity: 0.22,
      roughness: 0.5,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    });

    // Procedural 512px face canvas (eyes + blinking + quote mode fade)
    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = 512;
    faceCanvas.height = 512;
    const faceCtx = faceCanvas.getContext("2d")!;
    const faceTexture = new THREE.CanvasTexture(faceCanvas);
    faceTexture.colorSpace = THREE.SRGBColorSpace;
    faceTexture.anisotropy = maxAnisotropy;

    const matScreen = new THREE.MeshPhysicalMaterial({
      color: 0x050507,
      roughness: 0.12,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      emissive: 0xffffff,
      emissiveMap: faceTexture,
      emissiveIntensity: 1.6,
    });

    const ledColors = [0xff8a3d, 0xff5a5f, 0xff3d8b];
    const ledMaterials = ledColors.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 1.4,
          roughness: 0.25,
          metalness: 0.1,
        })
    );

    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometriesToDispose.push(g);
      return g;
    };

    const robotRoot = new THREE.Group();
    scene.add(robotRoot);

    const bodyGroup = new THREE.Group();
    robotRoot.add(bodyGroup);

    // ===== PEDESTAL =====
    const pedestalGeo = trackGeo(new THREE.BoxGeometry(1.7, 1.6, 1.7));
    const pedestal = new THREE.Mesh(pedestalGeo, matPedestal);
    pedestal.position.set(0, -2.22, 0);
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    scene.add(pedestal);

    const contactGeo = trackGeo(new THREE.PlaneGeometry(1.55, 1.55));
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, -1.415, 0);
    scene.add(contactShadow);

    // ===== HEAD (pivot at y = 0.78, center at +0.78 above pivot) =====
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.78, 0);
    bodyGroup.add(headPivot);

    const headCenter = new THREE.Group();
    headCenter.position.set(0, 0.78, 0);
    headPivot.add(headCenter);

    const skullGeo = trackGeo(new RoundedBoxGeometry(1.5, 1.42, 1.3, 4, 0.2));
    const skull = new THREE.Mesh(skullGeo, matShell);
    skull.castShadow = true;
    skull.receiveShadow = true;
    headCenter.add(skull);

    // Dark rear housing block
    const backGeo = trackGeo(new RoundedBoxGeometry(1.28, 1.14, 0.9, 3, 0.14));
    const backBlock = new THREE.Mesh(backGeo, matDark);
    backBlock.position.set(0, 0.02, -0.34);
    backBlock.castShadow = true;
    headCenter.add(backBlock);

    // Instanced tiny dark circuit bars scattered across back and top of rear housing
    const circuitGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.035, 0.035));
    const circuitCount = 26;
    const circuitMesh = new THREE.InstancedMesh(circuitGeo, matDeepDark, circuitCount);
    const dummy = new THREE.Object3D();
    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < circuitCount; i++) {
      if (i < 16) {
        // Rear face circuit details
        dummy.position.set(
          (nextRand() - 0.5) * 0.95,
          (nextRand() - 0.5) * 0.82,
          -0.8
        );
        dummy.rotation.set(0, 0, nextRand() > 0.5 ? 0 : Math.PI / 2);
        dummy.scale.set(0.65 + nextRand() * 1.1, 0.8 + nextRand() * 0.6, 1);
      } else {
        // Top ridge details
        dummy.position.set(
          (nextRand() - 0.5) * 0.9,
          0.605,
          -0.25 - nextRand() * 0.45
        );
        dummy.rotation.set(0, nextRand() > 0.5 ? 0 : Math.PI / 2, 0);
        dummy.scale.set(0.6 + nextRand() * 0.9, 1, 0.9 + nextRand() * 0.7);
      }
      dummy.updateMatrix();
      circuitMesh.setMatrixAt(i, dummy.matrix);
    }
    circuitMesh.instanceMatrix.needsUpdate = true;
    circuitMesh.computeBoundingSphere();
    headCenter.add(circuitMesh);

    // Extruded gradient face ring at z = 0.6 with remapped planar UVs
    const outerShape = createRoundedRectShape(1.5, 1.44, 0.3);
    const innerHole = createRoundedRectShape(1.08, 1.02, 0.2);
    outerShape.holes.push(innerHole);
    const ringGeo = trackGeo(
      new THREE.ExtrudeGeometry(outerShape, {
        depth: 0.1,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 4,
        curveSegments: 16,
      })
    );
    remapExtrudeUVsToBounds(ringGeo, 1.56, 1.5);
    const ringMesh = new THREE.Mesh(ringGeo, matRing);
    ringMesh.position.set(0, 0, 0.6);
    ringMesh.castShadow = true;
    headCenter.add(ringMesh);

    // Inner shell-light bezel frame at z = 0.62
    const bezelOuter = createRoundedRectShape(1.12, 1.06, 0.22);
    const bezelHole = createRoundedRectShape(0.92, 0.86, 0.16);
    bezelOuter.holes.push(bezelHole);
    const bezelGeo = trackGeo(
      new THREE.ExtrudeGeometry(bezelOuter, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 3,
        curveSegments: 12,
      })
    );
    const bezelMesh = new THREE.Mesh(bezelGeo, matShellLight);
    bezelMesh.position.set(0, 0, 0.62);
    headCenter.add(bezelMesh);

    // Glossy black screen plate at z = 0.66
    const screenShape = createRoundedRectShape(0.92, 0.86, 0.16);
    const screenGeo = trackGeo(new THREE.ShapeGeometry(screenShape, 16));
    remapExtrudeUVsToBounds(screenGeo, 0.92, 0.86);
    const screenMesh = new THREE.Mesh(screenGeo, matScreen);
    screenMesh.position.set(0, 0, 0.675);
    headCenter.add(screenMesh);

    // Ear cylinders with caps + right-side dark cable loop
    const earGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 24));
    const earCapGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 20));
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, matShellLight);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(side * 0.78, 0.02, 0.02);
      ear.castShadow = true;
      headCenter.add(ear);

      const cap = new THREE.Mesh(earCapGeo, matDark);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(side * 0.87, 0.02, 0.02);
      headCenter.add(cap);
    });

    const cableGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.026, 12, 24, Math.PI));
    const cable = new THREE.Mesh(cableGeo, matDeepDark);
    cable.position.set(0.84, -0.18, 0.0);
    cable.rotation.set(0, Math.PI / 2, Math.PI);
    headCenter.add(cable);

    // ===== NECK =====
    const neckGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.26, 0.28, 20));
    const neck = new THREE.Mesh(neckGeo, matDark);
    neck.position.set(0, 0.68, 0);
    neck.castShadow = true;
    bodyGroup.add(neck);

    // ===== TORSO =====
    const torsoGeo = trackGeo(new RoundedBoxGeometry(1.22, 1.12, 0.92, 4, 0.24));
    const torso = new THREE.Mesh(torsoGeo, matShell);
    torso.position.set(0, 0.06, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Shell-light chest-top slab
    const chestSlabGeo = trackGeo(new RoundedBoxGeometry(0.92, 0.42, 0.2, 3, 0.08));
    const chestSlab = new THREE.Mesh(chestSlabGeo, matShellLight);
    chestSlab.position.set(0, 0.3, 0.42);
    chestSlab.castShadow = true;
    bodyGroup.add(chestSlab);

    // Three gradient chest LEDs
    const ledGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 16));
    ledMaterials.forEach((mat, idx) => {
      const led = new THREE.Mesh(ledGeo, mat);
      led.rotation.x = Math.PI / 2;
      led.position.set(-0.22 + idx * 0.11, 0.3, 0.525);
      bodyGroup.add(led);
    });

    // Two dark vertical chest slots with dark half-torus lips above them
    const slotGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.24, 0.06));
    const lipGeo = trackGeo(new THREE.TorusGeometry(0.06, 0.018, 10, 16, Math.PI));
    [-0.22, 0.22].forEach((xPos) => {
      const slot = new THREE.Mesh(slotGeo, matDeepDark);
      slot.position.set(xPos, -0.14, 0.45);
      bodyGroup.add(slot);

      const lip = new THREE.Mesh(lipGeo, matDark);
      lip.position.set(xPos, -0.02, 0.465);
      bodyGroup.add(lip);
    });

    // Dark pelvis
    const pelvisGeo = trackGeo(new RoundedBoxGeometry(0.86, 0.28, 0.66, 3, 0.1));
    const pelvis = new THREE.Mesh(pelvisGeo, matDark);
    pelvis.position.set(0, -0.56, 0);
    pelvis.castShadow = true;
    bodyGroup.add(pelvis);

    // ===== ARMS =====
    const armGroups: { shoulder: THREE.Group; forearm: THREE.Group; side: number }[] = [];
    const jointBallGeo = trackGeo(new THREE.SphereGeometry(0.14, 18, 18));
    const upperArmGeo = trackGeo(new RoundedBoxGeometry(0.26, 0.48, 0.26, 3, 0.09));
    const elbowBallGeo = trackGeo(new THREE.SphereGeometry(0.115, 16, 16));
    const forearmGeo = trackGeo(new RoundedBoxGeometry(0.24, 0.4, 0.24, 3, 0.08));
    const handGeo = trackGeo(new RoundedBoxGeometry(0.22, 0.24, 0.2, 3, 0.06));
    const thumbGeo = trackGeo(new RoundedBoxGeometry(0.09, 0.13, 0.09, 2, 0.035));

    [-1, 1].forEach((side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.72, 0.34, 0);
      shoulder.rotation.z = side * 0.16;
      bodyGroup.add(shoulder);

      const sBall = new THREE.Mesh(jointBallGeo, matDark);
      sBall.castShadow = true;
      shoulder.add(sBall);

      const upper = new THREE.Mesh(upperArmGeo, matShell);
      upper.position.set(0, -0.26, 0);
      upper.castShadow = true;
      shoulder.add(upper);

      const forearm = new THREE.Group();
      forearm.position.set(0, -0.54, 0);
      forearm.rotation.x = -0.35;
      shoulder.add(forearm);

      const eBall = new THREE.Mesh(elbowBallGeo, matDark);
      eBall.castShadow = true;
      forearm.add(eBall);

      const fMesh = new THREE.Mesh(forearmGeo, matShell);
      fMesh.position.set(0, -0.22, 0);
      fMesh.castShadow = true;
      forearm.add(fMesh);

      const hand = new THREE.Mesh(handGeo, matShellLight);
      hand.position.set(0, -0.49, 0.02);
      hand.castShadow = true;
      forearm.add(hand);

      const thumb = new THREE.Mesh(thumbGeo, matDark);
      thumb.position.set(-side * 0.1, -0.46, 0.1);
      forearm.add(thumb);

      armGroups.push({ shoulder, forearm, side });
    });

    // ===== LEGS =====
    const hipBallGeo = trackGeo(new THREE.SphereGeometry(0.14, 16, 16));
    const legGeo = trackGeo(new RoundedBoxGeometry(0.32, 0.48, 0.34, 3, 0.1));
    const ankleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16));
    const footGeo = trackGeo(new RoundedBoxGeometry(0.36, 0.18, 0.5, 3, 0.07));

    [-0.28, 0.28].forEach((xPos) => {
      const hip = new THREE.Mesh(hipBallGeo, matDark);
      hip.position.set(xPos, -0.7, 0);
      bodyGroup.add(hip);

      const leg = new THREE.Mesh(legGeo, matShell);
      leg.position.set(xPos, -0.98, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      bodyGroup.add(leg);

      const ankle = new THREE.Mesh(ankleGeo, matDark);
      ankle.position.set(xPos, -1.24, 0);
      bodyGroup.add(ankle);

      const foot = new THREE.Mesh(footGeo, matShellLight);
      foot.position.set(xPos, -1.33, 0.08);
      foot.castShadow = true;
      foot.receiveShadow = true;
      bodyGroup.add(foot);
    });

    // Pre-compile shaders on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ===== FACE RENDERER =====
    let isQuoteMode = false;
    let faceFadeAlpha = 1.0;
    let nextBlinkAt = 2.6 + Math.random() * 2.5;
    let blinkStart = -1;

    const drawFace = (nowSec: number, quoteActive: boolean) => {
      if (quoteActive !== isQuoteMode) {
        isQuoteMode = quoteActive;
        faceFadeAlpha = 0.05;
      } else if (faceFadeAlpha < 1) {
        faceFadeAlpha = Math.min(1, faceFadeAlpha + 0.05);
      }

      let blinkScaleY = 1;
      if (!isQuoteMode && !prefersReducedMotion) {
        if (nowSec >= nextBlinkAt && blinkStart < 0) {
          blinkStart = nowSec;
        }
        if (blinkStart >= 0) {
          const dt = nowSec - blinkStart;
          if (dt < 0.09) {
            blinkScaleY = lerp(1, 0.1, dt / 0.09);
          } else if (dt < 0.18) {
            blinkScaleY = lerp(0.1, 1, (dt - 0.09) / 0.09);
          } else {
            blinkStart = -1;
            nextBlinkAt = nowSec + 2.5 + Math.random() * 3.0;
          }
        }
      }

      faceCtx.fillStyle = "#000000";
      faceCtx.fillRect(0, 0, 512, 512);

      faceCtx.save();
      faceCtx.globalAlpha = faceFadeAlpha;
      faceCtx.fillStyle = "#ffffff";
      faceCtx.shadowColor = "rgba(255, 255, 255, 0.9)";
      faceCtx.shadowBlur = 18;

      if (isQuoteMode) {
        faceCtx.font = '900 560px "Arial Black", "Arial", sans-serif';
        faceCtx.textAlign = "center";
        faceCtx.textBaseline = "middle";
        faceCtx.fillText("“", 256, 395);
      } else {
        // Left eye
        faceCtx.beginPath();
        faceCtx.ellipse(196, 262, 30, 38 * blinkScaleY, 0, 0, Math.PI * 2);
        faceCtx.fill();

        // Right eye
        faceCtx.beginPath();
        faceCtx.ellipse(316, 252, 30, 38 * blinkScaleY, 0, 0, Math.PI * 2);
        faceCtx.fill();
      }
      faceCtx.restore();
      faceTexture.needsUpdate = true;
    };

    drawFace(0, false);

    // ===== POINTER & SCROLL STATE =====
    let targetPtrX = 0;
    let targetPtrY = 0;
    let ptrX = 0;
    let ptrY = 0;
    let smoothP = Math.min(2, Math.max(0, window.scrollY / Math.max(1, window.innerHeight)));

    const onPointerMove = (e: PointerEvent) => {
      targetPtrX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetPtrY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // ===== ANIMATION LOOP (software-WebGL safe pacing) =====
    let frameId = 0;
    let disposed = false;
    const startMs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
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

    const tick = () => {
      if (disposed) return;

      const t = (performance.now() - startMs) * 0.001;
      const rawP = Math.min(2, Math.max(0, window.scrollY / Math.max(1, window.innerHeight)));
      smoothP += (rawP - smoothP) * 0.08;

      ptrX += (targetPtrX - ptrX) * 0.06;
      ptrY += (targetPtrY - ptrY) * 0.06;

      // Blend Intro (0) -> Product/Skills (1) -> Reviews/Projects (2)
      const k = easeInOutCubic(Math.min(1, smoothP));
      const isNarrow = window.innerWidth < 900;
      const zScale = isNarrow ? 1.25 : 1;

      const camZ = lerp(STATE_INTRO.camZ, STATE_CLOSE.camZ, k) * zScale;
      const camY = lerp(STATE_INTRO.camY, STATE_CLOSE.camY, k);
      const lookY = lerp(STATE_INTRO.lookY, STATE_CLOSE.lookY, k);

      // Shift robot subtly right on desktop so left editorial copy never fights it
      const robotOffsetX = isNarrow ? 0 : lerp(0.25, 0.35, k);
      robotRoot.position.x = robotOffsetX;
      pedestal.position.x = robotOffsetX;
      contactShadow.position.x = robotOffsetX;

      camera.position.set(ptrX * 0.25, camY - ptrY * 0.1, camZ);
      _lookAtVec.set(robotOffsetX * 0.3, lookY, 0);
      camera.lookAt(_lookAtVec);

      const idleAmp = prefersReducedMotion ? 0 : 1;
      bodyGroup.position.y = Math.sin(t * 1.4) * 0.02 * idleAmp;
      bodyGroup.rotation.y =
        lerp(STATE_INTRO.bodyYaw, STATE_CLOSE.bodyYaw, k) + ptrX * 0.12;

      headPivot.rotation.y =
        lerp(STATE_INTRO.headYaw, STATE_CLOSE.headYaw, k) + ptrX * 0.45;
      headPivot.rotation.x =
        lerp(STATE_INTRO.headPitch, STATE_CLOSE.headPitch, k) +
        ptrY * 0.18 +
        Math.sin(t * 0.9) * 0.02 * idleAmp;
      headPivot.rotation.z =
        lerp(STATE_INTRO.headRoll, STATE_CLOSE.headRoll, k) +
        Math.sin(t * 0.7) * 0.02 * idleAmp;

      for (let i = 0; i < armGroups.length; i++) {
        const a = armGroups[i];
        a.shoulder.rotation.x = Math.sin(t * 1.4 + a.side) * 0.05 * idleAmp;
        a.forearm.rotation.x = -0.35 + Math.sin(t * 1.4 + a.side + 0.5) * 0.06 * idleAmp;
      }

      drawFace(t, smoothP > 1.55);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);

      geometriesToDispose.forEach((g) => g.dispose());
      matShell.dispose();
      matShellLight.dispose();
      matDark.dispose();
      matDeepDark.dispose();
      matPedestal.dispose();
      matRing.dispose();
      matScreen.dispose();
      contactMat.dispose();
      ledMaterials.forEach((m) => m.dispose());
      ringTexture.dispose();
      faceTexture.dispose();
      contactShadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  if (contextLost) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none flex items-center justify-center"
      >
        <div className="w-40 h-40 rounded-3xl border border-[#141414]/15 bg-[#eeebe6]/70" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-[1] pointer-events-none"
    />
  );
}
