// Run once: node generate-icons.js
import { createCanvas } from 'canvas';
import fs from 'fs';

function drawIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  // Background
  const grad = ctx.createRadialGradient(size/2, size/2, size*0.1, size/2, size/2, size/2);
  grad.addColorStop(0, '#2d0073');
  grad.addColorStop(1, '#160042');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, size * 0.2);
  ctx.fill();
  // Lightning bolt ⚡
  ctx.fillStyle = '#fbbf24';
  ctx.font = `bold ${size * 0.55}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚡', size / 2, size / 2 + size * 0.03);
  return canvas.toBuffer('image/png');
}

fs.writeFileSync('./public/icon-192.png', drawIcon(192));
fs.writeFileSync('./public/icon-512.png', drawIcon(512));
console.log('Icons generated!');
