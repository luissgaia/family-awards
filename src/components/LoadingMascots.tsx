/** Mascotas animadas (gatito y bebé con gorro navideño) para pantallas de carga. */
export function LoadingMascots({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`loading-mascots${compact ? ' loading-mascots--compact' : ''}`} aria-hidden="true">
      <span className="loading-mascots__spark loading-mascots__spark--1">✦</span>
      <span className="loading-mascots__spark loading-mascots__spark--2">✦</span>
      <span className="loading-mascots__spark loading-mascots__spark--3">✧</span>
      <img src="/loading-mascots.svg" alt="" draggable={false} />
    </div>
  );
}
