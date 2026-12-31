// Desenho das peças em perspectiva (vista de cima e de frente, como quem senta na bateria).
// Cada peça vira uma imagem guardada por tamanho: cada quadro só copia imagens prontas.
const cache = new Map();
const INCL = 0.5; // achatamento da pele (perspectiva)

function cromado(g, x0, y0, x1, y1) {
  const c = g.createLinearGradient(x0, y0, x1, y1);
  c.addColorStop(0, '#5d636c'); c.addColorStop(0.25, '#f4f6f8'); c.addColorStop(0.5, '#8a9099');
  c.addColorStop(0.75, '#e9ecef'); c.addColorStop(1, '#4b5058');
  return c;
}

function tambor(g, r, p) {
  const ry = r * INCL, alto = r * (p.id === 'surdo' ? 0.75 : p.id === 'caixa' ? 0.38 : 0.55);
  const topo = -alto / 2, baixo = alto / 2;
  // casco (laca brilhante)
  const casco = g.createLinearGradient(-r, 0, r, 0);
  casco.addColorStop(0, '#1a0204'); casco.addColorStop(0.18, p.cor); casco.addColorStop(0.35, '#ff8a8f');
  casco.addColorStop(0.5, p.cor); casco.addColorStop(0.85, '#3a0508'); casco.addColorStop(1, '#120102');
  if (p.id === 'caixa') { casco.addColorStop(0, '#3b3f46'); }
  g.beginPath(); g.moveTo(-r, topo); g.lineTo(-r, baixo); g.ellipse(0, baixo, r, ry, 0, Math.PI, 0, true); g.lineTo(r, topo); g.closePath();
  g.fillStyle = p.id === 'caixa' ? cromado(g, -r, 0, r, 0) : casco; g.fill();
  // afinadores (garras) no casco
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.12 + (i / 5) * 0.76), x = -Math.cos(a) * r * 0.96;
    g.fillStyle = cromado(g, x - r * 0.03, 0, x + r * 0.03, 0);
    g.fillRect(x - r * 0.028, topo + alto * 0.18, r * 0.056, alto * 0.64);
  }
  // aro de baixo
  g.beginPath(); g.ellipse(0, baixo, r, ry, 0, 0, Math.PI); g.lineWidth = r * 0.06; g.strokeStyle = cromado(g, -r, 0, r, 0); g.stroke();
  // aro de cima e pele
  g.beginPath(); g.ellipse(0, topo, r, ry, 0, 0, Math.PI * 2); g.fillStyle = cromado(g, -r, topo - ry, r, topo + ry); g.fill();
  g.beginPath(); g.ellipse(0, topo, r * 0.92, ry * 0.9, 0, 0, Math.PI * 2);
  const pele = g.createRadialGradient(-r * 0.3, topo - ry * 0.4, r * 0.05, 0, topo, r);
  pele.addColorStop(0, '#fffdf8'); pele.addColorStop(0.6, '#ece5d6'); pele.addColorStop(1, '#bdb4a2');
  g.fillStyle = pele; g.fill();
  g.beginPath(); g.ellipse(0, topo, r * 0.25, ry * 0.25, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(60,50,30,.06)'; g.fill();
}

function bumbo(g, r, p) {
  // de frente: pele preta com logo, aro cromado e casco vermelho por trás
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2);
  const casco = g.createRadialGradient(0, 0, r * 0.8, 0, 0, r); casco.addColorStop(0, p.cor); casco.addColorStop(1, '#2a0306');
  g.fillStyle = casco; g.fill();
  g.beginPath(); g.arc(0, 0, r * 0.9, 0, Math.PI * 2); g.lineWidth = r * 0.07; g.strokeStyle = cromado(g, -r, -r, r, r); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  const pele = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r * 0.86);
  pele.addColorStop(0, '#34363d'); pele.addColorStop(1, '#0b0b0e'); g.fillStyle = pele; g.fill();
  g.beginPath(); g.arc(0, 0, r * 0.42, 0, Math.PI * 2); g.lineWidth = r * 0.035; g.strokeStyle = p.cor; g.stroke();
  g.fillStyle = '#f2f4f8'; g.font = `800 ${Math.round(r * 0.22)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('BV', 0, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2; g.save(); g.rotate(a); g.translate(r * 0.95, 0);
    g.fillStyle = cromado(g, -r * 0.05, 0, r * 0.05, 0); g.fillRect(-r * 0.05, -r * 0.03, r * 0.1, r * 0.06); g.restore();
  }
}

function prato(g, r, dy = 0, escuro = 1) {
  const ry = r * 0.32;
  g.save(); g.translate(0, dy);
  g.beginPath(); g.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2);
  const ouro = g.createLinearGradient(-r, -ry, r, ry);
  ouro.addColorStop(0, '#7a5212'); ouro.addColorStop(0.3, '#f6d27a'); ouro.addColorStop(0.45, '#fff4c4');
  ouro.addColorStop(0.6, '#d9a640'); ouro.addColorStop(1, '#6a460e');
  g.fillStyle = ouro; g.globalAlpha = escuro; g.fill(); g.globalAlpha = 1;
  g.lineWidth = Math.max(0.6, r * 0.006);
  for (let k = 0.18; k < 1; k += 0.07) { g.beginPath(); g.ellipse(0, 0, r * k, ry * k, 0, 0, Math.PI * 2); g.strokeStyle = 'rgba(90,55,5,.16)'; g.stroke(); }
  g.beginPath(); g.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2); g.lineWidth = r * 0.02; g.strokeStyle = '#5a3c0a'; g.stroke();
  // cúpula
  g.beginPath(); g.ellipse(0, -ry * 0.12, r * 0.2, ry * 0.32, 0, 0, Math.PI * 2);
  const c = g.createRadialGradient(-r * 0.05, -ry * 0.3, 1, 0, 0, r * 0.2); c.addColorStop(0, '#fff6cf'); c.addColorStop(1, '#a87a22');
  g.fillStyle = c; g.fill();
  g.restore();
}

function suporte(g, r, de, ate) {
  g.lineCap = 'round'; g.lineWidth = Math.max(2, r * 0.045); g.strokeStyle = cromado(g, -r * 0.03, 0, r * 0.03, 0);
  g.beginPath(); g.moveTo(0, de); g.lineTo(0, ate); g.stroke();
}

// Largura e altura da arte em relação ao raio (para o recorte da imagem guardada).
function caixaArte(p, r) {
  if (p.tipo === 'bumbo') return { w: r * 2.1, h: r * 2.1, cy: r * 1.05 };
  if (p.tipo === 'tambor') return { w: r * 2.15, h: r * 2.0, cy: r * 0.95 };
  return { w: r * 2.15, h: r * 1.7, cy: r * 0.6 };
}

export function imagemDaPeca(p, raio, escala) {
  const chave = `${p.id}:${p.tipo}:${Math.round(raio)}:${escala}`;
  let c = cache.get(chave);
  if (c) return c;
  const caixa = caixaArte(p, raio);
  c = document.createElement('canvas');
  c.width = Math.ceil(caixa.w * escala); c.height = Math.ceil(caixa.h * escala);
  c.cy = caixa.cy; c.lw = caixa.w; c.lh = caixa.h;
  const g = c.getContext('2d');
  g.scale(escala, escala); g.translate(caixa.w / 2, caixa.cy);
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = raio * 0.18; g.shadowOffsetY = raio * 0.08;
  if (p.tipo === 'prato') { suporte(g, raio, 0, raio * 1.05); g.shadowColor = 'transparent'; prato(g, raio); }
  else if (p.tipo === 'chimbal') { suporte(g, raio, 0, raio * 1.05); g.shadowColor = 'transparent'; prato(g, raio * 0.9, raio * 0.07, 0.8); prato(g, raio * 0.9, -raio * 0.05); }
  else if (p.tipo === 'bumbo') bumbo(g, raio, p);
  else tambor(g, raio, p);
  for (const k of cache.keys()) if (k.startsWith(p.id + ':')) cache.delete(k); // só o tamanho atual
  cache.set(chave, c);
  return c;
}

// Desenha a peça com a animação da batida: tambor afunda e brilha; prato balança.
export function desenharPeca(g, p, cx, cy, raio, escala, desdeBatida, forca, selecionada) {
  const img = imagemDaPeca(p, raio, escala);
  const t = desdeBatida / 1000;
  const prato = p.tipo === 'prato' || p.tipo === 'chimbal';
  g.save(); g.translate(cx, cy);
  if (prato) {
    const amp = t < 1.5 ? forca * 0.1 * Math.exp(-t * 3.5) : 0;
    g.rotate(Math.sin(t * 24) * amp * 0.5);
    g.scale(1, 1 + Math.sin(t * 20) * amp * 1.6);
  } else if (t < 0.12) {
    const s = 1 - 0.045 * forca * (1 - t / 0.12); g.scale(s, s);
  }
  g.drawImage(img, -img.lw / 2, -img.cy, img.lw, img.lh);
  if (t < 0.3) { // onda de luz na batida
    const k = t / 0.3, ry = prato ? 0.32 : p.tipo === 'bumbo' ? 1 : INCL;
    const oy = p.tipo === 'tambor' ? -raio * (p.id === 'surdo' ? 0.375 : p.id === 'caixa' ? 0.19 : 0.275) : 0;
    g.beginPath(); g.ellipse(0, oy, raio * (0.6 + k * 0.6), raio * ry * (0.6 + k * 0.6), 0, 0, Math.PI * 2);
    g.lineWidth = raio * 0.07 * (1 - k); g.strokeStyle = `rgba(127,255,212,${(1 - k) * (0.4 + forca * 0.6)})`;
    g.shadowColor = '#7fffd4'; g.shadowBlur = 18; g.stroke();
  }
  g.restore();
  if (selecionada) {
    g.save(); g.setLineDash([8, 6]); g.lineWidth = 3; g.strokeStyle = '#7fffd4';
    g.beginPath(); g.arc(cx, cy, raio + 6, 0, Math.PI * 2); g.stroke(); g.restore();
  }
  const base = cy + (p.tipo === 'bumbo' ? raio * 1.05 : p.tipo === 'tambor' ? raio * 0.95 : raio * 0.45) + 14;
  g.font = '600 12px -apple-system, system-ui'; g.textAlign = 'center';
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(p.nome, cx + 1, base + 1);
  g.fillStyle = 'rgba(242,244,248,.9)'; g.fillText(p.nome, cx, base);
}

// Baqueta de madeira afinando até a ponta, com rastro do movimento.
export function desenharBaqueta(g, v, rastro) {
  if (rastro.length > 1) {
    g.save(); g.lineCap = 'round';
    for (let i = 1; i < rastro.length; i++) {
      g.beginPath(); g.moveTo(rastro[i - 1].x, rastro[i - 1].y); g.lineTo(rastro[i].x, rastro[i].y);
      g.lineWidth = 2 + i * 1.2; g.strokeStyle = `rgba(127,255,212,${(i / rastro.length) * 0.35})`; g.stroke();
    }
    g.restore();
  }
  const dx = v.ponta.x - v.pegada.x, dy = v.ponta.y - v.pegada.y, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L, cabo = 6, fino = 2.6;
  const atras = { x: v.pegada.x - (dx / L) * 18, y: v.pegada.y - (dy / L) * 18 };
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
  const madeira = g.createLinearGradient(atras.x + nx * cabo, atras.y + ny * cabo, atras.x - nx * cabo, atras.y - ny * cabo);
  madeira.addColorStop(0, '#9a6a35'); madeira.addColorStop(0.4, '#f3d6a4'); madeira.addColorStop(1, '#a3713c');
  g.beginPath();
  g.moveTo(atras.x + nx * cabo, atras.y + ny * cabo);
  g.lineTo(v.ponta.x + nx * fino, v.ponta.y + ny * fino);
  g.lineTo(v.ponta.x - nx * fino, v.ponta.y - ny * fino);
  g.lineTo(atras.x - nx * cabo, atras.y - ny * cabo);
  g.closePath(); g.fillStyle = madeira; g.fill();
  g.shadowColor = 'transparent';
  g.beginPath(); g.ellipse(v.ponta.x, v.ponta.y, 4.5, 3.5, Math.atan2(dy, dx), 0, Math.PI * 2);
  g.fillStyle = '#f7e2bb'; g.fill();
  g.beginPath(); g.arc(v.ponta.x, v.ponta.y, 9, 0, Math.PI * 2);
  g.fillStyle = v.vista ? 'rgba(127,255,212,.35)' : 'rgba(245,197,66,.4)'; g.fill();
  g.restore();
}
