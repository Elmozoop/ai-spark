/**
 * Draws the three hero sheets as masks: red holds ink, green holds accent light.
 * The shader colours them, so one set of textures works for both themes.
 */

export const SHEET_WIDTH = 1280;
export const SHEET_HEIGHT = 800;
const INK = '#f00';
const LIGHT = '#0f0';

/* A fixed pattern that looks like a QR code but encodes nothing. */
const QR = [
  '111111100101101111111', '100000101100101000001', '101110100011101011101', '101110101010001011101', '101110100110101011101',
  '100000101001001000001', '111111101010101111111', '000000001101100000000', '101101110010111010110', '010110001110010110101',
  '111010110101101001011', '001101001011010111000', '110010111100101011101', '000000001011010100110', '111111100110111010011',
  '100000101101000101100', '101110100101111110101', '101110101010010011010', '101110100111011101011', '100000101100101010110', '111111101011010111101',
];
const LINES = [{ y: 256, w: 432 }, { y: 352, w: 320 }, { y: 448, w: 192 }];

function sheet(draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET_WIDTH;
  canvas.height = SHEET_HEIGHT;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#000';
  context.fillRect(0, 0, SHEET_WIDTH, SHEET_HEIGHT);
  context.globalCompositeOperation = 'lighter';
  draw(context);
  return canvas;
}

function bar(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number, stroke = false) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  if (stroke) context.stroke();
  else context.fill();
}

const drawDocument = (context: CanvasRenderingContext2D) => {
  // Fine wavy lines, as on security paper
  context.strokeStyle = '#003a00';
  context.lineWidth = 2;
  for (let i = 0; i < 44; i++) {
    context.beginPath();
    for (let x = 0; x <= SHEET_WIDTH; x += 16) {
      const y = i * 20 - 40 + Math.sin(x / 150 + i * 0.22) * 34 + Math.sin(x / 61 - i * 0.4) * 8;
      if (x) context.lineTo(x, y);
      else context.moveTo(x, y);
    }
    context.stroke();
  }
  context.fillStyle = '#b00000';
  bar(context, 80, 88, 448, 32, 16);
  context.fillStyle = '#5a0000';
  bar(context, 80, 208, 272, 336, 32);
  context.fillStyle = '#900000';
  context.beginPath();
  context.arc(216, 336, 64, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(216, 544, 104, 112, 0, Math.PI, 0);
  context.fill();
  for (const { y, w } of LINES) bar(context, 416, y, w, 32, 16);
  context.fillStyle = '#c80000';
  bar(context, 416, 640, 400, 48, 24);
  QR.forEach((row, r) => [...row].forEach((on, c) => {
    if (on === '1') context.fillRect(904 + c * 12, 456 + r * 12, 12, 12);
  }));
};

const drawReading = (context: CanvasRenderingContext2D) => {
  context.strokeStyle = INK;
  context.lineWidth = 4;
  for (const { y, w } of LINES) bar(context, 396, y - 20, w + 40, 72, 16, true);
  bar(context, 884, 436, 292, 292, 16, true);
  context.strokeStyle = LIGHT;
  context.setLineDash([16, 16]);
  context.beginPath();
  context.moveTo(868, 272);
  context.lineTo(1030, 272);
  context.lineTo(1030, 436);
  context.stroke();
};

const drawPixels = (context: CanvasRenderingContext2D) => {
  for (let r = 0; r < 25; r++) {
    for (let c = 0; c < 40; c++) {
      const pasted = c >= 13 && c <= 26 && r >= 7 && r <= 9;
      const variation = ((c * 7 + r * 13) % 11) / 11;
      context.fillStyle = pasted ? `rgb(0 ${150 + variation * 105} 0)` : `rgb(${10 + variation * 26} 0 0)`;
      context.fillRect(c * 32 + 2, r * 32 + 2, 28, 28);
    }
  }
  context.strokeStyle = LIGHT;
  context.lineWidth = 4;
  bar(context, 408, 216, 464, 112, 16, true);
};

export const drawSheets = () => [drawDocument, drawReading, drawPixels].map(sheet);
