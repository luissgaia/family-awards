import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { Camera, CircleAlert, LoaderCircle, Trash2, Upload } from 'lucide-react';
import {
  PHOTO_LIMITS,
  isAllowedPhotoType,
  type PhotoContentType,
} from '../../shared/photos';
import { useToast } from '../hooks/useToast';
import { api } from '../lib/api';
import { Avatar } from './Avatar';
import { Modal } from './Modal';

interface PhotoSelection {
  file: File;
  contentType: PhotoContentType;
  previewUrl: string;
  width: number;
  height: number;
}

interface CropState {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

const CROP_VIEWPORT = 200;
const CROPPED_IMAGE_SIZE = 512;

function displayScale(selection: PhotoSelection, zoom: number): number {
  return (CROP_VIEWPORT / Math.min(selection.width, selection.height)) * zoom;
}

function clampCrop(selection: PhotoSelection, crop: CropState): CropState {
  const scale = displayScale(selection, crop.zoom);
  const maxX = Math.max(0, (selection.width * scale - CROP_VIEWPORT) / 2);
  const maxY = Math.max(0, (selection.height * scale - CROP_VIEWPORT) / 2);
  return {
    zoom: crop.zoom,
    offsetX: Math.max(-maxX, Math.min(maxX, crop.offsetX)),
    offsetY: Math.max(-maxY, Math.min(maxY, crop.offsetY)),
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No pudimos leer la imagen. Prueba con otro archivo.'));
    image.src = url;
  });
}

async function createCroppedFile(selection: PhotoSelection, crop: CropState): Promise<File> {
  const image = await loadImage(selection.previewUrl);
  const scale = displayScale(selection, crop.zoom);
  const sourceSize = CROP_VIEWPORT / scale;
  const sourceX =
    selection.width / 2 - (CROP_VIEWPORT / 2 + crop.offsetX) / scale;
  const sourceY =
    selection.height / 2 - (CROP_VIEWPORT / 2 + crop.offsetY) / scale;

  const canvas = document.createElement('canvas');
  canvas.width = CROPPED_IMAGE_SIZE;
  canvas.height = CROPPED_IMAGE_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No pudimos preparar el recorte de la foto.');
  context.fillStyle = '#fffdf9';
  context.fillRect(0, 0, CROPPED_IMAGE_SIZE, CROPPED_IMAGE_SIZE);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceSize,
    sourceSize,
    0,
    0,
    CROPPED_IMAGE_SIZE,
    CROPPED_IMAGE_SIZE,
  );

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.9);
  });
  if (!blob) throw new Error('No pudimos generar la foto recortada.');
  const baseName = selection.file.name.replace(/\.[^.]+$/, '') || 'perfil';
  return new File([blob], `${baseName}-recortada.jpg`, { type: 'image/jpeg' });
}

interface ProfilePhotoModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  person: { id: string; name: string; photoUrl: string | null };
  onUpdated: () => Promise<unknown> | unknown;
}

export function ProfilePhotoModal({
  open,
  onClose,
  token,
  person,
  onUpdated,
}: ProfilePhotoModalProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    zoom: number;
  } | null>(null);
  const [selection, setSelection] = useState<PhotoSelection | null>(null);
  const [crop, setCrop] = useState<CropState>({ zoom: 1, offsetX: 0, offsetY: 0 });
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const busy = uploading || removing;

  useEffect(() => {
    if (open) {
      setSelection(null);
      setCrop({ zoom: 1, offsetX: 0, offsetY: 0 });
      setError(null);
      setUploading(false);
      setRemoving(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } else {
      setSelection(null);
      setCrop({ zoom: 1, offsetX: 0, offsetY: 0 });
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!selection) return undefined;
    return () => URL.revokeObjectURL(selection.previewUrl);
  }, [selection]);

  function close() {
    if (busy) return;
    onClose();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const contentType = file.type;
    if (!isAllowedPhotoType(contentType)) {
      setSelection(null);
      setError('Elige una imagen en formato JPG, PNG o WEBP.');
      return;
    }
    if (file.size <= 0) {
      setSelection(null);
      setError('El archivo está vacío. Elige otra imagen.');
      return;
    }
    if (file.size > PHOTO_LIMITS.maxBytes) {
      setSelection(null);
      setError(
        `La foto pesa ${(file.size / (1024 * 1024)).toFixed(1)} MB. El máximo es ${PHOTO_LIMITS.maxMegabytes} MB.`,
      );
      return;
    }
    setError(null);
    const previewUrl = URL.createObjectURL(file);
    void loadImage(previewUrl)
      .then((image) => {
        if (!image.naturalWidth || !image.naturalHeight) {
          URL.revokeObjectURL(previewUrl);
          setError('No pudimos leer las dimensiones de la imagen. Prueba con otra foto.');
          return;
        }
        setSelection({
          file,
          contentType,
          previewUrl,
          width: image.naturalWidth,
          height: image.naturalHeight,
        });
        setCrop({ zoom: 1, offsetX: 0, offsetY: 0 });
      })
      .catch((caught) => {
        URL.revokeObjectURL(previewUrl);
        setSelection(null);
        setError(caught instanceof Error ? caught.message : 'No pudimos leer la imagen.');
      });
  }

  function handleZoomChange(nextZoom: number) {
    if (!selection) return;
    setCrop((current) =>
      clampCrop(selection, {
        zoom: nextZoom,
        offsetX: current.offsetX,
        offsetY: current.offsetY,
      }),
    );
  }

  function centerCrop() {
    setCrop({ zoom: 1, offsetX: 0, offsetY: 0 });
  }

  function handleCropPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!selection || busy) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: crop.offsetX,
      originY: crop.offsetY,
      zoom: crop.zoom,
    };
  }

  function handleCropPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || !selection || drag.pointerId !== event.pointerId) return;
    const next = clampCrop(selection, {
      zoom: drag.zoom,
      offsetX: drag.originX + (event.clientX - drag.startX),
      offsetY: drag.originY + (event.clientY - drag.startY),
    });
    setCrop(next);
  }

  function handleCropPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  }

  async function handleUpload() {
    if (!selection || busy) return;
    setUploading(true);
    setError(null);
    try {
      const croppedFile = await createCroppedFile(selection, clampCrop(selection, crop));
      const target = await api.requestPhotoUpload(token, 'image/jpeg');

      const form = new FormData();
      for (const [field, value] of Object.entries(target.fields)) {
        form.append(field, value);
      }
      // S3 exige que el archivo sea el último campo del formulario.
      form.append('file', croppedFile);

      let uploadResponse: Response;
      try {
        uploadResponse = await fetch(target.uploadUrl, { method: 'POST', body: form });
      } catch {
        throw new Error('No pudimos subir la foto. Revisa tu conexión e inténtalo de nuevo.');
      }
      if (!uploadResponse.ok) {
        throw new Error('No pudimos subir la foto al almacenamiento. Inténtalo de nuevo.');
      }

      await api.confirmPhoto(token, target.key);
      await onUpdated();
      toast.success('¡Foto de perfil actualizada!');
      onClose();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'No pudimos guardar tu foto. Inténtalo de nuevo.',
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    if (busy) return;
    setRemoving(true);
    setError(null);
    try {
      await api.removePhoto(token);
      await onUpdated();
      toast.success('Foto de perfil eliminada.');
      onClose();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'No pudimos quitar tu foto. Inténtalo de nuevo.',
      );
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      titleId="photo-modal-title"
      dismissible={!busy}
      className="photo-modal"
    >
      <div className="modal__icon modal__icon--photo" aria-hidden="true">
        <Camera size={22} />
      </div>
      <h2 id="photo-modal-title" className="modal__title">
        Tu foto de perfil
      </h2>
      <p className="modal__text">
        Elige una foto para que la familia te reconozca en el panel y en tu papeleta. Se guarda en
        un espacio privado y solo se muestra dentro de {`Family Awards 2026`}.
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept={PHOTO_LIMITS.allowedTypes.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileChange}
      />

      {selection ? (
        <div className="photo-modal__body photo-modal__body--crop">
          <div
            className="photo-crop"
            role="group"
            aria-label="Recortar foto de perfil"
            onPointerDown={handleCropPointerDown}
            onPointerMove={handleCropPointerMove}
            onPointerUp={handleCropPointerEnd}
            onPointerCancel={handleCropPointerEnd}
          >
            <img
              src={selection.previewUrl}
              alt="Vista previa de la foto seleccionada"
              className="photo-crop__img"
              draggable={false}
              style={
                {
                  width: `${selection.width * displayScale(selection, crop.zoom)}px`,
                  height: `${selection.height * displayScale(selection, crop.zoom)}px`,
                  transform: `translate(-50%, -50%) translate(${crop.offsetX}px, ${crop.offsetY}px)`,
                } as CSSProperties
              }
            />
            <span className="photo-crop__ring" aria-hidden="true" />
          </div>
          <div className="photo-modal__info">
            <strong>Nueva foto seleccionada</strong>
            <p>
              Arrastra la imagen para encuadrarla dentro del círculo y ajusta el zoom. Se guardará
              recortada así.
            </p>
            <span className="photo-modal__file">
              {selection.file.name} · {Math.max(1, Math.round(selection.file.size / 1024))} KB
            </span>
            <div className="photo-crop__controls">
              <label className="photo-crop__zoom">
                <span>Zoom</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={crop.zoom}
                  onChange={(event) => handleZoomChange(Number(event.target.value))}
                  aria-label="Zoom de la foto"
                  disabled={busy}
                />
                <span>{Math.round(crop.zoom * 100)}%</span>
              </label>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={centerCrop}
                disabled={busy}
              >
                Centrar
              </button>
            </div>
            <div className="photo-modal__controls">
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => {
                  setSelection(null);
                  setCrop({ zoom: 1, offsetX: 0, offsetY: 0 });
                  setError(null);
                }}
                disabled={busy}
              >
                Cancelar selección
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="photo-modal__body">
          <div className="photo-modal__portrait">
            <Avatar
              name={person.name}
              id={person.id}
              size="xl"
              photoUrl={person.photoUrl}
            />
          </div>
          <div className="photo-modal__info">
            <strong>{person.photoUrl ? 'Tu foto actual' : 'Aún no tienes foto'}</strong>
            <p>
              JPG, PNG o WEBP · máximo {PHOTO_LIMITS.maxMegabytes} MB. Puedes cambiarla o quitarla
              cuando quieras.
            </p>
            <div className="photo-modal__controls">
              <button
                type="button"
                className="btn btn--soft btn--small"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                <Upload size={15} aria-hidden="true" />
                {person.photoUrl ? 'Cambiar foto' : 'Elegir foto'}
              </button>
              {person.photoUrl ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--small btn--danger-text"
                  onClick={() => void handleRemove()}
                  disabled={busy}
                >
                  {removing ? (
                    <LoaderCircle size={15} className="spin" aria-hidden="true" />
                  ) : (
                    <Trash2 size={15} aria-hidden="true" />
                  )}
                  {removing ? 'Quitando…' : 'Quitar foto'}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {error ? (
        <p className="form-error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <div className="modal__actions">
        <button type="button" className="btn btn--ghost" onClick={close} disabled={busy}>
          Cerrar
        </button>
        {selection ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void handleUpload()}
            disabled={busy}
          >
            {uploading ? (
              <LoaderCircle size={16} className="spin" aria-hidden="true" />
            ) : (
              <Upload size={16} aria-hidden="true" />
            )}
            {uploading ? 'Subiendo…' : 'Subir foto'}
          </button>
        ) : null}
      </div>
    </Modal>
  );
}
