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
        const portrait = host.current;
        let entrance = 0;
        let departure = 1;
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
          surface.style.touchAction = 'pan-y';
          const updatePointer = (clientX: number, clientY: number, timeStamp: number, touch: boolean, pressure: number) => {
            const bounds = surface.getBoundingClientRect();
            const nextX = (clientX - bounds.left) * WIDTH / bounds.width;
            const nextY = (clientY - bounds.top) * HEIGHT / bounds.height;
            const elapsed = Math.max(16, timeStamp - lastPointerTime);
            const speed = lastPointerTime ? Math.hypot(nextX - pointerX, nextY - pointerY) / elapsed : 0;
            pointerStrength = Math.min(1, 0.3 + speed * 0.8 + (touch ? pressure * 0.2 : 0));
            pointerX = nextX;
            pointerY = nextY;
            lastPointerTime = timeStamp;
          };
          surface.addEventListener('pointermove', (event: PointerEvent) => {
            updatePointer(event.clientX, event.clientY, event.timeStamp, event.pointerType === 'touch', event.pressure);
          });
          surface.addEventListener('touchmove', (event: TouchEvent) => {
            const touch = event.touches[0];
            if (touch) updatePointer(touch.clientX, touch.clientY, event.timeStamp, true, touch.force);
          }, { passive: true });
          surface.addEventListener('touchend', () => {
            pointerStrength = 0;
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
        };

        p.draw = () => {
          p.background(0);
          if (portrait && !reducedMotion) {
            const rect = portrait.getBoundingClientRect();
            const viewport = window.innerHeight;
            const entering = Math.max(0, Math.min(1, (viewport - rect.top) / (viewport * 0.55)));
            const leaving = Math.max(0, Math.min(1, rect.bottom / (viewport * 0.45)));
            // Scroll position sets the target; easing takes roughly 1–2 seconds to settle.
            const follow = 1 - Math.exp(-Math.min(p.deltaTime, 50) / 360);
            entrance = p.lerp(entrance, entering, follow);
            departure = p.lerp(departure, leaving, follow);
          }
          smoothedX = p.lerp(smoothedX, pointerX, 0.14);
          smoothedY = p.lerp(smoothedY, pointerY, 0.14);
          smoothedStrength = p.lerp(smoothedStrength, pointerStrength, 0.12);

          for (let index = 0; index < glyphs.length; index++) {
            const glyph = glyphs[index];
            if (glyph.shade < 0.045) continue;
            const row = glyph.y / HEIGHT;
            const assembled = reducedMotion ? 1 : Math.max(0, Math.min(1, (entrance - row * 0.35) / 0.65));
            const remaining = reducedMotion ? 1 : Math.max(0, Math.min(1, (departure - (1 - row) * 0.35) / 0.65));
            const clarity = assembled * remaining;
            const distortion = 1 - clarity;
            const distance = p.dist(glyph.x, glyph.y, smoothedX, smoothedY);
            const influence = reducedMotion ? 0 : Math.max(0, 1 - distance / 115) * smoothedStrength;
            const angle = Math.atan2(glyph.y - smoothedY, glyph.x - smoothedX);
            const displacement = influence * influence * 12;
            const scatterX = (p.noise(index * 0.37) - 0.5) * 100 * distortion;
            const scatterY = (p.noise(index * 0.37 + 500) - 0.5) * 80 * distortion;
            const lift = 25;
            p.fill(Math.min(255, glyph.red * 1.08 + lift), Math.min(255, glyph.green * 1.08 + lift), Math.min(255, glyph.blue * 1.08 + lift), 255 * (0.42 + clarity * 0.58));
            p.text(glyph.character, glyph.x + scatterX + Math.cos(angle) * displacement, glyph.y + scatterY + Math.sin(angle) * displacement);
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
