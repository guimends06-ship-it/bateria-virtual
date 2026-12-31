// Desenho das peças (canvas 2D). Cada peça vira uma imagem guardada por tamanho,
// então cada quadro só copia imagens prontas (rápido no iPhone).
const cache = new Map();

function tambor(g, r, p) {
  // casco
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2);
  const casco = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.2, 0, 0, r);
  casco.addColorStop(0, p.cor); casco.addColorStop(0.7, p.cor); casco.addColorStop(1, '#2a0508');
  g.fillStyle = casco; g.fill();
  // aro cromado
  g.beginPath(); g.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  const aro = g.createLinearGradient(-r, -r, r, r);
  aro.addColorStop(0, '#fbfbfb'); aro.addColorStop(0.5, '#7b8088'); aro.addColorStop(1, '#e4e6ea');
  g.fillStyle = aro; g.fill();
  // pele
  const pele = r * 0.79;
  g.beginPath(); g.arc(0, 0, pele, 0, Math.PI * 2);
  const pg = g.createRadialGradient(-pele * 0.35, -pele * 0.4, pele * 0.1, 0, 0, pele);
  if (p.tipo === 'bumbo') { pg.addColorStop(0, '#2b2b30'); pg.addColorStop(1, '#0b0b0e'); }
  else { pg.addColorStop(0, '#fbf8f1'); pg.addColorStop(1, '#cfc6b4'); }
  g.fillStyle = pg; g.fill();
  if (p.tipo === 'bumbo') {
    g.beginPath(); g.arc(0, 0, pele * 0.55, 0, Math.PI * 2);
    g.lineWidth = r * 0.06; g.strokeStyle = p.cor; g.stroke();
  } else {
    g.beginPath(); g.arc(0, 0, pele * 0.28, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,.06)'; g.fill();
  }
  // afinadores
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.save(); g.rotate(a); g.translate(r * 0.95, 0);
    g.fillStyle = '#d9dce1'; g.fillRect(-r * 0.05, -r * 0.035, r * 0.1, r * 0.07);
    g.restore();
  }
}

function prato(g, r, deslocado = 0) {
  g.save(); g.translate(deslocado, -deslocado);
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2);
  const ouro = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.05, 0, 0, r);
  ouro.addColorStop(0, '#fff1b8'); ouro.addColorStop(0.35, '#e8b84a');
  ouro.addColorStop(0.8, '#a8741c'); ouro.addColorStop(1, '#6e4a10');
  g.fillStyle = ouro; g.fill();
  g.lineWidth = Math.max(1, r * 0.008);
  for (let k = 0.2; k < 1; k += 0.06) {
    g.beginPath(); g.arc(0, 0, r * k, 0, Math.PI * 2);
    g.strokeStyle = `rgba(80,50,5,${0.12 + 0.1 * (k % 0.12)})`; g.stroke();
  }
  // brilho
  g.beginPath(); g.ellipse(-r * 0.25, -r * 0.3, r * 0.5, r * 0.16, -0.6, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fill();
  // cúpula
  g.beginPath(); g.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  const c = g.createRadialGradient(-r * 0.06, -r * 0.06, 1, 0, 0, r * 0.2);
  c.addColorStop(0, '#fff6cf'); c.addColorStop(1, '#b8862a');
  g.fillStyle = c; g.fill();
  g.beginPath(); g.arc(0, 0, r * 0.035, 0, Math.PI * 2); g.fillStyle = '#3a2a0a'; g.fill();
  g.restore();
}

export function imagemDaPeca(p, raio, escala) {
  const chave = `${p.id}:${p.tipo}:${Math.round(raio)}:${escala}`;
  let c = cache.get(chave);
  if (c) return c;
  const lado = Math.ceil((raio * 2 + 8) * escala);
  c = document.createElement('canvas'); c.width = c.height = lado;
  const g = c.getContext('2d');
  g.scale(escala, escala); g.translate(raio + 4, raio + 4);
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = raio * 0.12; g.shadowOffsetY = raio * 0.05;
  if (p.tipo === 'prato') prato(g, raio);
  else if (p.tipo === 'chimbal') { prato(g, raio * 0.92, raio * 0.05); prato(g, raio * 0.92, -raio * 0.03); }
  else tambor(g, raio, p);
  for (const k of cache.keys()) if (k.startsWith(p.id + ':')) cache.delete(k); // só o tamanho atual
  cache.set(chave, c);
  return c;
}

// Desenha a peça com a animação da batida: tambor afunda e brilha; prato balança.
export function desenharPeca(g, p, cx, cy, raio, escala, desdeBatida, forca, selecionada) {
  const img = imagemDaPeca(p, raio, escala);
  const t = desdeBatida / 1000; // segundos desde a última batida
  g.save(); g.translate(cx, cy);
  if (p.tipo === 'prato' || p.tipo === 'chimbal') {
    const amp = t < 1.2 ? forca * 0.12 * Math.exp(-t * 4) : 0;
    g.rotate(Math.sin(t * 28) * amp * 0.4);
    g.scale(1, 1 - Math.abs(Math.sin(t * 22)) * amp);
  } else if (t < 0.12) {
    const s = 1 - 0.05 * forca * (1 - t / 0.12);
    g.scale(s, s);
  }
  const meio = img.width / escala / 2;
  g.drawImage(img, -meio, -meio, meio * 2, meio * 2);
  if (t < 0.25) {
    g.beginPath(); g.arc(0, 0, raio * (1 + t), 0, Math.PI * 2);
    g.lineWidth = raio * 0.08 * (1 - t / 0.25); g.strokeStyle = `rgba(127,255,212,${(1 - t / 0.25) * forca})`; g.stroke();
  }
  g.restore();
  if (selecionada) {
    g.save(); g.setLineDash([8, 6]); g.lineWidth = 3; g.strokeStyle = '#7fffd4';
    g.beginPath(); g.arc(cx, cy, raio + 6, 0, Math.PI * 2); g.stroke(); g.restore();
  }
  g.font = '600 12px system-ui'; g.textAlign = 'center';
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(p.nome, cx + 1, cy + raio + 17);
  g.fillStyle = '#fff'; g.fillText(p.nome, cx, cy + raio + 16);
}
