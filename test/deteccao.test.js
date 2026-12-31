import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PECAS, paraTela, baqueta, pecaEm, criarDetector, areaDoVideo, naArea, daArea, criarFiltro, desvioDoTempo } from '../deteccao.js';

// Simula a ponta descendo a `v` alturas/s por `n` quadros e depois parando.
function golpe(det, id, v, t0 = 0, n = 6, fps = 30) {
  let y = 0.3, t = t0, r = null, hits = [];
  det.atualizar(id, y, t);
  for (let i = 0; i < n; i++) { t += 1 / fps; y += v / fps; if ((r = det.atualizar(id, y, t))) hits.push(r); }
  for (let i = 0; i < 3; i++) { t += 1 / fps; if ((r = det.atualizar(id, y, t))) hits.push(r); }
  return { hits, t };
}

test('golpe rápido que para vira uma batida', () => {
  const { hits } = golpe(criarDetector(), 'Right', 3);
  assert.equal(hits.length, 1);
  assert.ok(hits[0].forca >= 0.3 && hits[0].forca <= 1);
});

test('movimento lento não bate', () => {
  assert.equal(golpe(criarDetector(), 'Right', 0.5).hits.length, 0);
});

test('subir rápido não bate', () => {
  assert.equal(golpe(criarDetector(), 'Right', -4).hits.length, 0);
});

test('golpe mais forte sai mais alto', () => {
  const fraco = golpe(criarDetector(), 'a', 2).hits[0].forca;
  const forte = golpe(criarDetector(), 'a', 5.5).hits[0].forca;
  assert.ok(forte > fraco);
});

test('duas mãos são independentes e golpes seguidos contam', () => {
  const det = criarDetector();
  const a = golpe(det, 'Left', 3);
  const b = golpe(det, 'Right', 3);
  const c = golpe(det, 'Left', 3, a.t + 0.05);
  assert.equal(a.hits.length + b.hits.length + c.hits.length, 3);
});

test('mão some por um tempo: recomeça sem batida falsa', () => {
  const det = criarDetector();
  det.atualizar('x', 0.2, 0);
  assert.equal(det.atualizar('x', 0.9, 1), null); // salto após perder a mão
});

const W = 694, H = 390; // área 16:9 da câmera no iPhone deitado
test('pecaEm acha a peça certa e ignora o vazio', () => {
  for (const p of PECAS) assert.equal(pecaEm(p.x * W, p.y * H, W, H).id, p.id);
  assert.equal(pecaEm(0.5 * W, 0.02 * H, W, H), null);
});

test('no iPhone deitado as peças padrão não se encostam', () => {
  for (const a of PECAS) for (const b of PECAS) {
    if (a === b) continue;
    const d = Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);
    assert.ok(d > (a.r + b.r) * H, `${a.id} encosta em ${b.id}`);
  }
});

test('peça maior pega batidas mais longe do centro', () => {
  const caixa = PECAS.find((p) => p.id === 'caixa');
  const fora = { x: caixa.x * W + caixa.r * H * 1.3, y: caixa.y * H };
  assert.equal(pecaEm(fora.x, fora.y, W, H, [caixa]), null);
  assert.equal(pecaEm(fora.x, fora.y, W, H, [{ ...caixa, r: caixa.r * 1.5 }]).id, 'caixa');
});

test('área do vídeo mostra o quadro inteiro e naArea/daArea se desfazem', () => {
  const a = areaDoVideo(1280, 720, 844, 390);
  assert.ok(Math.abs(a.h - 390) < 1e-9 && a.w < 844 && a.x > 0);
  const p = { x: 0.2, y: 0.95 }; // bem embaixo: antes era cortado
  const t = naArea(p, a);
  assert.ok(t.y <= 390 && t.y >= 0);
  const v = daArea(t, a);
  assert.ok(Math.abs(v.x - p.x) < 1e-9 && Math.abs(v.y - p.y) < 1e-9);
});

test('paraTela espelha e respeita o corte do vídeo', () => {
  // 640x480 numa tela 844x390 (cover): escala 844/640, corta em cima e embaixo.
  const c = paraTela({ x: 0.5, y: 0.5 }, 640, 480, 844, 390);
  assert.ok(Math.abs(c.x - 422) < 1e-9 && Math.abs(c.y - 195) < 1e-9);
  const e = paraTela({ x: 0, y: 0.5 }, 640, 480, 844, 390);
  assert.ok(Math.abs(e.x - 844) < 1e-9); // esquerda da câmera vira direita na tela
  assert.equal(paraTela({ x: 0, y: 0.5 }, 640, 480, 844, 390, false).x, 0);
});

test('baqueta sai da mão na direção dos dedos e cresce com o comprimento', () => {
  const mao = Array.from({ length: 21 }, () => ({ x: 100, y: 100 }));
  mao[0] = { x: 100, y: 200 }; mao[5] = { x: 100, y: 150 }; mao[9] = { x: 110, y: 150 }; mao[2] = { x: 90, y: 160 };
  const curta = baqueta(mao, 1), longa = baqueta(mao, 3);
  assert.ok(curta.ponta.y < curta.pegada.y); // aponta para onde os dedos apontam
  assert.ok(longa.ponta.y < curta.ponta.y);
});

test('a batida sai já no primeiro quadro em que a ponta para (pouco atraso)', () => {
  const det = criarDetector();
  let y = 0.3, t = 0;
  det.atualizar('r', y, t);
  for (let i = 0; i < 5; i++) { t += 1 / 30; y += 4 / 30; assert.equal(det.atualizar('r', y, t), null); }
  assert.ok(det.atualizar('r', y, t + 1 / 30));
});

test('filtro: baqueta parada não treme e movimento rápido acompanha', () => {
  const f = criarFiltro();
  let t = 0, ult = 0, var_ = 0;
  for (let i = 0; i < 60; i++) { t += 1 / 60; const v = f(100 + (i % 2 ? 3 : -3), t); if (i > 10) var_ = Math.max(var_, Math.abs(v - 100)); ult = v; }
  assert.ok(var_ < 2, `tremeu ${var_}`);
  let y = 100;
  for (let i = 0; i < 10; i++) { t += 1 / 60; y += 30; ult = f(y, t); }
  assert.ok(y - ult < 40, `atrasou ${y - ult}`);
});

test('desvio do tempo: adiantado negativo, atrasado positivo, em colcheias', () => {
  // 120 bpm: colcheia = 250 ms
  assert.equal(desvioDoTempo(1.0, 0, 120), 0);
  assert.equal(desvioDoTempo(1.02, 0, 120), 20);
  assert.equal(desvioDoTempo(0.98, 0, 120), -20);
  assert.equal(desvioDoTempo(0.27, 0, 120), 20); // perto da colcheia 0,25 s
});
