import * as THREE from 'three';
import {
  ALL_ZIF_SOCKETS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  getLedColX,
  getSwitchX,
  getTopRowLayout,
  getZifLayout,
} from '../boardLayout';
import {
  buildHistorySquareWavePath,
  buildPeriodicSquareWavePath,
  WaveTransitionSample,
} from '../waveformEngine';

/**
 * Generates an ultra-crisp 3x high-DPI procedural silkscreen texture (4200x2580)
 * for the DKT front panel deck, matching every physical module frame, pin numbering,
 * centered 7-seg layout, compact Textool ZIF bay silkscreen, power rail, and legend.
 */
export function createDeckSilkscreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const scale = 3;
  const w = BOARD_WIDTH * scale;
  const h = BOARD_HEIGHT * scale;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Satin dark anodized slate powder-coat base with subtle brushed grain
  const bgGrad = ctx.createLinearGradient(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
  bgGrad.addColorStop(0, '#1C232B');
  bgGrad.addColorStop(0.5, '#161C23');
  bgGrad.addColorStop(1, '#11161C');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

  // Subtle horizontal brushed-anodized micro-lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.015)';
  ctx.lineWidth = 1;
  for (let y = 2; y < BOARD_HEIGHT; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(BOARD_WIDTH, y);
    ctx.stroke();
  }

  // Helper to render high-contrast silkscreen text with dark outline halo for 100% 3D legibility
  const drawCrispText = (
    text: string,
    x: number,
    y: number,
    fill = '#F8FAFC',
    stroke = 'rgba(5, 8, 12, 0.94)',
    strokeW = 2.5
  ) => {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  // Outer machined chassis recess frame
  ctx.strokeStyle = 'rgba(220, 230, 240, 0.24)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, 14, 14, BOARD_WIDTH - 28, BOARD_HEIGHT - 28, 10);
  ctx.stroke();

  // Header brand bar
  ctx.fillStyle = '#FF5A1F';
  ctx.fillRect(30, 21, 4.5, 14);
  ctx.font = '700 13px "IBM Plex Mono", monospace';
  drawCrispText('LOGICBENCH · DT-1004 DIGITAL IC TRAINER', 42, 33, '#FFFFFF');

  ctx.font = '700 10.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  drawCrispText(
    '+5.0V DC REGULATED · 1.0A · TTL / CMOS LAB BENCH',
    BOARD_WIDTH - 34,
    33,
    '#E2EBF3'
  );
  ctx.textAlign = 'left';

  // Header hairline divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(26, 41);
  ctx.lineTo(BOARD_WIDTH - 26, 41);
  ctx.stroke();

  const topRow = getTopRowLayout(BOARD_WIDTH);

  // Helper to draw crisp silkscreen panel frame + high-contrast header
  const drawPanelBox = (
    x: number,
    y: number,
    pw: number,
    ph: number,
    title: string,
    rightTag?: string
  ) => {
    ctx.fillStyle = 'rgba(10, 14, 19, 0.56)';
    roundRect(ctx, x, y, pw, ph, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(205, 218, 232, 0.34)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Header bar background strip for maximum title legibility
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    roundRect(ctx, x + 2, y + 2, pw - 4, 19, 4);
    ctx.fill();

    ctx.font = '700 10.5px "IBM Plex Mono", monospace';
    drawCrispText(title, x + 10, y + 15.5, '#FFFFFF');

    if (rightTag) {
      ctx.font = '700 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'right';
      drawCrispText(rightTag, x + pw - 10, y + 15.5, '#D5E2EE');
      ctx.textAlign = 'left';
    }
  };

  // 1. Power Supply panel
  drawPanelBox(
    topRow.power.x,
    topRow.power.y,
    topRow.power.width,
    topRow.power.height,
    'POWER SUPPLY',
    '+5V REG'
  );
  ctx.font = '700 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  drawCrispText('MAINS', topRow.power.x + 36, 157, '#F1F5F9');
  drawCrispText('+5V', topRow.power.x + 88, 157, '#6FF5A8');
  drawCrispText('FLT', topRow.power.x + 124, 157, '#FF8880');
  ctx.textAlign = 'left';

  ctx.font = '700 9.5px "IBM Plex Mono", monospace';
  drawCrispText('+5V: Top of each Soc', topRow.power.x + 11, 179, '#E5EEF7');
  drawCrispText('GND: Bot of each Soc', topRow.power.x + 11, 194, '#E5EEF7');
  ctx.font = '600 8.8px "IBM Plex Mono", monospace';
  drawCrispText('TTL / CMOS · 5.0V · 1.0A', topRow.power.x + 11, 211, '#B8CADB');

  // 2. Clock & Pulse Generator panel (detailed instrument legends)
  drawPanelBox(
    topRow.clock.x,
    topRow.clock.y,
    topRow.clock.width,
    topRow.clock.height,
    'CLOCK & PULSE GENERATOR',
    'TTL 5V'
  );
  ctx.font = '700 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  drawCrispText('CLK', topRow.clock.clkX, 92, '#FFFFFF');
  drawCrispText('~CLK', topRow.clock.clkNX, 92, '#FFFFFF');
  drawCrispText('PULSE', topRow.clock.pulseX, 170, '#FFFFFF');

  ctx.font = '700 8.5px "IBM Plex Mono", monospace';
  drawCrispText('WAVEFORM MONITOR', topRow.clock.scopeX + 46, 111, '#D8E6F2');
  drawCrispText('FREQ', topRow.clock.x + 114, 161, '#E6EFF8');
  drawCrispText('CLOCK TRIG', topRow.clock.x + 48, 162, '#E6EFF8');
  ctx.textAlign = 'left';

  // 3. Redesigned 7-Segment Display panel (Centered Display Window + Surrounding Jacks)
  drawPanelBox(
    topRow.display.x,
    topRow.display.y,
    topRow.display.width,
    topRow.display.height,
    '7-SEG DISPLAY',
    'LTS542'
  );
  ctx.textAlign = 'center';
  ctx.font = '700 8.5px "IBM Plex Mono", monospace';
  drawCrispText('BCD TO DECIMAL', topRow.display.centerX, 176, '#CBD8E6');

  // Left vertical column labels: a, b, c, d (placed cleanly to the right of left-column jacks)
  const leftSegLabels = ['a', 'b', 'c', 'd'];
  ctx.font = '700 10.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  leftSegLabels.forEach((lbl, idx) => {
    drawCrispText(
      lbl,
      topRow.display.leftColX + 12,
      topRow.display.sideRowYs[idx] + 3.5,
      '#FFE878'
    );
  });

  // Bottom horizontal row labels: e, f, g, dp (placed directly above bottom-row jacks)
  const bottomSegLabels = ['e', 'f', 'g', 'dp'];
  ctx.textAlign = 'center';
  bottomSegLabels.forEach((lbl, idx) => {
    drawCrispText(
      lbl,
      topRow.display.bottomColXs[idx],
      topRow.display.bottomRowY - 11.5,
      '#FFE878'
    );
  });

  // Right vertical column labels: CA (+5V) at top, followed by B, C, D reference terminals
  const rightSegLabels = ['CA', 'B', 'C', 'D'];
  ctx.textAlign = 'right';
  rightSegLabels.forEach((lbl, idx) => {
    drawCrispText(
      lbl,
      topRow.display.rightColX - 12,
      topRow.display.sideRowYs[idx] + 3.5,
      idx === 0 ? '#78F5B2' : '#C8E6D6'
    );
  });
  ctx.textAlign = 'left';

  // 4. Digital Output Monitor (L0-L15)
  drawPanelBox(
    topRow.leds.x,
    topRow.leds.y,
    topRow.leds.width,
    topRow.leds.height,
    'DIGITAL OUTPUT MONITOR (L0 – L15)',
    'RED LED · TTL'
  );
  ctx.font = '700 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 8);
    const col = i % 8;
    const lx = getLedColX(col, topRow.leds);
    const ly = row === 0 ? topRow.leds.row0JackY + 19 : topRow.leds.row1JackY + 19;
    drawCrispText(`L${i}`, lx, ly, '#FFFFFF');
  }
  ctx.textAlign = 'left';

  // 5. IC Dustbin panel
  drawPanelBox(
    topRow.dustbin.x,
    topRow.dustbin.y,
    topRow.dustbin.width,
    topRow.dustbin.height,
    'IC DUSTBIN'
  );
  ctx.font = '700 9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  drawCrispText('DROP UNLOCKED IC', topRow.dustbin.centerX, 209, '#FFC8B8');
  ctx.textAlign = 'left';

  // 6. Five Authentic Textool ZIF Socket Bays
  for (const sockId of ALL_ZIF_SOCKETS) {
    const zif = getZifLayout(sockId, BOARD_WIDTH);
    const sockNum = sockId.replace('ZIF', '');
    const zifCenterX = zif.baseX + zif.width / 2;
    drawPanelBox(
      zif.baseX,
      zif.topY,
      zif.width,
      zif.height,
      `SOC-${sockNum} · ${zif.maxPins}-PIN`,
      'ZIF LOCK'
    );

    // Subtle PCB copper trace lines fanning from outer blue banana jacks to compact central Textool ZIF pins
    ctx.strokeStyle = 'rgba(130, 175, 215, 0.22)';
    ctx.lineWidth = 1.15;
    for (let i = 0; i < zif.rows; i++) {
      const jackY = zif.pinStartY + i * zif.pinStepY;
      const zifSlotY = zif.zifPinStartY + i * zif.zifPinStepY;

      // Left trace: outer jack -> inner elbow -> ZIF pin slot
      ctx.beginPath();
      ctx.moveTo(zif.leftTermX + 10, jackY);
      ctx.lineTo(zif.leftTermX + 27, jackY);
      ctx.lineTo(zif.bodyX - 4, zifSlotY);
      ctx.lineTo(zif.bodyX + 4, zifSlotY);
      ctx.stroke();

      // Right trace: outer jack -> inner elbow -> ZIF pin slot
      ctx.beginPath();
      ctx.moveTo(zif.rightTermX - 10, jackY);
      ctx.lineTo(zif.rightTermX - 27, jackY);
      ctx.lineTo(zif.bodyX + zif.bodyW + 4, zifSlotY);
      ctx.lineTo(zif.bodyX + zif.bodyW - 4, zifSlotY);
      ctx.stroke();
    }

    // Centerline +5V and GND silkscreen matching hardware reference photos:
    // "+ 5V" directly below the top red jack; "GND" directly above the bottom green jack
    ctx.font = '700 10.5px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    drawCrispText('+ 5V', zifCenterX, zif.vccY + 21, '#FF8B80');
    drawCrispText('GND', zifCenterX, zif.gndY - 13, '#7AF0B0');

    // High-contrast pin numbers along both outer blue jack columns
    ctx.font = '700 10.8px "IBM Plex Mono", monospace';
    for (let i = 0; i < zif.rows; i++) {
      const py = zif.pinStartY + i * zif.pinStepY;
      ctx.textAlign = 'left';
      drawCrispText(String(i + 1), zif.leftTermX + 13.5, py + 3.5, '#FFFFFF');
      ctx.textAlign = 'right';
      drawCrispText(String(zif.maxPins - i), zif.rightTermX - 13.5, py + 3.5, '#FFFFFF');
    }
    ctx.textAlign = 'left';
  }

  // 7. Bottom Input Switches Panel (SW0 - SW15) with nibble dividers & 1 HI / 0 LO markings
  drawPanelBox(
    24,
    670,
    BOARD_WIDTH - 48,
    168,
    'DIGITAL INPUT SWITCHES (SW0 – SW15)',
    '0V LO / +5V HI'
  );
  ctx.font = '700 10.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i < 16; i++) {
    const sx = getSwitchX(i, BOARD_WIDTH);
    drawCrispText(`SW${i}`, sx, 825, '#FFFFFF');

    // Subtle nibble separator line between groups of 4 switches
    if (i === 3 || i === 7 || i === 11) {
      const nextSx = getSwitchX(i + 1, BOARD_WIDTH);
      const midX = (sx + nextSx) / 2;
      ctx.strokeStyle = 'rgba(195, 210, 226, 0.2)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(midX, 694);
      ctx.lineTo(midX, 828);
      ctx.stroke();
    }
  }
  ctx.font = '700 9.5px "IBM Plex Mono", monospace';
  drawCrispText('1', 38, 742, '#7AF0B0');
  drawCrispText('0', 38, 792, '#CBD8E6');
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an authentic high-DPI procedural top-face texture (384x768) for the
 * Textool Teal-Green ZIF Socket matching the real DKT trainer board hardware:
 * - Teal-green molded body (#1E968D) with beveled edge highlight
 * - Central recessed longitudinal rectangular trough between the two pin columns
 * - Dual columns of rectangular dual-wiping pin entry slots with internal metallic spring contacts
 * - Top and bottom silver slotted faceplate mounting screws & TEXTOOL branding
 */
export function createTextoolZifTopTexture(
  rows: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const w = 384;
  const h = 768;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Molded Textool Teal-Green thermoplastic body gradient
  const bodyGrad = ctx.createLinearGradient(0, 0, w, h);
  bodyGrad.addColorStop(0, '#2BB5AA');
  bodyGrad.addColorStop(0.5, '#1E968D');
  bodyGrad.addColorStop(1, '#14756D');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle top-left bevel highlight & bottom-right shadow
  ctx.strokeStyle = 'rgba(180, 255, 248, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // 2. Central recessed longitudinal rectangular trough between pin columns
  const troughX = 152;
  const troughY = 92;
  const troughW = 80;
  const troughH = h - 184;
  const troughGrad = ctx.createLinearGradient(troughX, 0, troughX + troughW, 0);
  troughGrad.addColorStop(0, '#0D4742');
  troughGrad.addColorStop(0.5, '#135E58');
  troughGrad.addColorStop(1, '#187069');
  ctx.fillStyle = troughGrad;
  roundRect(ctx, troughX, troughY, troughW, troughH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 28, 26, 0.75)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 3. Top & Bottom silver slotted faceplate screws on the teal ZIF body
  const drawSlottedScrew = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = '#092E2B';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fill();

    const sGrad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 2, cx, cy, r);
    sGrad.addColorStop(0, '#F8FAFC');
    sGrad.addColorStop(0.55, '#B8C4D0');
    sGrad.addColorStop(1, '#64707D');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Diagonal screw drive slot
    ctx.strokeStyle = '#1E242B';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.65, cy - r * 0.35);
    ctx.lineTo(cx + r * 0.65, cy + r * 0.35);
    ctx.stroke();
  };

  drawSlottedScrew(w / 2, 46, 20);
  drawSlottedScrew(w / 2, h - 46, 20);

  // 4. Dual columns of rectangular pin-entry slots with internal metallic wiper contacts
  const firstSlotY = 114;
  const lastSlotY = h - 114;
  const stepY = rows > 1 ? (lastSlotY - firstSlotY) / (rows - 1) : 0;
  const slotW = 78;
  const slotH = rows >= 12 ? 26 : 34;
  const leftSlotX = 44;
  const rightSlotX = w - 44 - slotW;

  for (let i = 0; i < rows; i++) {
    const cy = firstSlotY + i * stepY;
    for (const sx of [leftSlotX, rightSlotX]) {
      const sy = cy - slotH / 2;
      // Molded funnel bevel around rectangular slot
      ctx.fillStyle = '#115852';
      roundRect(ctx, sx - 4, sy - 3, slotW + 8, slotH + 6, 5);
      ctx.fill();

      // Dark rectangular pin entry cavity
      ctx.fillStyle = '#061A18';
      roundRect(ctx, sx, sy, slotW, slotH, 3);
      ctx.fill();

      // Visible internal dual-wiping metallic spring-leaf contacts inside slot
      ctx.fillStyle = '#D4B256';
      ctx.fillRect(sx + 8, sy + 4, slotW - 16, Math.max(4, slotH * 0.24));
      ctx.fillRect(
        sx + 8,
        sy + slotH - 4 - Math.max(4, slotH * 0.24),
        slotW - 16,
        Math.max(4, slotH * 0.24)
      );

      // Bright metallic highlight along contact edge
      ctx.fillStyle = '#F5E3A4';
      ctx.fillRect(sx + 12, sy + 5, slotW - 24, 2);
    }
  }

  // 5. Molded TEXTOOL mark & Pin-1 triangle mark
  ctx.font = '700 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(10, 56, 52, 0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('TEXTOOL', w / 2, 82);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates realistic illuminated vs unlit main power rocker top face textures with molded I / O symbols.
 */
export function createRockerTopTexture(
  powerOn: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);

  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  if (powerOn) {
    grad.addColorStop(0, '#FF4738');
    grad.addColorStop(0.5, '#D9221A');
    grad.addColorStop(1, '#9E120E');
  } else {
    grad.addColorStop(0, '#343C46');
    grad.addColorStop(0.5, '#252B33');
    grad.addColorStop(1, '#191D23');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 192);

  // Subtle ribbed tactile grip grooves across rocker ends
  ctx.strokeStyle = powerOn ? 'rgba(255,210,190,0.25)' : 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let y = 16; y <= 36; y += 6) {
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(106, y);
    ctx.stroke();
  }
  for (let y = 156; y <= 176; y += 6) {
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(106, y);
    ctx.stroke();
  }

  // Embossed "I" (ON) at top and "O" (OFF) at bottom
  ctx.strokeStyle = powerOn ? '#FFFFFF' : 'rgba(220, 228, 236, 0.72)';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  // "I"
  ctx.beginPath();
  ctx.moveTo(64, 54);
  ctx.lineTo(64, 82);
  ctx.stroke();
  // "O"
  ctx.beginPath();
  ctx.arc(64, 128, 14, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp 2x high-DPI labeled tactile instrument keycap top textures for Clock & Pulse buttons
 * (MANUAL, STEP, AUTO, START PULSE, STOP PULSE) with integrated status LED bar.
 */
export function createKeycapTexture(
  label: string,
  variant: 'idle' | 'active' | 'pulse-active',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  if (variant === 'active') {
    grad.addColorStop(0, '#286E9E');
    grad.addColorStop(1, '#1A4B70');
  } else if (variant === 'pulse-active') {
    grad.addColorStop(0, '#1F7A4C');
    grad.addColorStop(1, '#145233');
  } else {
    grad.addColorStop(0, '#323B47');
    grad.addColorStop(1, '#222933');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle recessed keycap bevel border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);

  // Integrated miniature status LED slit along top edge
  ctx.fillStyle =
    variant === 'active'
      ? '#6CE5FF'
      : variant === 'pulse-active'
      ? '#5EFFA8'
      : 'rgba(130, 148, 166, 0.28)';
  ctx.fillRect(82, 16, 92, 10);

  // Crisp high-contrast silkscreen keycap legend
  ctx.font =
    label.length > 7
      ? '700 30px "IBM Plex Mono", monospace'
      : '700 40px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(8, 12, 16, 0.85)';
  ctx.lineWidth = 5;
  ctx.strokeText(label, 128, 76);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(label, 128, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp 2x high-DPI circular tactile plunger cap texture (HOLD / STEP / RUN) for the Clock trigger.
 */
export function createPlungerCapTexture(
  label: string,
  active: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);

  const grad = ctx.createRadialGradient(84, 76, 12, 96, 96, 96);
  if (active) {
    grad.addColorStop(0, '#FF7B47');
    grad.addColorStop(0.7, '#E04416');
    grad.addColorStop(1, '#9E2608');
  } else {
    grad.addColorStop(0, '#EA6236');
    grad.addColorStop(0.72, '#C8431B');
    grad.addColorStop(1, '#87270C');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 192, 192);

  // Concentric tactile groove ring
  ctx.strokeStyle = 'rgba(255, 224, 206, 0.36)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(96, 96, 76, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '700 38px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(40, 10, 4, 0.8)';
  ctx.lineWidth = 5;
  ctx.strokeText(label, 96, 98);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(label, 96, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable brushed-anodized micro-relief bump texture (linear space).
 */
export function createBrushedMetalBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const v = 112 + Math.floor(((Math.sin(y * 1.7) + Math.cos(y * 5.3)) * 0.5 + 0.5) * 30);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp 2x high-DPI laser-etched DIP IC package top marking texture (512x1024).
 */
export function createChipTopTexture(
  partNumber: string,
  pinCount: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);

  // Matte molded epoxy resin background
  const grad = ctx.createLinearGradient(0, 0, 256, 512);
  grad.addColorStop(0, '#2A2E34');
  grad.addColorStop(0.5, '#1D2025');
  grad.addColorStop(1, '#16191D');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle molded chamfer border
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 496);

  // Molded Pin-1 top semicircular notch
  ctx.fillStyle = '#0B0D10';
  ctx.beginPath();
  ctx.arc(128, 0, 34, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Molded Pin-1 corner dimple crater
  ctx.fillStyle = '#0F1216';
  ctx.beginPath();
  ctx.arc(52, 62, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Laser-etched industrial semiconductor markings (rotated along package spine)
  ctx.save();
  ctx.translate(128, 265);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';

  const label = partNumber.startsWith('74')
    ? `SN74LS${partNumber.slice(2)}N`
    : partNumber === '4077'
    ? 'CD4077BE'
    : partNumber === '6116'
    ? 'HM6116LP-3'
    : partNumber;

  ctx.font = '700 42px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#F1F5F9';
  ctx.fillText(label, 0, -4);

  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(210, 222, 235, 0.78)';
  ctx.fillText(`DIP-${pinCount} · TI 84A`, 0, 28);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial studio contact shadow beneath the DKT hardware chassis.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 70, 256, 256, 252);
  grad.addColorStop(0, 'rgba(6, 10, 15, 0.72)');
  grad.addColorStop(0.68, 'rgba(6, 10, 15, 0.42)');
  grad.addColorStop(1, 'rgba(6, 10, 15, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export interface ScopeDrawParams {
  powerOn: boolean;
  isPeriodic: boolean;
  sourceLabel: string;
  freqHz: number;
  dutyPercent: number;
  phaseCycles: number;
  currentLevel: 0 | 1;
  historySamples: WaveTransitionSample[];
  nowMs: number;
}

/**
 * Generates a high-DPI OLED oscilloscope screen texture for the 3D Clock & Pulse module.
 */
export function createScopeScreenTexture(maxAnisotropy = 4): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  drawScopeScreen(ctx, {
    powerOn: true,
    isPeriodic: false,
    sourceLabel: 'CLK',
    freqHz: 1.0,
    dutyPercent: 50,
    phaseCycles: 0,
    currentLevel: 0,
    historySamples: [],
    nowMs: 0,
  });
  texture.needsUpdate = true;
  return { canvas, ctx, texture };
}

/**
 * Renders an authentic live-scrolling oscilloscope square wave (identical timing math
 * to the 2D waveformEngine) with phosphor glow, filled pulse area, graticule ticks,
 * and live trigger beam head.
 */
export function drawScopeScreen(ctx: CanvasRenderingContext2D, p: ScopeDrawParams): void {
  const w = 512;
  const h = 256;

  // Deep phosphor CRT glass substrate
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#07130E');
  bg.addColorStop(1, '#040B08');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Graticule grid + center crosshair ticks
  ctx.strokeStyle = 'rgba(72, 184, 134, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 64; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 36);
    ctx.lineTo(x, h - 10);
    ctx.stroke();
  }
  for (let y = 48; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(w - 10, y);
    ctx.stroke();
  }
  // Subtle baseline & +5V reference ticks
  ctx.strokeStyle = 'rgba(90, 215, 158, 0.28)';
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(10, 144);
  ctx.lineTo(w - 10, 144);
  ctx.stroke();
  ctx.setLineDash([]);

  if (!p.powerOn) {
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(130, 152, 144, 0.55)';
    ctx.textAlign = 'center';
    ctx.fillText('PWR OFF', w / 2, h / 2 + 10);
    ctx.textAlign = 'left';
    return;
  }

  // Top telemetry bar
  ctx.fillStyle = 'rgba(12, 32, 24, 0.88)';
  ctx.fillRect(0, 0, w, 36);
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#A6FFD2';
  ctx.fillText(
    p.isPeriodic
      ? `${p.sourceLabel} ${p.freqHz.toFixed(1)}Hz · ${p.dutyPercent}%`
      : `${p.sourceLabel} · ${p.currentLevel === 1 ? 'HIGH (+5V)' : 'LOW (0V)'}`,
    12,
    25
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = p.isPeriodic ? '#3FF59C' : '#63B892';
  ctx.fillText(p.isPeriodic ? 'RUN' : 'TRIG', w - 12, 25);
  ctx.textAlign = 'left';

  // Compute exact square-wave SVG path via shared waveformEngine and render onto 2D Canvas!
  const waveBox = { x: 10, y: 44, width: w - 20, height: h - 56 };
  let pathD: string;
  let fillD: string;
  let rightEdgeY: number;

  if (p.isPeriodic) {
    const res = buildPeriodicSquareWavePath({
      ...waveBox,
      frequencyHz: p.freqHz,
      dutyCyclePercent: p.dutyPercent,
      phaseCycles: p.phaseCycles,
      windowSeconds: 2.0,
    });
    pathD = res.pathD;
    fillD = res.fillD;
    rightEdgeY = res.rightEdgeY;
  } else {
    const res = buildHistorySquareWavePath({
      ...waveBox,
      samples: p.historySamples,
      currentLevel: p.currentLevel,
      nowMs: p.nowMs,
      windowMs: 2600,
    });
    pathD = res.pathD;
    fillD = res.fillD;
    rightEdgeY = res.rightEdgeY;
  }

  // 1. Translucent emerald phosphor area fill beneath HIGH pulses
  const fillPath = new Path2D(fillD);
  const fillGrad = ctx.createLinearGradient(0, waveBox.y, 0, waveBox.y + waveBox.height);
  fillGrad.addColorStop(0, 'rgba(64, 244, 152, 0.28)');
  fillGrad.addColorStop(1, 'rgba(64, 244, 152, 0.02)');
  ctx.fillStyle = fillGrad;
  ctx.fill(fillPath);

  // 2. Soft outer phosphor bloom stroke
  const tracePath = new Path2D(pathD);
  ctx.strokeStyle = 'rgba(64, 248, 156, 0.34)';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'miter';
  ctx.stroke(tracePath);

  // 3. Sharp bright CRT electron beam trace
  ctx.strokeStyle = '#58FFA8';
  ctx.lineWidth = 3.2;
  ctx.stroke(tracePath);

  // 4. Live right-edge phosphor beam head dot
  const headX = waveBox.x + waveBox.width - 4;
  ctx.fillStyle = 'rgba(88, 255, 168, 0.38)';
  ctx.beginPath();
  ctx.arc(headX, rightEdgeY, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E5FFF0';
  ctx.beginPath();
  ctx.arc(headX, rightEdgeY, 4, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
