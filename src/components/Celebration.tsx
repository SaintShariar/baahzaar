import { useEffect, useState } from 'react';

type Particle = { id: number; x: number; dx: number; dy: number; rot: number; color: string; size: number };

const COLORS = ['#00f5a0', '#00d9ff', '#ffb020', '#ff3d71', '#c77dff', '#f6f8ff'];

/** Lightweight celebratory burst triggered on filled paper trades & wins. */
export default function Celebration({ trigger }: { trigger: number }) {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    if (!trigger) return;
    const next: Particle[] = Array.from({ length: 28 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.35;
      const dist = 90 + Math.random() * 140;
      return {
        id: trigger * 100 + i,
        x: (Math.random() - 0.5) * 40,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - 55,
        rot: Math.random() * 540 - 270,
        color: COLORS[i % COLORS.length],
        size: 5 + Math.random() * 5,
      };
    });
    setParticles(next);
    const t = window.setTimeout(() => setParticles([]), 950);
    return () => clearTimeout(t);
  }, [trigger]);

  if (!particles.length) return null;

  return (
    <div className="celebration" aria-hidden="true">
      {particles.map((p) => (
        <span
          key={p.id}
          className="confetti-dot"
          style={
            {
              width: p.size,
              height: p.size * 0.65,
              background: p.color,
              '--dx': `${p.dx}px`,
              '--dy': `${p.dy}px`,
              '--rot': `${p.rot}deg`,
              marginLeft: p.x,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
