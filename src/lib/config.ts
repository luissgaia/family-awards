function trimTrailingSlash(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

/**
 * URL base de la API:
 *  - VITE_API_URL si está definida (útil para apuntar a un sandbox de Amplify).
 *  - /api en desarrollo local (Vite lo redirige al servidor local del puerto 8787).
 *  - custom.apiUrl de amplify_outputs.json en el build de producción.
 */
export function getApiBaseUrl(): string {
  const fromEnv = trimTrailingSlash(import.meta.env.VITE_API_URL ?? '');
  if (fromEnv) return fromEnv;
  if (import.meta.env.DEV) return '/api';
  const fromAmplify =
    typeof __AMPLIFY_API_URL__ === 'string' ? trimTrailingSlash(__AMPLIFY_API_URL__) : '';
  return fromAmplify;
}

export function isApiConfigured(): boolean {
  return getApiBaseUrl().length > 0;
}
