import type { CSSProperties } from 'react';

interface Flake {
  left: number;
  size: number;
  delay: number;
  duration: number;
  drift: number;
  opacity: number;
}

const FLAKES: Flake[] = Array.from({ length: 26 }, (_, index) => ({
  left: (index * 37 + 9) % 100,
  size: 4 + (index % 5) * 1.8,
  delay: -((index * 7) % 19),
  duration: 13 + (index % 7) * 2.3,
  drift: (index % 2 === 0 ? 1 : -1) * (18 + (index % 5) * 12),
  opacity: 0.3 + (index % 4) * 0.16,
}));

/** Nieve decorativa en CSS puro; se oculta con prefers-reduced-motion. */
export function Snowfall({ density = 'normal' }: { density?: 'normal' | 'dense' }) {
  const flakes = density === 'dense' ? FLAKES : FLAKES.slice(0, 18);
  return (
    <div className="snowfall" aria-hidden="true">
      {flakes.map((flake, index) => (
        <span
          key={index}
          className="snowflake"
          style={
            {
              left: `${flake.left}%`,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              animationDelay: `${flake.delay}s`,
              animationDuration: `${flake.duration}s`,
              '--snow-drift': `${flake.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
