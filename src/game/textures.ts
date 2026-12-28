import * as THREE from "three";

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function toTex(c: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createWallTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#3a4540";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 42 + Math.floor(Math.random() * 32);
    ctx.fillStyle = `rgba(${v},${v + 8},${v + 4},0.32)`;
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  // Vertical panel seams
  ctx.fillStyle = "rgba(12,18,16,0.45)";
  ctx.fillRect(0, 0, 3, 256);
  ctx.fillRect(128, 0, 3, 256);
  // Chair rail / dado stripe
  ctx.fillStyle = "#1f2925";
  ctx.fillRect(0, 150, 256, 12);
  ctx.fillStyle = "#5b7066";
  ctx.fillRect(0, 148, 256, 3);
  // Lower darker wainscot
  ctx.fillStyle = "rgba(14,20,18,0.45)";
  ctx.fillRect(0, 162, 256, 94);
  return toTex(c, 2, 1);
}

export function createFloorTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const tile = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? "#323b37" : "#222926";
      ctx.fillRect(x * tile, y * tile, tile, tile);
      ctx.strokeStyle = "#141917";
      ctx.lineWidth = 2;
      ctx.strokeRect(x * tile, y * tile, tile, tile);
    }
  }
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 10, 2);
  }
  return toTex(c, 4, 4);
}

export function createCeilingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#262e2a";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#151a18";
  ctx.lineWidth = 4;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return toTex(c, 3, 3);
}

export function createSteelDoorTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  const g = ctx.createLinearGradient(0, 0, 256, 512);
  g.addColorStop(0, "#4f5c59");
  g.addColorStop(0.5, "#3a4543");
  g.addColorStop(1, "#2a3332");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);

  // Horizontal steel ribs
  ctx.fillStyle = "#1a2120";
  for (let y = 44; y < 440; y += 54) {
    ctx.fillRect(14, y, 228, 7);
    ctx.fillStyle = "#62736f";
    ctx.fillRect(14, y + 7, 228, 2);
    ctx.fillStyle = "#1a2120";
  }
  // Caution stripes at bottom
  ctx.fillStyle = "#c9962c";
  ctx.fillRect(0, 444, 256, 30);
  ctx.fillStyle = "#1a1814";
  for (let x = -30; x < 280; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 474);
    ctx.lineTo(x + 14, 474);
    ctx.lineTo(x + 28, 444);
    ctx.lineTo(x + 14, 444);
    ctx.closePath();
    ctx.fill();
  }
  // Rivets
  ctx.fillStyle = "#7a8c87";
  for (let y = 24; y < 440; y += 48) {
    ctx.beginPath();
    ctx.arc(16, y, 3.5, 0, Math.PI * 2);
    ctx.arc(240, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTex(c, 1, 1);
}

export function createServerTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = "#161d1c";
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 12; y < 244; y += 22) {
    ctx.fillStyle = "#24302e";
    ctx.fillRect(8, y, 112, 16);
    ctx.fillStyle = "#0d1211";
    ctx.fillRect(14, y + 4, 62, 8);
    ctx.fillStyle = Math.random() > 0.35 ? "#45f59c" : "#f5ba42";
    ctx.fillRect(86, y + 5, 6, 6);
    ctx.fillStyle = Math.random() > 0.65 ? "#ff4c4c" : "#2b4d3c";
    ctx.fillRect(96, y + 5, 6, 6);
    ctx.fillStyle = "#45f59c";
    ctx.fillRect(106, y + 5, 6, 6);
  }
  return toTex(c, 1, 1);
}

export function createVhsShelfTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#201c17";
  ctx.fillRect(0, 0, 256, 256);
  const colors = ["#323940", "#4d2f2b", "#263d33", "#4a3e28", "#2d3042"];
  for (let row = 0; row < 4; row++) {
    const sy = row * 64;
    ctx.fillStyle = "#524130";
    ctx.fillRect(0, sy + 56, 256, 8);
    let x = 6;
    while (x < 242) {
      const w = 12 + Math.floor(Math.random() * 6);
      const h = 42 + Math.floor(Math.random() * 10);
      ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      ctx.fillRect(x, sy + 56 - h, w, h);
      ctx.fillStyle = "#dbd4c0";
      ctx.fillRect(x + 2, sy + 56 - h + 8, w - 4, 15);
      x += w + 2;
    }
  }
  return toTex(c, 1, 1);
}

export function createCrtScreenTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 192);
  ctx.fillStyle = "#081712";
  ctx.fillRect(0, 0, 256, 192);
  const gw = 78;
  const gh = 78;
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 3; col++) {
      const x = 8 + col * 81;
      const y = 14 + r * 86;
      ctx.fillStyle = "#123226";
      ctx.fillRect(x, y, gw, gh);
      ctx.strokeStyle = "#48cc8f";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x, y, gw, gh);
      ctx.fillStyle = "#91ffca";
      ctx.font = "bold 12px monospace";
      ctx.fillText(`C${r * 3 + col + 1}`, x + 6, y + 16);
      ctx.strokeStyle = "rgba(145,255,202,0.34)";
      ctx.beginPath();
      ctx.moveTo(x, y + gh);
      ctx.lineTo(x + gw * 0.35, y + gh * 0.55);
      ctx.lineTo(x + gw * 0.65, y + gh * 0.55);
      ctx.lineTo(x + gw, y + gh);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(0,0,0,0.24)";
  for (let y = 0; y < 192; y += 4) ctx.fillRect(0, y, 256, 2);
  return toTex(c, 1, 1);
}

export function createSignTexture(text: string, bg = "#16211d", fg = "#b8f7d4"): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.fillStyle = fg;
  ctx.font = "bold 34px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 50);
  return toTex(c, 1, 1);
}
