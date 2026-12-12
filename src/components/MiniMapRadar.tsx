import React, { useEffect, useRef } from 'react';
import type { RadarBlip } from '../game/types';

interface MiniMapRadarProps {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  blips: RadarBlip[];
  inPoliceSight: boolean;
}

export const MiniMapRadar: React.FC<MiniMapRadarProps> = ({
  playerX,
  playerZ,
  playerHeading,
  blips,
  inPoliceSight,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 136;
    const cx = size / 2;
    const cy = size / 2;
    const scale = 0.42; // 1m = 0.42px -> ~160m radius visible

    ctx.clearRect(0, 0, size, size);

    // Background disc
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, size, size);

    // Draw city avenue grid relative to player
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(playerHeading);

    const roadCoords = [-150, -90, -30, 30, 90, 150];
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 5;
    for (const rc of roadCoords) {
      const rx = (rc - playerX) * scale;
      const rz = (rc - playerZ) * scale;
      ctx.beginPath();
      ctx.moveTo(rx, -180);
      ctx.lineTo(rx, 180);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-180, rz);
      ctx.lineTo(180, rz);
      ctx.stroke();
    }

    // Blips
    for (const b of blips) {
      const bx = (b.x - playerX) * scale;
      const bz = (b.z - playerZ) * scale;
      const dist = Math.hypot(bx, bz);
      const clampedDist = Math.min(dist, cx - 8);
      const ang = Math.atan2(bz, bx);
      const px = Math.cos(ang) * clampedDist;
      const py = Math.sin(ang) * clampedDist;

      if (b.kind === 'mission') {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (b.kind === 'police') {
        ctx.fillStyle = inPoliceSight ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'stash') {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      }
    }

    ctx.restore();

    // Player heading chevron in center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Outer radar border ring
    ctx.strokeStyle = inPoliceSight ? 'rgba(239, 68, 68, 0.7)' : 'rgba(6, 182, 212, 0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
  }, [playerX, playerZ, playerHeading, blips, inPoliceSight]);

  return (
    <div className="bg-[#090D16]/92 border border-white/15 rounded-xl p-1.5 shadow-lg">
      <canvas
        ref={canvasRef}
        width={136}
        height={136}
        className="w-[116px] h-[116px] sm:w-[136px] sm:h-[136px] rounded-lg block"
      />
      <div className="mt-1 flex items-center justify-between px-1 text-[11px] font-mono-tabular text-slate-400">
        <span>GPS RADAR</span>
        <span className="text-amber-400">TARGET</span>
      </div>
    </div>
  );
};
