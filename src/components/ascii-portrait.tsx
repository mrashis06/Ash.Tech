'use client';

import { useEffect, useRef } from 'react';

const WIDTH = 360;
const HEIGHT = 480;
const CELL = 6;
const CHARS = ' .:-=+*#%@';

type Glyph = { x: number; y: number; shade: number; red: number; green: number; blue: number; character: string };

export function AsciiPortrait() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    let cancelled = false;
    let sketch: import('p5').default | undefined;
    const image = new Image();
    image.src = '/profile-new.jpg';

    image.onload = async () => {
      const { default: P5 } = await import('p5');
      if (cancelled || !host.current) return;

      const buffer = document.createElement('canvas');
      buffer.width = WIDTH / CELL;
      buffer.height = HEIGHT / CELL;
      const context = buffer.getContext('2d', { willReadFrequently: true });
      if (!context) return;
      // Crop the existing portrait to keep the face, glasses and hair in frame.
      context.drawImage(image, 175, 45, 700, 930, 0, 0, buffer.width, buffer.height);
      const pixels = context.getImageData(0, 0, buffer.width, buffer.height).data;
      const glyphs: Glyph[] = [];
      for (let row = 0; row < buffer.height; row++) {
        for (let column = 0; column < buffer.width; column++) {
          const offset = (row * buffer.width + column) * 4;
          const luminance = (pixels[offset] * 0.2126 + pixels[offset + 1] * 0.7152 + pixels[offset + 2] * 0.0722) / 255;
          const shade = Math.max(0, Math.min(1, Math.pow(luminance, 0.8) * 1.2));
          glyphs.push({
            x: column * CELL + CELL / 2,
            y: row * CELL + CELL / 2,
            shade,
            red: pixels[offset],
            green: pixels[offset + 1],
            blue: pixels[offset + 2],
            character: CHARS[Math.min(CHARS.length - 1, Math.floor(shade * (CHARS.length - 1)))],
          });
        }
      }

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      sketch = new P5((p) => {
        let started = 0;
        let pointerX = -1000;
        let pointerY = -1000;
        let smoothedX = -1000;
        let smoothedY = -1000;
        let pointerStrength = 0;
        let smoothedStrength = 0;
        let lastPointerTime = 0;

        p.setup = () => {
          const canvas = p.createCanvas(WIDTH, HEIGHT);
          const surface = canvas.elt;
          surface.style.touchAction = 'none';
          surface.addEventListener('pointermove', (event: PointerEvent) => {
            const bounds = surface.getBoundingClientRect();
            const nextX = (event.clientX - bounds.left) * WIDTH / bounds.width;
            const nextY = (event.clientY - bounds.top) * HEIGHT / bounds.height;
            const elapsed = Math.max(16, event.timeStamp - lastPointerTime);
            const speed = lastPointerTime ? Math.hypot(nextX - pointerX, nextY - pointerY) / elapsed : 0;
            pointerStrength = Math.min(1, 0.3 + speed * 0.8 + (event.pointerType === 'touch' ? event.pressure * 0.2 : 0));
            pointerX = nextX;
            pointerY = nextY;
            lastPointerTime = event.timeStamp;
          });
          const release = () => { pointerStrength = 0; };
          surface.addEventListener('pointerleave', release);
          surface.addEventListener('pointerup', (event: PointerEvent) => {
            if (event.pointerType === 'touch') release();
          });
          surface.addEventListener('pointercancel', release);
          p.pixelDensity(1);
          p.frameRate(reducedMotion ? 1 : 30);
          p.textFont('monospace');
          p.textSize(7);
          p.textAlign(p.CENTER, p.CENTER);
          started = p.millis();
        };

        p.draw = () => {
          p.background(0);
          const elapsed = p.millis() - started;
          const reveal = reducedMotion ? 1 : Math.min(1, Math.max(0, (elapsed - 150) / 1700));
          if (reveal < 1) {
            const ctx = p.drawingContext as CanvasRenderingContext2D;
            ctx.globalAlpha = Math.pow(1 - reveal, 1.5);
            ctx.drawImage(image, 175, 45, 700, 930, 0, 0, WIDTH, HEIGHT);
            ctx.globalAlpha = 1;
          }

          smoothedX = p.lerp(smoothedX, pointerX, 0.14);
          smoothedY = p.lerp(smoothedY, pointerY, 0.14);
          smoothedStrength = p.lerp(smoothedStrength, pointerStrength, 0.12);

          for (const glyph of glyphs) {
            if (glyph.shade < 0.045) continue;
            const wave = (glyph.y / HEIGHT) * 0.7 + reveal * 1.15;
            if (wave < 1 && p.noise(glyph.x * 0.06, glyph.y * 0.06) > wave) continue;
            const distance = p.dist(glyph.x, glyph.y, smoothedX, smoothedY);
            const influence = reducedMotion ? 0 : Math.max(0, 1 - distance / 115) * smoothedStrength;
            const angle = Math.atan2(glyph.y - smoothedY, glyph.x - smoothedX);
            const displacement = influence * influence * 12;
            const lift = 25;
            p.fill(Math.min(255, glyph.red * 1.08 + lift), Math.min(255, glyph.green * 1.08 + lift), Math.min(255, glyph.blue * 1.08 + lift), 255 * Math.min(1, reveal * 2.5));
            p.text(glyph.character, glyph.x + Math.cos(angle) * displacement, glyph.y + Math.sin(angle) * displacement);
          }
          if (reducedMotion) p.noLoop();
        };

      }, host.current);
    };

    return () => {
      cancelled = true;
      sketch?.remove();
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-black" aria-label="Interactive ASCII portrait of Ashis Kumar Rai" role="img">
      <div ref={host} className="ascii-portrait-canvas w-full h-full [&_canvas]:!w-full [&_canvas]:!h-full" aria-hidden="true" />
    </div>
  );
}
