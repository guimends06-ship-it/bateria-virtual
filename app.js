import { FilesetResolver, HandLandmarker } from './vendor/mediapipe/vision_bundle.mjs';
import { PECAS, paraTela, baqueta, pecaEm, criarDetector } from './deteccao.js';
import { criarSons, criarMetronomo } from './sons.js';

const $ = (id) => document.getElementById(id);
const video = $('camera'), tela = $('tela'), g = tela.getContext('2d');
const sons = criarSons(), metronomo = criarMetronomo(sons), detector = criarDetector();
const brilho = new Map(); // peça → instante da última batida
let ia = null, comprimento = 2.5, batidas = 0, ultimoQuadro = -1;

function aviso(texto) { $('estado').textContent = texto; }

async function carregarIA() {
  const base = new URL('./vendor/mediapipe/wasm', location.href).href;
  const arquivos = await FilesetResolver.forVisionTasks(base);
  const opcoes = (delegate) => ({
    baseOptions: { modelAssetPath: './modelo/hand_landmarker.task', delegate },
    runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { return await HandLandmarker.createFromOptions(arquivos, opcoes('GPU')); }
  catch { return HandLandmarker.createFromOptions(arquivos, opcoes('CPU')); }
}

function ajustarTela() {
  const r = devicePixelRatio || 1;
  tela.width = innerWidth * r; tela.height = innerHeight * r;
  g.setTransform(r, 0, 0, r, 0, 0);
}

function bater(peca, forca) {
  sons.tocar(peca.id, forca);
  brilho.set(peca.id, performance.now());
  $('contador').textContent = ++batidas;
}

// Processa as mãos de um quadro (pontos 0..1 da câmera). Usado também pelo teste.
function processar(maos, rotulos, agora) {
  const W = innerWidth, H = innerHeight, vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  const varetas = [];
  maos.forEach((pontos, i) => {
    const px = pontos.map((p) => paraTela(p, vw, vh, W, H));
    const v = baqueta(px, comprimento);
    varetas.push(v);
    const batida = detector.atualizar(rotulos[i] || String(i), v.ponta.y / H, agora / 1000);
    if (!batida) return;
    const peca = pecaEm(v.ponta.x / W, v.ponta.y / H);
    if (peca) bater(peca, batida.forca);
  });
  desenhar(varetas, agora);
}

function desenhar(varetas, agora) {
  const W = innerWidth, H = innerHeight;
  g.clearRect(0, 0, W, H);
  for (const p of PECAS) {
    const aceso = Math.max(0, 1 - (agora - (brilho.get(p.id) ?? -1e9)) / 180);
    g.beginPath();
    g.ellipse(p.x * W, p.y * H, p.rx * W, p.ry * H, 0, 0, Math.PI * 2);
    g.fillStyle = p.cor + (aceso ? 'aa' : '22');
    g.fill();
    g.lineWidth = 2 + aceso * 6; g.strokeStyle = p.cor; g.stroke();
    g.fillStyle = '#fff'; g.font = '600 14px system-ui'; g.textAlign = 'center';
    g.fillText(p.nome, p.x * W, p.y * H + 5);
  }
  for (const v of varetas) {
    g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = '#d9a66b';
    g.beginPath(); g.moveTo(v.pegada.x, v.pegada.y); g.lineTo(v.ponta.x, v.ponta.y); g.stroke();
    g.beginPath(); g.arc(v.ponta.x, v.ponta.y, 9, 0, Math.PI * 2); g.fillStyle = '#7fffd4'; g.fill();
  }
}

function quadro() {
  const agora = performance.now();
  if (ia && video.readyState >= 2 && video.currentTime !== ultimoQuadro) {
    ultimoQuadro = video.currentTime;
    const r = ia.detectForVideo(video, agora);
    processar(r.landmarks, (r.handedness || []).map((h) => h[0]?.categoryName), agora);
  }
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(quadro);
  else requestAnimationFrame(quadro);
}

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
  } catch (e) {
    aviso('Sem câmera: libere o acesso à câmera para este site nos Ajustes do Safari.');
    $('inicio').hidden = false;
    return;
  }
  aviso('Carregando a inteligência artificial…');
  try { ia = await carregarIA(); }
  catch (e) { aviso('A IA não carregou: ' + e.message); return; }
  aviso('Pronto. Bata nas peças.');
  quadro();
}

$('comecar').addEventListener('click', comecar);
$('sensibilidade').addEventListener('input', (e) => { detector.opcoes.vBatida = 2.6 - Number(e.target.value) / 10; });
$('tamanho').addEventListener('input', (e) => { comprimento = Number(e.target.value) / 10; });
$('metronomo').addEventListener('click', (e) => { e.target.textContent = metronomo.alternar() ? 'Parar' : 'Metrônomo'; });
$('menos').addEventListener('click', () => { metronomo.bpm -= 5; $('bpm').textContent = metronomo.bpm; });
$('mais').addEventListener('click', () => { metronomo.bpm += 5; $('bpm').textContent = metronomo.bpm; });
// Bumbo pelo toque na tela ou por pedal/teclado Bluetooth (espaço, Enter ou setas).
tela.addEventListener('pointerdown', () => bater(PECAS.find((p) => p.id === 'bumbo'), 1));
addEventListener('keydown', (e) => {
  if ([' ', 'Enter', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) {
    e.preventDefault();
    bater(PECAS.find((p) => p.id === 'bumbo'), 1);
  }
});
addEventListener('resize', ajustarTela);
ajustarTela();
desenhar([], performance.now());

// Gancho de teste automatizado (não afeta o uso normal).
window.__bateria = { processar, get batidas() { return batidas; }, get ia() { return !!ia; }, sons };
