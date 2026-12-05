import * as THREE from 'three';
import { WireColor } from '../../types/circuit';
import { WIRE_COLOR_HEX } from '../boardLayout';

export interface Dkt3DMaterialLibrary {
  chassisAluminum: THREE.MeshStandardMaterial;
  chassisSideTrim: THREE.MeshStandardMaterial;
  rubberFoot: THREE.MeshStandardMaterial;
  deskSurface: THREE.MeshStandardMaterial;
  deckFace: THREE.MeshStandardMaterial;
  brushedChrome: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  knurledKnob: THREE.MeshStandardMaterial;
  goldJack: THREE.MeshStandardMaterial;
  jackBore: THREE.MeshStandardMaterial;
  zifBaseBezel: THREE.MeshStandardMaterial;
  zifBody: THREE.MeshStandardMaterial;
  zifCavity: THREE.MeshStandardMaterial;
  zifGoldContact: THREE.MeshStandardMaterial;
  zifLeverKnobTeal: THREE.MeshStandardMaterial;
  zifDropTargetRing: THREE.MeshBasicMaterial;
  dipEpoxySide: THREE.MeshStandardMaterial;
  dipLeadSilver: THREE.MeshStandardMaterial;
  powerCollarRed: THREE.MeshStandardMaterial;
  powerCollarBlack: THREE.MeshStandardMaterial;
  jackCollarBlue: THREE.MeshStandardMaterial;
  jackCollarGreen: THREE.MeshStandardMaterial;
  jackCollarYellow: THREE.MeshStandardMaterial;
  switchHousing: THREE.MeshStandardMaterial;
  rockerSideOn: THREE.MeshStandardMaterial;
  rockerSideOff: THREE.MeshStandardMaterial;
  buttonSide: THREE.MeshStandardMaterial;
  buttonCapAccent: THREE.MeshStandardMaterial;
  sevenSegBody: THREE.MeshStandardMaterial;
  dustbinBody: THREE.MeshStandardMaterial;
  dustbinLid: THREE.MeshStandardMaterial;
  dustbinHoverRing: THREE.MeshBasicMaterial;
  hoverRing: THREE.MeshBasicMaterial;
  wireMaterials: Record<WireColor, THREE.MeshPhysicalMaterial>;
  wireBootMaterials: Record<WireColor, THREE.MeshStandardMaterial>;
  wireSelectedMaterial: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

export function createDkt3DMaterials(
  deckTexture: THREE.CanvasTexture,
  brushedBump: THREE.CanvasTexture
): Dkt3DMaterialLibrary {
  const allMaterials: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    allMaterials.push(m);
    return m;
  };

  const chassisAluminum = reg(
    new THREE.MeshStandardMaterial({
      color: 0x353e49,
      roughness: 0.32,
      metalness: 0.8,
      bumpMap: brushedBump,
      bumpScale: 0.008,
    })
  );

  const chassisSideTrim = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1b2129,
      roughness: 0.65,
      metalness: 0.24,
    })
  );

  const rubberFoot = reg(
    new THREE.MeshStandardMaterial({
      color: 0x111418,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const deskSurface = reg(
    new THREE.MeshStandardMaterial({
      color: 0x181c22,
      roughness: 0.86,
      metalness: 0.06,
    })
  );

  // No bumpMap on deckFace so the 3x 4K silkscreen text remains razor-sharp without specular blur
  const deckFace = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: deckTexture,
      roughness: 0.68,
      metalness: 0.06,
    })
  );

  const brushedChrome = reg(
    new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.15,
      metalness: 0.94,
    })
  );

  const darkSteel = reg(
    new THREE.MeshStandardMaterial({
      color: 0x3d4753,
      roughness: 0.36,
      metalness: 0.82,
    })
  );

  const knurledKnob = reg(
    new THREE.MeshStandardMaterial({
      color: 0x262d36,
      roughness: 0.42,
      metalness: 0.68,
      bumpMap: brushedBump,
      bumpScale: 0.014,
    })
  );

  const goldJack = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe4b84d,
      roughness: 0.18,
      metalness: 0.93,
    })
  );

  const jackBore = reg(
    new THREE.MeshStandardMaterial({
      color: 0x06080b,
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  // Dark molded outer base frame around the Textool teal ZIF socket
  const zifBaseBezel = reg(
    new THREE.MeshStandardMaterial({
      color: 0x141920,
      roughness: 0.62,
      metalness: 0.1,
    })
  );

  // Authentic Textool Teal-Green molded glass-filled thermoplastic body (#1E968D)
  const zifBody = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1e968d,
      roughness: 0.42,
      metalness: 0.06,
    })
  );

  const zifCavity = reg(
    new THREE.MeshStandardMaterial({
      color: 0x0d4742,
      roughness: 0.78,
      metalness: 0.04,
    })
  );

  const zifGoldContact = reg(
    new THREE.MeshStandardMaterial({
      color: 0xd8ab44,
      roughness: 0.22,
      metalness: 0.92,
    })
  );

  // Matching Textool Teal-Green ovoid knob on the cam-lock lever tip
  const zifLeverKnobTeal = reg(
    new THREE.MeshStandardMaterial({
      color: 0x26b5aa,
      roughness: 0.34,
      metalness: 0.06,
    })
  );

  const zifDropTargetRing = reg(
    new THREE.MeshBasicMaterial({
      color: 0x2de380,
      transparent: true,
      opacity: 0.9,
    })
  );

  const dipEpoxySide = reg(
    new THREE.MeshStandardMaterial({
      color: 0x191c21,
      roughness: 0.62,
      metalness: 0.05,
    })
  );

  const dipLeadSilver = reg(
    new THREE.MeshStandardMaterial({
      color: 0xd0d9e3,
      roughness: 0.16,
      metalness: 0.94,
    })
  );

  const powerCollarRed = reg(
    new THREE.MeshStandardMaterial({
      color: 0xd63228,
      roughness: 0.36,
      metalness: 0.06,
    })
  );

  const powerCollarBlack = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1c2128,
      roughness: 0.45,
      metalness: 0.1,
    })
  );

  const jackCollarBlue = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1a62b8,
      roughness: 0.38,
      metalness: 0.06,
    })
  );

  const jackCollarGreen = reg(
    new THREE.MeshStandardMaterial({
      color: 0x169856,
      roughness: 0.38,
      metalness: 0.06,
    })
  );

  const jackCollarYellow = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe0b020,
      roughness: 0.38,
      metalness: 0.06,
    })
  );

  const switchHousing = reg(
    new THREE.MeshStandardMaterial({
      color: 0x12171d,
      roughness: 0.72,
      metalness: 0.14,
    })
  );

  // Distinct illuminated ON vs unlit OFF rocker switch side materials
  const rockerSideOn = reg(
    new THREE.MeshStandardMaterial({
      color: 0xd6241c,
      roughness: 0.32,
      metalness: 0.05,
      emissive: 0xa6100a,
      emissiveIntensity: 0.85,
    })
  );

  const rockerSideOff = reg(
    new THREE.MeshStandardMaterial({
      color: 0x232a32,
      roughness: 0.58,
      metalness: 0.06,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
    })
  );

  const buttonSide = reg(
    new THREE.MeshStandardMaterial({
      color: 0x252d37,
      roughness: 0.48,
      metalness: 0.16,
    })
  );

  const buttonCapAccent = reg(
    new THREE.MeshStandardMaterial({
      color: 0xd44622,
      roughness: 0.34,
      metalness: 0.08,
      emissive: 0x3b0f04,
      emissiveIntensity: 0.25,
    })
  );

  const sevenSegBody = reg(
    new THREE.MeshStandardMaterial({
      color: 0x0d1014,
      roughness: 0.46,
      metalness: 0.06,
    })
  );

  const dustbinBody = reg(
    new THREE.MeshStandardMaterial({
      color: 0x38424f,
      roughness: 0.34,
      metalness: 0.78,
      bumpMap: brushedBump,
      bumpScale: 0.008,
    })
  );

  const dustbinLid = reg(
    new THREE.MeshStandardMaterial({
      color: 0x232a33,
      roughness: 0.36,
      metalness: 0.72,
    })
  );

  const dustbinHoverRing = reg(
    new THREE.MeshBasicMaterial({
      color: 0xff4d2e,
      transparent: true,
      opacity: 0.92,
    })
  );

  const hoverRing = reg(
    new THREE.MeshBasicMaterial({
      color: 0xff6b2b,
      transparent: true,
      opacity: 0.9,
    })
  );

  const wireColors: WireColor[] = ['red', 'black', 'yellow', 'blue', 'green'];
  const wireMaterials = {} as Record<WireColor, THREE.MeshPhysicalMaterial>;
  const wireBootMaterials = {} as Record<WireColor, THREE.MeshStandardMaterial>;

  for (const c of wireColors) {
    const spec = WIRE_COLOR_HEX[c];
    // Supple satin-silicone lab test lead finish with subtle clearcoat sheen
    wireMaterials[c] = reg(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(spec.stroke),
        roughness: 0.36,
        metalness: 0.02,
        clearcoat: 0.28,
        clearcoatRoughness: 0.4,
      })
    );
    wireBootMaterials[c] = reg(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(spec.bootDark),
        roughness: 0.48,
        metalness: 0.05,
      })
    );
  }

  const wireSelectedMaterial = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xffae3d,
      roughness: 0.26,
      metalness: 0.08,
      clearcoat: 0.4,
      emissive: 0xd6500e,
      emissiveIntensity: 0.48,
    })
  );

  return {
    chassisAluminum,
    chassisSideTrim,
    rubberFoot,
    deskSurface,
    deckFace,
    brushedChrome,
    darkSteel,
    knurledKnob,
    goldJack,
    jackBore,
    zifBaseBezel,
    zifBody,
    zifCavity,
    zifGoldContact,
    zifLeverKnobTeal,
    zifDropTargetRing,
    dipEpoxySide,
    dipLeadSilver,
    powerCollarRed,
    powerCollarBlack,
    jackCollarBlue,
    jackCollarGreen,
    jackCollarYellow,
    switchHousing,
    rockerSideOn,
    rockerSideOff,
    buttonSide,
    buttonCapAccent,
    sevenSegBody,
    dustbinBody,
    dustbinLid,
    dustbinHoverRing,
    hoverRing,
    wireMaterials,
    wireBootMaterials,
    wireSelectedMaterial,
    dispose: () => {
      for (const m of allMaterials) {
        m.dispose();
      }
    },
  };
}
