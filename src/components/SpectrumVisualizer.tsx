import React, { useEffect, useRef } from 'react';

interface SpectrumVisualizerProps {
  isPlaying: boolean;
  readFrequencyData: () => Uint8Array;
}

export const SpectrumVisualizer: React.FC<SpectrumVisualizerProps> = ({
  isPlaying,
  readFrequencyData,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;

    const drawFrame = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const bins = readFrequencyData();
      const barCount = 36;
      const gap = 4;
      const barWidth = Math.max(3, (width - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i += 1) {
        const binIndex = Math.min(bins.length - 1, Math.floor((i / barCount) * (bins.length * 0.72)));
        const raw = isPlaying ? bins[binIndex] / 255 : 0.06;
        const normalized = Math.max(0.06, Math.min(1, raw));
        const barH = normalized * (height - 6);
        const x = i * (barWidth + gap);
        const y = height - barH;

        ctx.fillStyle = isPlaying
          ? i < 10
            ? '#3B82F6'
            : i < 24
              ? '#60A5FA'
              : '#93C5FD'
          : 'rgba(148, 163, 184, 0.35)';

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      ctx.restore();

      if (isPlaying && !prefersReducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, readFrequencyData]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Live audio frequency spectrum"
      className="h-14 w-full block"
    />
  );
};
