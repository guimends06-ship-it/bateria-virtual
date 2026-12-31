import { FilesetResolver, HandLandmarker } from './vendor/mediapipe/vision_bundle.mjs';
import { PECAS, paraTela, baqueta, pecaEm, criarDetector } from './deteccao.js';
import { criarSons, criarMetronomo } from './sons.js';
import { desenharPeca } from './pecas.js';

const $ = (id) => document.getElementById(id);
const video = $('camera'), tela = $('tela'), g = tela.getContext('2d');
const sons = criarSons(), metronomo = criarMetronomo(sons), detector = criarDetector();
const CHAVE = 'bv.montagem.v1';
const batidaDe = new Map(); // peça → { t, forca }
let ia = null, comprimento = 2.5, batidas = 0, ultimoQuadro = -1, varetas = [], tempoIA = 0;
let pecas = PECAS.map((p) => ({ ...p })), modo = 'tocar', selecionada = null, arrasto = null, tocando = false;

const aviso = (texto) => { $('estado').textContent = texto; };
const W = () => innerWidth, H = () => innerHeight, lado = () => Math.min(innerWidth, innerHeight);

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
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { return await HandLandmarker.createFromOptions(arquivos, opcoes('GPU')); }
  catch { return HandLandmarker.createFromOptions(arquivos, opcoes('CPU')); }
}

function bater(peca, forca) {
  sons.tocar(peca.id, forca); // o som sai primeiro; o desenho vem no próximo quadro
  batidaDe.set(peca.id, { t: performance.now(), forca });
  $('contador').textContent = ++batidas;
}

// Processa as mãos de um quadro (pontos 0..1 da câmera). Usado também pelo teste.
function processar(maos, rotulos, agora) {
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  varetas = maos.map((pontos, i) => {
    const v = baqueta(pontos.map((p) => paraTela(p, vw, vh, W(), H())), comprimento);
    const batida = modo === 'tocar' && detector.atualizar(rotulos[i] || String(i), v.ponta.y / H(), agora / 1000);
    const peca = batida && pecaEm(v.ponta.x, v.ponta.y, W(), H(), pecas);
    if (peca) bater(peca, batida.forca);
    return v;
  });
}

function quadro(agora) {
  if (ia && video.readyState >= 2 && video.currentTime !== ultimoQuadro) {
    ultimoQuadro = video.currentTime;
    const t0 = performance.now();
    const r = ia.detectForVideo(video, t0);
    tempoIA = tempoIA ? tempoIA * 0.9 + (performance.now() - t0) * 0.1 : performance.now() - t0;
    processar(r.landmarks, (r.handedness || []).map((h) => h[0]?.categoryName), t0);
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
  for (const p of pecas) {
    const b = batidaDe.get(p.id);
    desenharPeca(g, p, p.x * W(), p.y * H(), p.r * lado(), escala, b ? agora - b.t : 1e6, b ? b.forca : 0, modo === 'montar' && selecionada === p);
  }
  if (modo === 'tocar') for (const v of varetas) {
    g.lineCap = 'round';
    g.lineWidth = 9; g.strokeStyle = 'rgba(0,0,0,.35)';
    g.beginPath(); g.moveTo(v.pegada.x + 3, v.pegada.y + 4); g.lineTo(v.ponta.x + 3, v.ponta.y + 4); g.stroke();
    const madeira = g.createLinearGradient(v.pegada.x, v.pegada.y, v.ponta.x, v.ponta.y);
    madeira.addColorStop(0, '#8a5a2b'); madeira.addColorStop(1, '#e8c28a');
    g.lineWidth = 8; g.strokeStyle = madeira;
    g.beginPath(); g.moveTo(v.pegada.x, v.pegada.y); g.lineTo(v.ponta.x, v.ponta.y); g.stroke();
    g.beginPath(); g.arc(v.ponta.x, v.ponta.y, 7, 0, Math.PI * 2); g.fillStyle = '#7fffd4'; g.fill();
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
  const p = pecaEm(e.clientX, e.clientY, W(), H(), pecas);
  selecionar(p);
  if (p) { arrasto = { dx: p.x * W() - e.clientX, dy: p.y * H() - e.clientY }; tela.setPointerCapture(e.pointerId); }
});
tela.addEventListener('pointermove', (e) => {
  if (!arrasto || !selecionada) return;
  selecionada.x = Math.min(1, Math.max(0, (e.clientX + arrasto.dx) / W()));
  selecionada.y = Math.min(1, Math.max(0, (e.clientY + arrasto.dy) / H()));
});
tela.addEventListener('pointerup', () => { if (arrasto) { arrasto = null; salvarMontagem(); } });
$('raio').addEventListener('input', (e) => { if (selecionada) { selecionada.r = Number(e.target.value) / 100; salvarMontagem(); } });
$('montar').addEventListener('click', () => alternarMontar(true));
$('pronto').addEventListener('click', () => alternarMontar(false));
$('restaurar').addEventListener('click', () => {
  pecas.forEach((p) => Object.assign(p, PECAS.find((q) => q.id === p.id)));
  selecionar(selecionada); salvarMontagem();
});

// ---- Início ----
async function comecar() {
  $('inicio').hidden = true;
  await sons.iniciar();
  aviso('Abrindo a câmera…');
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } },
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
  e.target.textContent = metronomo.alternar() ? 'Parar' : 'Metrônomo';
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
window.__bateria = { processar, pecas, sons, get batidas() { return batidas; }, get ia() { return !!ia; } };
