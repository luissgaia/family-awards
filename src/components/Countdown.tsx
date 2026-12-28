import { Hourglass } from 'lucide-react';
import { useCountdown } from '../hooks/useCountdown';

interface CountdownProps {
  targetIso: string | null;
  serverTimeIso: string;
  label: string;
  tone?: 'light' | 'dark';
  onExpire?: () => void;
}

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

export function Countdown({ targetIso, serverTimeIso, label, tone = 'light', onExpire }: CountdownProps) {
  const countdown = useCountdown(targetIso, serverTimeIso, onExpire);
  if (!countdown || !targetIso) return null;

  const units = [
    { value: countdown.days, label: 'Días' },
    { value: countdown.hours, label: 'Hrs' },
    { value: countdown.minutes, label: 'Min' },
    { value: countdown.seconds, label: 'Seg' },
  ];
  const accessibleLabel = `${label}: ${countdown.days} días, ${countdown.hours} horas, ${countdown.minutes} minutos, ${countdown.seconds} segundos.`;

  return (
    <div className={`countdown countdown--${tone}`} role="timer" aria-label={accessibleLabel}>
      <div className="countdown__label">
        <Hourglass size={14} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="countdown__grid" aria-hidden="true">
        {units.map((unit) => (
          <div className="countdown__unit" key={unit.label}>
            <span className="countdown__value">{pad(unit.value)}</span>
            <span className="countdown__caption">{unit.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
