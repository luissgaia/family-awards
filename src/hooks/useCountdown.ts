import { useEffect, useMemo, useRef, useState } from 'react';
import { splitCountdown, type CountdownParts } from '../lib/format';

/**
 * Cuenta regresiva basada en la hora del servidor (evita depender del reloj
 * del dispositivo). Devuelve null si no hay fecha objetivo.
 */
export function useCountdown(
  targetIso: string | null | undefined,
  serverTimeIso: string | null | undefined,
  onExpire?: () => void,
): CountdownParts | null {
  const offsetMs = useMemo(() => {
    if (!serverTimeIso) return 0;
    const parsed = Date.parse(serverTimeIso);
    return Number.isNaN(parsed) ? 0 : parsed - Date.now();
  }, [serverTimeIso]);

  const [nowMs, setNowMs] = useState(() => Date.now() + offsetMs);

  useEffect(() => {
    setNowMs(Date.now() + offsetMs);
    if (!targetIso) return undefined;
    const interval = window.setInterval(() => setNowMs(Date.now() + offsetMs), 1000);
    return () => window.clearInterval(interval);
  }, [offsetMs, targetIso]);

  const targetMs = targetIso ? Date.parse(targetIso) : null;
  const hasTarget = targetMs !== null && !Number.isNaN(targetMs);
  const expired = hasTarget && nowMs >= targetMs;

  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const firedForTargetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hasTarget || !targetIso) return;
    if (!expired) {
      firedForTargetRef.current = null;
      return;
    }
    if (firedForTargetRef.current !== targetIso) {
      firedForTargetRef.current = targetIso;
      onExpireRef.current?.();
    }
  }, [expired, hasTarget, targetIso]);

  if (!hasTarget || targetMs === null) return null;
  return splitCountdown(targetMs - nowMs);
}
