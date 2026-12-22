import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
import { IconButton } from './Form';

export function Dialog({
  title,
  description,
  onClose,
  children,
  className = '',
  dismissible = true,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`dialog ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
    >
      <div className="dialog-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        <IconButton
          label={`Close ${title.toLowerCase()}`}
          disabled={!dismissible}
          onClick={onClose}
        >
          <Icon name="close" />
        </IconButton>
      </div>
      {children}
    </dialog>
  );
}
