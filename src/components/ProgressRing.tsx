interface ProgressRingProps {
  completed: number;
  total: number;
  size?: number;
}

export function ProgressRing({ completed, total, size = 132 }: ProgressRingProps) {
  const safeTotal = Math.max(1, total);
  const ratio = Math.max(0, Math.min(1, completed / safeTotal));
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const center = size / 2;

  return (
    <div
      className="progress-ring"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Llevas ${completed} de ${total} respuestas registradas.`}
    >
      <svg width={size} height={size} viewBox="0 0 132 132" aria-hidden="true">
        <circle cx="66" cy="66" r={radius} className="progress-ring__track" />
        <circle
          cx="66"
          cy="66"
          r={radius}
          className="progress-ring__bar"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform="rotate(-90 66 66)"
        />
      </svg>
      <div className="progress-ring__center" aria-hidden="true">
        <span className="progress-ring__value">
          {completed}
          <small>/{total}</small>
        </span>
        <span className="progress-ring__caption">respuestas</span>
      </div>
      <span className="sr-only" style={{ left: center, top: center }}>
        {completed} de {total}
      </span>
    </div>
  );
}
