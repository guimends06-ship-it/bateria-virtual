# Bateria Virtual

Treine bateria sem bateria: a câmera do celular vê suas mãos com as baquetas e toca a peça em que a ponta bate.

- **Como funciona:** a IA de mãos do Google MediaPipe (roda no próprio aparelho, nada é enviado) acha as mãos. A partir da pegada, o app procura a baqueta de verdade na imagem (`visao.js`: raios a partir da mão, vence a faixa mais longa da cor da baqueta, a ponta é onde ela acaba). A cor vem da calibração (botão "Calibrar baqueta"). Sem calibração, a baqueta é estimada pela mão (ponta amarela). Toca o som quando a ponta desce rápido e freia sobre uma peça. Mais força, mais volume.
- **Peças:** prato, chimbal, caixa, tom 1, tom 2, surdo, condução e bumbo. O bumbo também sai por toque na tela ou por um pedal/teclado Bluetooth (espaço, Enter ou setas).
- **Montar bateria:** arraste cada peça e escolha o tamanho dela; fica salvo no aparelho.
- **Ajustes:** sensibilidade da batida, tamanho da baqueta (0 = a própria mão) e metrônomo.
- **App na tela de início:** Compartilhar › Adicionar à Tela de Início. Abre sem internet e se atualiza sozinho (service worker em `sw.js`; a cada versão publicada, mude `VERSAO` nele).
- **Atraso:** o som sai no primeiro quadro em que a ponta freia; os sons ficam gravados em buffers prontos; o desenho roda separado da IA. O cabeçalho mostra quanto a IA leva por quadro.
- **Uso:** iPhone deitado, apoiado de frente, a ~1,5 m. Precisa de HTTPS (por exemplo, GitHub Pages).

## Arquivos

`index.html`, `app.js` (câmera, IA, desenho), `deteccao.js` (lógica testada), `sons.js` (sons sintetizados), `pecas.js` (desenho das peças), `sw.js` e `manifest.webmanifest` (app instalável), `vendor/mediapipe/` e `modelo/` (MediaPipe Tasks Vision 1.5.0 e modelo `hand_landmarker`, Apache-2.0, ver `vendor/mediapipe/LICENSE`).

## Testes

`npm test`

## Limitações

A câmera vê 30–60 quadros por segundo, então há um pequeno atraso. A baqueta é estimada pela mão, não vista diretamente: ajuste o tamanho no controle "Baqueta". Serve para treino de ritmo e coordenação, não substitui uma bateria eletrônica.
