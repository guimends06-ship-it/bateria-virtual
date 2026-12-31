import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeloDeCor, combina, acharBaqueta, contornoDaMao } from '../visao.js';
import { paraTela, daTela } from '../deteccao.js';

const MADEIRA = [222, 184, 135];
// Imagem 320x240 com fundo escuro ruidoso, uma "mão" de cor de pele e uma baqueta.
function cena({ ang = -60, comprimento = 120, pegada = { x: 160, y: 180 }, fundo = [40, 50, 60] } = {}) {
  const w = 320, h = 240, data = new Uint8ClampedArray(w * h * 4);
  let semente = 7; const ruido = () => ((semente = (semente * 1103515245 + 12345) & 0x7fffffff) % 21) - 10;
  for (let i = 0; i < w * h; i++) { data[i * 4] = fundo[0] + ruido(); data[i * 4 + 1] = fundo[1] + ruido(); data[i * 4 + 2] = fundo[2] + ruido(); data[i * 4 + 3] = 255; }
  const pinta = (x, y, c) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; data[i] = c[0] + ruido(); data[i + 1] = c[1] + ruido(); data[i + 2] = c[2] + ruido(); };
  for (let y = -18; y <= 18; y++) for (let x = -18; x <= 18; x++) if (x * x + y * y < 324) pinta(pegada.x + x, pegada.y + 20 + y, [200, 140, 110]);
  const r = (ang * Math.PI) / 180;
  for (let d = 0; d <= comprimento; d++) for (let e = -2; e <= 2; e++)
    pinta(pegada.x + Math.cos(r) * d - Math.sin(r) * e, pegada.y + Math.sin(r) * d + Math.cos(r) * e, MADEIRA);
  return { data, w, h, ponta: { x: pegada.x + Math.cos(r) * comprimento, y: pegada.y + Math.sin(r) * comprimento }, pegada };
}
const modelo = modeloDeCor(Array.from({ length: 40 }, (_, i) => MADEIRA.map((c) => c + ((i * 7) % 11) - 5)));

test('a cor da baqueta combina; o fundo e a pele não', () => {
  assert.ok(combina(modelo, ...MADEIRA));
  assert.ok(!combina(modelo, 40, 50, 60));
  assert.ok(!combina(modelo, 60, 120, 200));
});

test('acha a ponta da baqueta com erro de poucos pixels', () => {
  for (const ang of [-90, -60, -30, -120]) {
    const c = cena({ ang });
    // direção estimada pela mão errada em 30°: a busca corrige
    const est = ((ang + 30) * Math.PI) / 180;
    const r = acharBaqueta(c, c.pegada, { x: Math.cos(est), y: Math.sin(est) }, 40, modelo);
    assert.ok(r, `não achou em ${ang}°`);
    assert.ok(Math.hypot(r.ponta.x - c.ponta.x, r.ponta.y - c.ponta.y) < 5, `erro grande em ${ang}°`);
  }
});

test('baqueta mais curta na imagem (apontada para a câmera) também é achada', () => {
  const c = cena({ ang: -80, comprimento: 60 });
  const r = acharBaqueta(c, c.pegada, { x: 0, y: -1 }, 40, modelo);
  assert.ok(r && Math.hypot(r.ponta.x - c.ponta.x, r.ponta.y - c.ponta.y) < 5);
});

test('sem baqueta na imagem: não inventa', () => {
  const c = cena({ comprimento: 0 });
  assert.equal(acharBaqueta(c, c.pegada, { x: 0, y: -1 }, 40, modelo), null);
});

test('duas baquetas de cores diferentes: cada uma é achada com a calibração das duas', () => {
  const VERDE = [60, 200, 90];
  const outra = modeloDeCor(Array.from({ length: 40 }, (_, i) => VERDE.map((c) => c + ((i * 5) % 9) - 4)));
  const c = cena({ ang: -70 });
  // pinta a segunda baqueta (verde) saindo de outra mão
  const p2 = { x: 70, y: 200 }, r = (-110 * Math.PI) / 180;
  for (let d = 0; d <= 100; d++) for (let e = -2; e <= 2; e++) {
    const x = (p2.x + Math.cos(r) * d - Math.sin(r) * e) | 0, y = (p2.y + Math.sin(r) * d + Math.cos(r) * e) | 0;
    const i = (y * c.w + x) * 4; c.data[i] = VERDE[0]; c.data[i + 1] = VERDE[1]; c.data[i + 2] = VERDE[2];
  }
  const ambos = [modelo, outra];
  const a = acharBaqueta(c, c.pegada, { x: 0, y: -1 }, 40, ambos);
  const b = acharBaqueta(c, p2, { x: 0, y: -1 }, 40, ambos);
  assert.ok(a && Math.hypot(a.ponta.x - c.ponta.x, a.ponta.y - c.ponta.y) < 5);
  assert.ok(b && Math.hypot(b.ponta.x - (p2.x + Math.cos(r) * 100), b.ponta.y - (p2.y + Math.sin(r) * 100)) < 5);
});

test('baqueta da cor da pele, com mão e braço da mesma cor: acha a baqueta, não a mão', () => {
  const PELE = [214, 172, 140];
  const w = 320, h = 240, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = 150 + ((i * 2654435761) >>> 28); data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v + 5; data[i * 4 + 3] = 255; }
  const pinta = (x, y) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; data[i] = PELE[0]; data[i + 1] = PELE[1]; data[i + 2] = PELE[2]; };
  // mão (círculo) e braço largo descendo
  const mao = { x: 160, y: 170 };
  for (let y = -22; y <= 22; y++) for (let x = -22; x <= 22; x++) if (x * x + y * y < 484) pinta(mao.x + x, mao.y + y);
  for (let y = 170; y < 240; y++) for (let x = 140; x < 180; x++) pinta(x, y);
  // baqueta da mesma cor saindo para cima e para a direita
  const r = (-50 * Math.PI) / 180, comp = 110, p0 = { x: mao.x + Math.cos(r) * 18, y: mao.y + Math.sin(r) * 18 };
  for (let d = 0; d <= comp; d++) for (let e = -2; e <= 2; e++) pinta(p0.x + Math.cos(r) * d - Math.sin(r) * e, p0.y + Math.sin(r) * d + Math.cos(r) * e);
  const ponta = { x: p0.x + Math.cos(r) * comp, y: p0.y + Math.sin(r) * comp };
  // pontos da "mão" para o contorno: um anel em volta do círculo
  const pontos = Array.from({ length: 21 }, (_, i) => ({ x: mao.x + Math.cos(i) * 20, y: mao.y + Math.sin(i) * 20 }));
  const achada = acharBaqueta({ data, w, h }, mao, { x: 0, y: -1 }, 40, null, null, contornoDaMao(pontos));
  assert.ok(achada, 'não achou');
  assert.ok(Math.hypot(achada.ponta.x - ponta.x, achada.ponta.y - ponta.y) < 6, JSON.stringify(achada.ponta));
});

test('baqueta apontada para a câmera (bem curta na imagem) ainda é achada', () => {
  const c = cena({ ang: -75, comprimento: 22 });
  const pontos = Array.from({ length: 21 }, (_, i) => ({ x: c.pegada.x + Math.cos(i) * 8, y: c.pegada.y + 22 + Math.sin(i) * 14 }));
  const r = acharBaqueta(c, c.pegada, { x: 0, y: -1 }, 40, null, null, contornoDaMao(pontos));
  assert.ok(r, 'não achou a baqueta curta');
  assert.ok(Math.hypot(r.ponta.x - c.ponta.x, r.ponta.y - c.ponta.y) < 6);
});

test('daTela desfaz paraTela', () => {
  const p = { x: 0.31, y: 0.77 };
  const t = paraTela(p, 640, 480, 844, 390);
  const v = daTela(t, 640, 480, 844, 390);
  assert.ok(Math.abs(v.x - p.x) < 1e-9 && Math.abs(v.y - p.y) < 1e-9);
});
