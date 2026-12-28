import { useEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
}

/**
 * Envoltorio de <dialog> nativo: atrapa el foco, cierra con Escape y con clic
 * en el fondo. El contenido solo se monta cuando está abierto.
 */
export function Modal({ open, onClose, titleId, children, className = '', dismissible = true }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      document.body.classList.add('modal-open');
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    return () => {
      document.body.classList.remove('modal-open');
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={`modal ${className}`.trim()}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current && dismissible) onClose();
      }}
    >
      {open ? <div className="modal__panel">{children}</div> : null}
    </dialog>
  );
}
