// Lógica pura: posição da baqueta, peças da bateria e detecção de batida.
// Coordenadas da tela normalizadas (0..1), já espelhadas como o usuário se vê.

// x, y: centro (0..1 da tela). r: raio em fração do lado menor da tela (peça sempre redonda).
export const PECAS = [
  { id: 'prato', nome: 'Prato', tipo: 'prato', x: 0.13, y: 0.28, r: 0.17 },
  { id: 'chimbal', nome: 'Chimbal', tipo: 'chimbal', x: 0.15, y: 0.66, r: 0.14 },
  { id: 'caixa', nome: 'Caixa', tipo: 'tambor', x: 0.36, y: 0.64, r: 0.15, cor: '#e9e9ee' },
  { id: 'tom1', nome: 'Tom 1', tipo: 'tambor', x: 0.40, y: 0.30, r: 0.12, cor: '#c0262f' },
  { id: 'tom2', nome: 'Tom 2', tipo: 'tambor', x: 0.58, y: 0.30, r: 0.12, cor: '#c0262f' },
  { id: 'surdo', nome: 'Surdo', tipo: 'tambor', x: 0.64, y: 0.66, r: 0.17, cor: '#c0262f' },
  { id: 'conducao', nome: 'Condução', tipo: 'prato', x: 0.86, y: 0.32, r: 0.18 },
  { id: 'bumbo', nome: 'Bumbo', tipo: 'bumbo', x: 0.88, y: 0.68, r: 0.14, cor: '#c0262f' },
];

// Converte um ponto da IA (0..1 no quadro da câmera) para a tela,
// com o vídeo em object-fit: cover e espelhado.
export function paraTela(p, vw, vh, W, H, espelhar = true) {
  const s = Math.max(W / vw, H / vh);
  const x = p.x * vw * s + (W - vw * s) / 2;
  const y = p.y * vh * s + (H - vh * s) / 2;
  return { x: espelhar ? W - x : x, y };
}

// Área da tela onde aparece o quadro INTEIRO da câmera (object-fit: contain): nada é cortado.
export function areaDoVideo(vw, vh, W, H) {
  const s = Math.min(W / vw, H / vh), w = vw * s, h = vh * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
// Ponto 0..1 da câmera → pixel da tela dentro da área (espelhado); e o inverso.
export const naArea = (p, a, espelhar = true) => ({ x: a.x + (espelhar ? 1 - p.x : p.x) * a.w, y: a.y + p.y * a.h });
export const daArea = (t, a, espelhar = true) => {
  const x = (t.x - a.x) / a.w;
  return { x: espelhar ? 1 - x : x, y: (t.y - a.y) / a.h };
};

// Inverso de paraTela: ponto da tela → ponto 0..1 do quadro da câmera.
export function daTela(p, vw, vh, W, H, espelhar = true) {
  const s = Math.max(W / vw, H / vh);
  const x = espelhar ? W - p.x : p.x;
  return { x: (x - (W - vw * s) / 2) / (vw * s), y: (p.y - (H - vh * s) / 2) / (vh * s) };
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

// Peça sob o ponto (em pixels de uma tela W×H). Nenhuma: null.
export function pecaEm(x, y, W, H, pecas = PECAS) {
  const lado = Math.min(W, H);
  let melhor = null, menor = 1;
  for (const p of pecas) {
    const d = Math.hypot(x - p.x * W, y - p.y * H) / (p.r * lado);
    if (d <= 1 && d < menor) { menor = d; melhor = p; }
  }
  return melhor;
}

// Detecta batidas: a ponta desce rápido (arma) e para ou volta (bate).
// y em alturas de tela (0..1), t em segundos. Velocidades em alturas/segundo.
export function criarDetector(opcoes = {}) {
  const o = { vBatida: 1.3, vSoltar: 0.25, vMax: 6, freio: 0.5, intervalo: 0.07, perda: 0.25, ...opcoes };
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

// Filtro One Euro: tira o tremor da baqueta parada sem atrasar o movimento rápido.
// (Usado só no desenho; a batida usa o movimento cru, sem atraso nenhum.)
export function criarFiltro({ minCorte = 1.2, beta = 0.02, corteD = 1 } = {}) {
  const alfa = (corte, dt) => 1 / (1 + 1 / (2 * Math.PI * corte * dt));
  let x = null, dx = 0, t0 = 0;
  return (valor, t) => {
    if (x === null || t - t0 > 0.3) { x = valor; dx = 0; t0 = t; return x; }
    const dt = Math.max(1e-3, t - t0); t0 = t;
    const d = (valor - x) / dt;
    dx += alfa(corteD, dt) * (d - dx);
    x += alfa(minCorte + beta * Math.abs(dx), dt) * (valor - x);
    return x;
  };
}

// Compara a batida com o metrônomo: desvio em ms para a colcheia mais próxima.
// Negativo = adiantado, positivo = atrasado.
export function desvioDoTempo(tBatida, tInicio, bpm, divisoes = 2) {
  const passo = 60 / bpm / divisoes;
  const fase = (tBatida - tInicio) / passo;
  return Math.round((fase - Math.round(fase)) * passo * 1000);
}
