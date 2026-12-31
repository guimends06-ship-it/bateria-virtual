# Bateria Virtual

Treine bateria sem bateria: a câmera do celular vê suas mãos com as baquetas e toca a peça em que a ponta bate.

- **Como funciona:** a IA de mãos do Google MediaPipe (roda no próprio aparelho, nada é enviado) acha as mãos; o app estima a baqueta a partir da mão e toca o som quando a ponta desce rápido e freia sobre uma peça. Mais força, mais volume.
- **Peças:** prato, chimbal, caixa, tom 1, tom 2, surdo, condução e bumbo. O bumbo também sai por toque na tela ou por um pedal/teclado Bluetooth (espaço, Enter ou setas).
- **Ajustes:** sensibilidade da batida, tamanho da baqueta (0 = a própria mão) e metrônomo.
- **Uso:** iPhone deitado, apoiado de frente, a ~1,5 m. Precisa de HTTPS (por exemplo, GitHub Pages).

## Arquivos

`index.html`, `app.js` (câmera, IA, desenho), `deteccao.js` (lógica testada), `sons.js` (sons sintetizados), `vendor/mediapipe/` e `modelo/` (MediaPipe Tasks Vision 1.5.0 e modelo `hand_landmarker`, Apache-2.0, ver `vendor/mediapipe/LICENSE`).

## Testes

`npm test`

## Limitações

A câmera vê 30–60 quadros por segundo, então há um pequeno atraso. A baqueta é estimada pela mão, não vista diretamente: ajuste o tamanho no controle "Baqueta". Serve para treino de ritmo e coordenação, não substitui uma bateria eletrônica.
