import { FilesetResolver, HandLandmarker } from './vendor/mediapipe/vision_bundle.mjs';
import { PECAS, areaDoVideo, naArea, daArea, baqueta, pecaEm, criarDetector, criarFiltro, desvioDoTempo } from './deteccao.js';
import { modeloDeCor, acharBaqueta, contornoDaMao } from './visao.js';
import { criarSons, criarMetronomo } from './sons.js';
import { desenharPeca, desenharBaqueta } from './pecas.js';

const $ = (id) => document.getElementById(id);
const video = $('camera'), tela = $('tela'), g = tela.getContext('2d');
const sons = criarSons(), metronomo = criarMetronomo(sons), detector = criarDetector();
const CHAVE = 'bv.montagem.v2', CHAVE_COR = 'bv.cor.v1';
const cam = document.createElement('canvas'), gc = cam.getContext('2d', { willReadFrequently: true });
const angulos = new Map(); // mão → ângulo da baqueta no quadro anterior
const suave = new Map(); // mão → filtros da ponta e da pegada (desenho sem tremor)
const rastros = new Map(); // mão → últimas posições da ponta
const desvios = []; // batidas com metrônomo: desvio em ms
const memoria = new Map(); // mão → última baqueta vista, relativa à mão (para seguir quando some)
let modeloCor = null;
try { modeloCor = JSON.parse(localStorage.getItem(CHAVE_COR) || 'null'); } catch { /* sem calibração */ }
if (modeloCor && !Array.isArray(modeloCor)) modeloCor = [modeloCor]; // calibração antiga (uma baqueta)
let capturas = [];
const batidaDe = new Map(); // peça → { t, forca }
let ia = null, comprimento = 2.5, batidas = 0, ultimoQuadro = -1, varetas = [], tempoIA = 0;
let pecas = PECAS.map((p) => ({ ...p })), modo = 'tocar', selecionada = null, arrasto = null, tocando = false;

const aviso = (texto) => { $('estado').textContent = texto; };
const W = () => innerWidth, H = () => innerHeight;
// As peças ficam dentro da área onde aparece o quadro inteiro da câmera.
const A = () => areaDoVideo(video.videoWidth || 1280, video.videoHeight || 720, W(), H());
const lado = () => { const a = A(); return Math.min(a.w, a.h); };

// ---- Montagem salva no aparelho ----
function carregarMontagem() {
  try {
    const m = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    if (!m) return;
    for (const s of m.pecas || []) {
      const p = pecas.find((q) => q.id === s.id);
      if (p) Object.assign(p, { x: s.x, y: s.y, r: s.r });
    }
    if (m.sensibilidade) $('sensibilidade').value = m.sensibilidade;
    if (m.baqueta != null) $('tamanho').value = m.baqueta;
  } catch { /* montagem antiga ou corrompida: fica a padrão */ }
}
function salvarMontagem() {
  localStorage.setItem(CHAVE, JSON.stringify({
    pecas: pecas.map(({ id, x, y, r }) => ({ id, x, y, r })),
    sensibilidade: $('sensibilidade').value, baqueta: $('tamanho').value,
  }));
}
function aplicarAjustes() {
  detector.opcoes.vBatida = 2.6 - Number($('sensibilidade').value) / 10;
  comprimento = Number($('tamanho').value) / 10;
}

// ---- IA de mãos ----
async function carregarIA() {
  const arquivos = await FilesetResolver.forVisionTasks(new URL('./vendor/mediapipe/wasm', location.href).href);
  const opcoes = (delegate) => ({
    baseOptions: { modelAssetPath: './modelo/hand_landmarker.task', delegate },
    runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: 0.35, minHandPresenceConfidence: 0.35, minTrackingConfidence: 0.35, // tolera mão de lado e cruzada
  });
  try { return await HandLandmarker.createFromOptions(arquivos, opcoes('GPU')); }
  catch { return HandLandmarker.createFromOptions(arquivos, opcoes('CPU')); }
}

function bater(peca, forca) {
  sons.tocar(peca.id, forca); // o som sai primeiro; o desenho vem no próximo quadro
  if (metronomo.ligado) {
    const d = desvioDoTempo(sons.contexto.currentTime, metronomo.inicio, metronomo.bpm);
    desvios.push(d); if (desvios.length > 24) desvios.shift();
    const bons = desvios.filter((x) => Math.abs(x) <= 35).length;
    $('tempo').textContent = `${d > 0 ? '+' : ''}${d} ms · precisão ${Math.round((100 * bons) / desvios.length)}%`;
    $('tempo').className = Math.abs(d) <= 35 ? 'bom' : d < 0 ? 'cedo' : 'tarde';
  }
  batidaDe.set(peca.id, { t: performance.now(), forca });
  $('contador').textContent = ++batidas;
}

// Lê o quadro da câmera em tamanho reduzido (rápido) para a visão da baqueta.
function lerCamera() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw) return null;
  const w = 400, h = Math.round((400 * vh) / vw);
  if (cam.width !== w || cam.height !== h) { cam.width = w; cam.height = h; }
  gc.drawImage(video, 0, 0, w, h);
  return { data: gc.getImageData(0, 0, w, h).data, w, h };
}

// Baqueta de uma mão: vista na imagem (pelo formato; a calibração só ajuda) ou estimada pela mão.
function baquetaDa(pontos, id, img) {
  const area = A(), tela = (p) => naArea(p, area);
  const estimada = baqueta(pontos.map(tela), comprimento);
  if (!img) return { ...estimada, vista: false };
  const px = (i) => ({ x: pontos[i].x * img.w, y: pontos[i].y * img.h });
  const pulso = px(0), ind = px(5), med = px(9), pol = px(2);
  const pegada = { x: (pol.x + ind.x) / 2, y: (pol.y + ind.y) / 2 };
  const mao = Math.hypot(med.x - pulso.x, med.y - pulso.y);
  const contorno = contornoDaMao(pontos.map((p) => ({ x: p.x * img.w, y: p.y * img.h })));
  const achada = acharBaqueta(img, pegada, { x: ind.x - pulso.x, y: ind.y - pulso.y }, mao, modeloCor, angulos.get(id), contorno);
  const base = Math.atan2(ind.y - pulso.y, ind.x - pulso.x);
  let ponta;
  if (achada) {
    angulos.set(id, achada.angulo);
    memoria.set(id, { ang: achada.angulo - base, comp: achada.comprimento / mao, t: performance.now() });
    ponta = achada.ponta;
  } else {
    // sumiu por um instante (de frente para a câmera, borrada, cruzada): segue de onde estava
    angulos.delete(id);
    const m = memoria.get(id);
    if (!m || performance.now() - m.t > 600) return { ...estimada, vista: false };
    const ang = base + m.ang;
    ponta = { x: pegada.x + Math.cos(ang) * m.comp * mao, y: pegada.y + Math.sin(ang) * m.comp * mao };
  }
  return {
    pegada: tela({ x: pegada.x / img.w, y: pegada.y / img.h }),
    ponta: tela({ x: ponta.x / img.w, y: ponta.y / img.h }),
    vista: true,
  };
}

// Processa as mãos de um quadro (pontos 0..1 da câmera). Usado também pelo teste.
function processar(maos, rotulos, agora, img = null) {
  varetas = maos.map((pontos, i) => {
    const id = rotulos[i] || String(i);
    const v = baquetaDa(pontos, id, img);
    const a = A();
    const batida = modo === 'tocar' && detector.atualizar(id, (v.ponta.y - a.y) / a.h, agora / 1000);
    const peca = batida && pecaEm(v.ponta.x - a.x, v.ponta.y - a.y, a.w, a.h, pecas);
    if (peca) bater(peca, batida.forca);
    // desenho: posição filtrada (sem tremor) e rastro curto
    let f = suave.get(id);
    if (!f) suave.set(id, (f = [criarFiltro(), criarFiltro(), criarFiltro(), criarFiltro()]));
    const s = agora / 1000;
    const d = { ...v, pegada: { x: f[0](v.pegada.x, s), y: f[1](v.pegada.y, s) }, ponta: { x: f[2](v.ponta.x, s), y: f[3](v.ponta.y, s) } };
    const r = rastros.get(id) || []; r.push(d.ponta); if (r.length > 7) r.shift(); rastros.set(id, r); d.rastro = r;
    return d;
  });
  if (maos.length) $('vista').textContent = varetas.every((v) => v.vista) ? 'Baquetas vistas' : 'Procurando a baqueta';
}

function quadro(agora) {
  if (ia && video.readyState >= 2 && video.currentTime !== ultimoQuadro) {
    ultimoQuadro = video.currentTime;
    const t0 = performance.now();
    const r = ia.detectForVideo(video, t0);
    tempoIA = tempoIA ? tempoIA * 0.9 + (performance.now() - t0) * 0.1 : performance.now() - t0;
    processar(r.landmarks, (r.handedness || []).map((h) => h[0]?.categoryName), t0, r.landmarks.length ? lerCamera() : null);
  }
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(quadro);
  else requestAnimationFrame(quadro);
}

// ---- Desenho (separado da IA: anima a 60 quadros sem atrasar o som) ----
function ajustarTela() {
  const r = devicePixelRatio || 1;
  tela.width = innerWidth * r; tela.height = innerHeight * r;
  g.setTransform(r, 0, 0, r, 0, 0);
}
function desenhar() {
  const agora = performance.now(), escala = devicePixelRatio || 1;
  g.clearRect(0, 0, W(), H());
  const a = A();
  for (const p of pecas) {
    const b = batidaDe.get(p.id);
    desenharPeca(g, p, a.x + p.x * a.w, a.y + p.y * a.h, p.r * lado(), escala, b ? agora - b.t : 1e6, b ? b.forca : 0, modo === 'montar' && selecionada === p);
  }
  if (modo === 'tocar') for (const v of varetas) desenharBaqueta(g, v, v.rastro || []);
  // luz do tempo do metrônomo
  if (metronomo.ligado && sons.contexto) {
    const fase = (sons.contexto.currentTime - metronomo.inicio) / (60 / metronomo.bpm);
    const tempo = ((Math.floor(fase) % 4) + 4) % 4, brilho = Math.max(0, 1 - (fase - Math.floor(fase)) * 3);
    document.querySelectorAll('#batidas-luz i').forEach((el, i) => { el.style.opacity = i === tempo ? 0.35 + 0.65 * brilho : 0.18; });
  }
  if (tempoIA) $('ia').textContent = `IA ${Math.round(tempoIA)} ms`;
  requestAnimationFrame(desenhar);
}

// ---- Modo Montar: arrastar e mudar o tamanho de cada peça ----
function selecionar(p) {
  selecionada = p;
  $('nome-peca').textContent = p ? p.nome : 'Toque numa peça';
  $('raio').disabled = !p;
  if (p) $('raio').value = Math.round(p.r * 100);
}
function alternarMontar(ligar) {
  modo = ligar ? 'montar' : 'tocar';
  document.body.classList.toggle('montando', ligar);
  $('montagem').hidden = !ligar;
  if (ligar) selecionar(selecionada || pecas.find((p) => p.id === 'caixa')); else salvarMontagem();
}
tela.addEventListener('pointerdown', (e) => {
  if (modo === 'tocar') { if (tocando) bater(pecas.find((p) => p.id === 'bumbo'), 1); return; }
  const a = A(), p = pecaEm(e.clientX - a.x, e.clientY - a.y, a.w, a.h, pecas);
  selecionar(p);
  if (p) { arrasto = { dx: a.x + p.x * a.w - e.clientX, dy: a.y + p.y * a.h - e.clientY }; tela.setPointerCapture(e.pointerId); }
});
tela.addEventListener('pointermove', (e) => {
  if (!arrasto || !selecionada) return;
  const a = A();
  selecionada.x = Math.min(1, Math.max(0, (e.clientX + arrasto.dx - a.x) / a.w));
  selecionada.y = Math.min(1, Math.max(0, (e.clientY + arrasto.dy - a.y) / a.h));
});
tela.addEventListener('pointerup', () => { if (arrasto) { arrasto = null; salvarMontagem(); } });
$('raio').addEventListener('input', (e) => { if (selecionada) { selecionada.r = Number(e.target.value) / 100; salvarMontagem(); } });
$('montar').addEventListener('click', () => alternarMontar(true));
$('pronto').addEventListener('click', () => alternarMontar(false));
$('restaurar').addEventListener('click', () => {
  pecas.forEach((p) => Object.assign(p, PECAS.find((q) => q.id === p.id)));
  selecionar(selecionada); salvarMontagem();
});

// ---- Calibrar: aprende a cor da baqueta pelo círculo no meio da tela ----
const PASSOS = ['Baqueta 1 de 2: a da mão direita', 'Baqueta 2 de 2: a da mão esquerda'];
const calibrando = (sim) => {
  $('calibracao').hidden = !sim; document.body.classList.toggle('calibrando', sim);
  if (sim) { capturas = []; $('passo-cal').textContent = PASSOS[0]; $('pular-cal').hidden = true; }
};
function salvarCalibracao() {
  modeloCor = capturas;
  localStorage.setItem(CHAVE_COR, JSON.stringify(modeloCor));
  calibrando(false);
  aviso(capturas.length > 1 ? 'As duas baquetas calibradas. Bata nas peças.' : 'Baqueta calibrada (vale para as duas). Bata nas peças.');
}
$('pular-cal').addEventListener('click', salvarCalibracao);
$('calibrar').addEventListener('click', () => { if (tocando) calibrando(true); });
$('cancelar-cal').addEventListener('click', () => calibrando(false));
$('capturar').addEventListener('click', () => {
  const img = lerCamera();
  if (!img) return;
  const c = daArea({ x: W() / 2, y: H() / 2 }, A());
  const cx = Math.round(c.x * img.w), cy = Math.round(c.y * img.h), amostra = [];
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
    if (x * x + y * y > 16) continue;
    const i = ((cy + y) * img.w + (cx + x)) * 4;
    if (i >= 0 && i < img.data.length) amostra.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
  }
  if (amostra.length < 20) return;
  capturas.push(modeloDeCor(amostra));
  if (capturas.length >= 2) return salvarCalibracao();
  $('passo-cal').textContent = PASSOS[1];
  $('pular-cal').hidden = false;
});

// ---- Início ----
async function comecar() {
  $('inicio').hidden = true;
  await sons.iniciar();
  aviso('Abrindo a câmera…');
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } }, // 16:9: mais largo, nada cortado
    });
    await video.play();
  } catch {
    aviso('Sem câmera: libere o acesso à câmera para este site nos Ajustes do Safari.');
    $('inicio').hidden = false;
    return;
  }
  aviso('Carregando a inteligência artificial…');
  try { ia = await carregarIA(); } catch (e) { aviso('A IA não carregou: ' + e.message); return; }
  tocando = true;
  aviso('Pronto. Bata nas peças.');
  quadro(performance.now());
}

$('comecar').addEventListener('click', comecar);
$('sensibilidade').addEventListener('input', () => { aplicarAjustes(); salvarMontagem(); });
$('tamanho').addEventListener('input', () => { aplicarAjustes(); salvarMontagem(); });
$('metronomo').addEventListener('click', (e) => {
  if (!sons.contexto) return;
  const ligado = metronomo.alternar();
  e.target.textContent = ligado ? 'Parar' : 'Metrônomo';
  $('batidas-luz').hidden = !ligado; $('tempo').textContent = ligado ? 'Toque junto com o clique' : ''; desvios.length = 0;
});
$('menos').addEventListener('click', () => { metronomo.bpm -= 5; $('bpm').textContent = metronomo.bpm; });
$('mais').addEventListener('click', () => { metronomo.bpm += 5; $('bpm').textContent = metronomo.bpm; });
// Bumbo por pedal ou teclado Bluetooth (espaço, Enter ou setas).
addEventListener('keydown', (e) => {
  if (!tocando || ![' ', 'Enter', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) return;
  e.preventDefault();
  bater(pecas.find((p) => p.id === 'bumbo'), 1);
});
addEventListener('resize', ajustarTela);
carregarMontagem(); aplicarAjustes(); ajustarTela(); requestAnimationFrame(desenhar);

// ---- Atualização sozinha (mesmo padrão do Ritmo) ----
// Procura versão nova ao abrir, ao voltar para a frente e a cada 30 min. Chegou versão nova:
// recarrega na hora se ainda não começou a tocar; tocando, espera o app sair da frente.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const tinha = !!navigator.serviceWorker.controller;
  let pendente = false;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    const checar = () => navigator.onLine && reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checar();
      else if (pendente) location.reload();
    });
    setInterval(checar, 30 * 60000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinha) return; // primeira instalação: nada a recarregar
    if (!tocando && modo === 'tocar') location.reload(); else pendente = true;
  });
}

// Gancho de teste automatizado (não afeta o uso normal).
window.__bateria = { processar, area: A, get varetas() { return varetas; }, lerCamera, get modeloCor() { return modeloCor; }, pecas, sons, get batidas() { return batidas; }, get ia() { return !!ia; } };
