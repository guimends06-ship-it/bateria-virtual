// Visão da baqueta: acha a baqueta de verdade na imagem da câmera.
// A IA dá a mão; daqui saem raios a partir da pegada e vence o raio com a faixa
// mais longa e contínua de pixels da cor da baqueta. A ponta é onde essa faixa acaba.

// Modelo de cor a partir de pixels da baqueta (calibração): cromaticidade e brilho.
export function modeloDeCor(pixels) {
  const xs = pixels.map(([r, g, b]) => { const s = r + g + b + 1; return [r / s, g / s, (r + g + b) / 3]; });
  const media = [0, 1, 2].map((i) => xs.reduce((a, x) => a + x[i], 0) / xs.length);
  const desvio = [0, 1, 2].map((i) => Math.sqrt(xs.reduce((a, x) => a + (x[i] - media[i]) ** 2, 0) / xs.length));
  return { media, desvio: [Math.max(desvio[0], 0.012), Math.max(desvio[1], 0.012), Math.max(desvio[2], 14)] };
}

// m pode ser um modelo ou uma lista (uma por baqueta): combina com qualquer uma.
export function combina(m, r, g, b, folga = 3) {
  if (Array.isArray(m)) return m.some((x) => combina(x, r, g, b, folga));
  const s = r + g + b + 1;
  return Math.abs(r / s - m.media[0]) < folga * m.desvio[0] &&
    Math.abs(g / s - m.media[1]) < folga * m.desvio[1] &&
    Math.abs((r + g + b) / 3 - m.media[2]) < folga * m.desvio[2] + 25;
}

// img: { data (RGBA), w, h }. pegada e direcao em pixels da imagem; mao = tamanho da mão em pixels.
// Devolve { ponta, comprimento, confianca } ou null.
export function acharBaqueta(img, pegada, direcao, mao, modelo, anterior = null) {
  const { data, w, h } = img;
  const ok = (x, y) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const i = (y * w + x) * 4;
    return combina(modelo, data[i], data[i + 1], data[i + 2]);
  };
  const base = Math.atan2(direcao.y, direcao.x);
  const inicio = mao * 0.25, maximo = mao * 7, buraco = Math.max(3, mao * 0.12);
  let melhor = null;
  for (let a = -75; a <= 75; a += 3) {
    const ang = base + (a * Math.PI) / 180, dx = Math.cos(ang), dy = Math.sin(ang);
    let fim = 0, acertos = 0, falha = 0;
    for (let d = inicio; d < maximo; d += 1) {
      const x = pegada.x + dx * d, y = pegada.y + dy * d;
      if (ok(x, y) || ok(x - dy, y + dx) || ok(x + dy, y - dx)) { acertos++; fim = d; falha = 0; }
      else if (++falha > buraco) break;
    }
    let nota = acertos;
    if (anterior) nota -= Math.abs(ang - anterior) * mao * 0.5; // prefere seguir o ângulo do quadro anterior
    if (!melhor || nota > melhor.nota) melhor = { nota, fim, acertos, ang, dx, dy };
  }
  if (!melhor || melhor.fim < mao * 1.2 || melhor.acertos < (melhor.fim - inicio) * 0.6) return null;
  return {
    ponta: { x: pegada.x + melhor.dx * melhor.fim, y: pegada.y + melhor.dy * melhor.fim },
    comprimento: melhor.fim, angulo: melhor.ang,
    confianca: Math.min(1, melhor.acertos / (melhor.fim - inicio + 1)),
  };
}
