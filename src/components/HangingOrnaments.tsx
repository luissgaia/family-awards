/** Esferas navideñas colgantes decorativas (solo CSS, sin interacción). */
export function HangingOrnaments({ count = 3 }: { count?: 2 | 3 }) {
  return (
    <div className="hanging-ornaments" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className={`hanging-ornament hanging-ornament--${index + 1}`}>
          <span className="hanging-ornament__cap" />
          <span className="hanging-ornament__ball" />
        </span>
      ))}
    </div>
  );
}
