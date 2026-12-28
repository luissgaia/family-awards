export interface UploadTarget {
  uploadUrl: string;
  fields: Record<string, string>;
  expiresInSeconds: number;
}

export interface UploadedPhotoInfo {
  contentType: string;
  size: number;
}

export interface PhotoStorage {
  /** Devuelve los datos para subir la foto directamente desde el navegador. */
  createUpload(key: string, contentType: string, maxBytes: number): Promise<UploadTarget>;
  /** Verifica que el objeto exista y devuelve su tipo y tamaño; null si no existe. */
  inspect(key: string): Promise<UploadedPhotoInfo | null>;
  /** URL temporal para mostrar la foto (null si el objeto no existe). */
  getUrl(key: string): Promise<string | null>;
  delete(key: string): Promise<void>;
}

/**
 * Implementación en memoria para pruebas y desarrollo local. Las "URLs" de
 * subida apuntan al servidor local, que guarda el archivo en memoria y lo
 * devuelve como data URL para mostrarlo en el navegador.
 */
export class MemoryPhotoStorage implements PhotoStorage {
  private readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  constructor(private readonly uploadEndpoint = '/api/__dev/photo-upload') {}

  async createUpload(key: string, contentType: string): Promise<UploadTarget> {
    return {
      uploadUrl: `${this.uploadEndpoint}?key=${encodeURIComponent(key)}`,
      fields: { key, 'Content-Type': contentType },
      expiresInSeconds: 300,
    };
  }

  async inspect(key: string): Promise<UploadedPhotoInfo | null> {
    const object = this.objects.get(key);
    if (!object) return null;
    return { contentType: object.contentType, size: object.body.length };
  }

  async getUrl(key: string): Promise<string | null> {
    const object = this.objects.get(key);
    if (!object) return null;
    return `data:${object.contentType};base64,${object.body.toString('base64')}`;
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }

  /** Solo para el servidor local y pruebas: simula la subida del navegador. */
  put(key: string, contentType: string, body: Uint8Array): void {
    this.objects.set(key, { body: Buffer.from(body), contentType });
  }

  keys(): string[] {
    return [...this.objects.keys()];
  }
}
