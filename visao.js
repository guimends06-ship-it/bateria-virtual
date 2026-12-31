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

// Fecho convexo dos pontos da mão, aumentado: a busca ignora o que está dentro (pele).
export function contornoDaMao(pontos, folga = 1.15) {
  const ps = [...pontos].sort((a, b) => a.x - b.x || a.y - b.y);
  const cruz = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const meia = (lista) => { const h = []; for (const p of lista) { while (h.length >= 2 && cruz(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const casco = [...meia(ps), ...meia([...ps].reverse())];
  const c = casco.reduce((a, p) => ({ x: a.x + p.x / casco.length, y: a.y + p.y / casco.length }), { x: 0, y: 0 });
  return casco.map((p) => ({ x: c.x + (p.x - c.x) * folga, y: c.y + (p.y - c.y) * folga }));
}

function dentro(poligono, x, y) {
  let sim = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i], b = poligono[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) sim = !sim;
  }
  return sim;
}

// Acha a baqueta pelo FORMATO: uma faixa fina e reta que sai da mão e se destaca dos dois lados
// (funciona com baqueta da cor da pele). A calibração de cor, se houver, só ajuda.
// img: { data (RGBA), w, h }. pegada e direcao em pixels da imagem; mao = tamanho da mão em pixels;
// contorno = contornoDaMao(...) em pixels. Devolve { ponta, comprimento, angulo, confianca } ou null.
export function acharBaqueta(img, pegada, direcao, mao, modelo = null, anterior = null, contorno = null) {
  const { data, w, h } = img;
  const cor = (x, y) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return null;
    const i = (y * w + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const lado = Math.max(3, mao * 0.3);   // longe o bastante para sair da baqueta
  const limiar = 30;
  // O ponto é baqueta se difere dos dois lados (faixa fina) e o vizinho colado é parecido com ele.
  const eBaqueta = (x, y, nx, ny) => {
    const c = cor(x, y), a = cor(x + nx * lado, y + ny * lado), b = cor(x - nx * lado, y - ny * lado);
    if (!c || !a || !b) return false;
    if (modelo && combina(modelo, ...c) && !combina(modelo, ...a) && !combina(modelo, ...b)) return true;
    return dist(c, a) > limiar && dist(c, b) > limiar;
  };
  const base = Math.atan2(direcao.y, direcao.x);
  const maximo = mao * 7, buraco = Math.max(3, mao * 0.2);
  const raio = (ang, tolerancia = buraco) => {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let d = mao * 0.1;
    while (contorno && d < mao * 1.6 && dentro(contorno, pegada.x + dx * d, pegada.y + dy * d)) d++;
    if (contorno && d >= mao * 1.6) return null; // sai de dentro da mão primeiro
    const saida = d;
    let fim = 0, acertos = 0, falha = 0, primeiro = -1;
    for (; d < maximo; d += 1) {
      const x = pegada.x + dx * d, y = pegada.y + dy * d;
      if (eBaqueta(x, y, -dy, dx) || eBaqueta(x - dy, y + dx, -dy, dx) || eBaqueta(x + dy, y - dx, -dy, dx)) {
        acertos++; fim = d; falha = 0; if (primeiro < 0) primeiro = d;
      } else if (++falha > tolerancia) break;
    }
    if (primeiro < 0 || primeiro - saida > mao * 0.4) return null; // tem que nascer colada na mão
    let nota = acertos;
    if (anterior != null) nota -= Math.abs(ang - anterior) * mao * 0.5; // prefere seguir o ângulo anterior
    return { nota, fim, acertos, ang, dx, dy, saida };
  };
  let melhor = null;
  for (let a = -80; a <= 80; a += 2) {
    const r = raio(base + (a * Math.PI) / 180);
    if (r && (!melhor || r.nota > melhor.nota)) melhor = r;
  }
  // refino: ângulo fino em volta do melhor (a ponta fica longe, 1° já desvia alguns pixels)
  if (melhor) for (let a = -2; a <= 2; a += 0.25) {
    const r = raio(melhor.ang + (a * Math.PI) / 180, buraco * 1.5);
    if (r && r.nota > melhor.nota) melhor = r;
  }
  // baqueta apontada para a câmera aparece curta: aceita a partir de 0,35 mão
  if (!melhor || melhor.fim - melhor.saida < mao * 0.35 || melhor.acertos < (melhor.fim - melhor.saida) * 0.55) return null;
  return {
    ponta: { x: pegada.x + melhor.dx * melhor.fim, y: pegada.y + melhor.dy * melhor.fim },
    comprimento: melhor.fim, angulo: melhor.ang,
    confianca: Math.min(1, melhor.acertos / (melhor.fim - melhor.saida + 1)),
  };
}
