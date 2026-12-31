// Lógica pura: posição da baqueta, peças da bateria e detecção de batida.
// Coordenadas da tela normalizadas (0..1), já espelhadas como o usuário se vê.

export const PECAS = [
  { id: 'prato', nome: 'Prato', x: 0.14, y: 0.28, rx: 0.12, ry: 0.15, cor: '#f5c542' },
  { id: 'chimbal', nome: 'Chimbal', x: 0.16, y: 0.60, rx: 0.11, ry: 0.13, cor: '#e8e06a' },
  { id: 'caixa', nome: 'Caixa', x: 0.37, y: 0.70, rx: 0.12, ry: 0.14, cor: '#ffffff' },
  { id: 'tom1', nome: 'Tom 1', x: 0.40, y: 0.40, rx: 0.09, ry: 0.12, cor: '#4fd1ff' },
  { id: 'tom2', nome: 'Tom 2', x: 0.60, y: 0.40, rx: 0.09, ry: 0.12, cor: '#4f8dff' },
  { id: 'surdo', nome: 'Surdo', x: 0.66, y: 0.71, rx: 0.12, ry: 0.14, cor: '#a06bff' },
  { id: 'conducao', nome: 'Condução', x: 0.86, y: 0.36, rx: 0.12, ry: 0.16, cor: '#ff9f43' },
  { id: 'bumbo', nome: 'Bumbo', x: 0.88, y: 0.75, rx: 0.10, ry: 0.12, cor: '#ff5e7a' },
];

// Converte um ponto da IA (0..1 no quadro da câmera) para a tela,
// com o vídeo em object-fit: cover e espelhado.
export function paraTela(p, vw, vh, W, H, espelhar = true) {
  const s = Math.max(W / vw, H / vh);
  const x = p.x * vw * s + (W - vw * s) / 2;
  const y = p.y * vh * s + (H - vh * s) / 2;
  return { x: espelhar ? W - x : x, y };
}

// Estima a baqueta a partir dos 21 pontos da mão (já em pixels da tela):
// sai da pegada (entre polegar e indicador) na direção pulso → base do indicador.
export function baqueta(mao, comprimento = 2.5) {
  const pulso = mao[0], indicador = mao[5], medio = mao[9];
  const tam = Math.hypot(medio.x - pulso.x, medio.y - pulso.y) || 1;
  let dx = indicador.x - pulso.x, dy = indicador.y - pulso.y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  const pegada = { x: (mao[2].x + indicador.x) / 2, y: (mao[2].y + indicador.y) / 2 };
  return { pegada, ponta: { x: pegada.x + dx * tam * comprimento, y: pegada.y + dy * tam * comprimento } };
}

// Peça sob o ponto (x, y normalizados). Nenhuma: null.
export function pecaEm(x, y, pecas = PECAS) {
  let melhor = null, menor = 1;
  for (const p of pecas) {
    const d = ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2;
    if (d <= 1 && d < menor) { menor = d; melhor = p; }
  }
  return melhor;
}

// Detecta batidas: a ponta desce rápido (arma) e para ou volta (bate).
// y em alturas de tela (0..1), t em segundos. Velocidades em alturas/segundo.
export function criarDetector(opcoes = {}) {
  const o = { vBatida: 1.3, vSoltar: 0.25, vMax: 6, freio: 0.35, intervalo: 0.07, perda: 0.25, ...opcoes };
  const maos = new Map();
  return {
    opcoes: o,
    atualizar(id, y, t) {
      const m = maos.get(id);
      if (!m || t - m.t > o.perda) {
        maos.set(id, { y, t, v: 0, armado: false, pico: 0, ultima: -1 });
        return null;
      }
      const dt = t - m.t;
      if (dt <= 0) return null;
      m.v = 0.8 * ((y - m.y) / dt) + 0.2 * m.v;
      m.y = y; m.t = t;
      if (m.v > o.vBatida && m.v > m.pico * o.freio) { m.armado = true; m.pico = Math.max(m.pico, m.v); return null; }
      // Bate quando a ponta freia de repente (parou, voltou ou perdeu boa parte da velocidade).
      if (!m.armado || (m.v >= o.vSoltar && m.v >= m.pico * o.freio)) return null;
      const pico = m.pico;
      m.armado = false; m.pico = 0;
      if (t - m.ultima < o.intervalo) return null;
      m.ultima = t;
      const forca = 0.3 + 0.7 * (pico - o.vBatida) / (o.vMax - o.vBatida);
      return { forca: Math.min(1, Math.max(0.3, forca)) };
    },
  };
}
