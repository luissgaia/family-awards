import { useEffect, useState } from 'react';
import { getInitials } from '../../shared/people';

const PALETTES = ['pine', 'berry', 'gold', 'moss', 'plum', 'cocoa'] as const;

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

interface AvatarProps {
  name: string;
  id?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  /** URL firmada de la foto de perfil; si falla o no existe, se usan las iniciales. */
  photoUrl?: string | null;
}

export function Avatar({ name, id, size = 'md', photoUrl }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt=""
        className={`avatar avatar--${size} avatar--photo`}
        onError={() => setFailed(true)}
        loading="lazy"
        draggable={false}
      />
    );
  }

  const palette = PALETTES[hashString(id ?? name) % PALETTES.length];
  return (
    <span className={`avatar avatar--${size} avatar--${palette}`} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}
