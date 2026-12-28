export const PHOTO_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  maxMegabytes: 5,
  allowedTypes: ['image/jpeg', 'image/png', 'image/webp'],
} as const;

export type PhotoContentType = (typeof PHOTO_LIMITS.allowedTypes)[number];

export const PROFILE_PHOTO_PREFIX = 'profile-photos';

export function isAllowedPhotoType(value: unknown): value is PhotoContentType {
  return (
    typeof value === 'string' && (PHOTO_LIMITS.allowedTypes as readonly string[]).includes(value)
  );
}

export function photoExtension(contentType: PhotoContentType): 'jpg' | 'png' | 'webp' {
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/webp') return 'webp';
  return 'jpg';
}

export function buildPhotoKey(
  personId: string,
  uniqueId: string,
  contentType: PhotoContentType,
): string {
  return `${PROFILE_PHOTO_PREFIX}/${personId}/${uniqueId}.${photoExtension(contentType)}`;
}

/**
 * Valida que una clave pertenezca exactamente a la carpeta de una persona y
 * tenga una forma segura (sin rutas relativas ni extensiones no permitidas).
 */
export function isPhotoKeyForPerson(key: string, personId: string): boolean {
  const prefix = `${PROFILE_PHOTO_PREFIX}/${personId}/`;
  if (!key.startsWith(prefix)) return false;
  const fileName = key.slice(prefix.length);
  return /^[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$/.test(fileName);
}
