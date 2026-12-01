import { useEffect, useRef } from 'preact/hooks';
import { formatDayHeading } from '../utils/dates';
import type { JournalEntry } from '../types';

interface PhotoLightboxProps {
  day: JournalEntry | null;
  onClose: () => void;
}

export function PhotoLightbox({ day, onClose }: PhotoLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (day?.photo && !dialog.open) {
      dialog.showModal();
    } else if (!day?.photo && dialog.open) {
      dialog.close();
    }
  }, [day]);

  return (
    <dialog
      ref={dialogRef}
      class="jm-dialog"
      id="photo-lightbox"
      aria-labelledby="photo-lightbox-title"
      onClose={onClose}
    >
      <div class="jm-dialog__header">
        <h2 class="jm-dialog__title" id="photo-lightbox-title">
          {day ? formatDayHeading(day.date) : 'Daily photo moment'}
        </h2>
        <button type="button" class="jm-dialog__close" onClick={onClose}>
          Close
        </button>
      </div>
      {day?.photo && (
        <div class="jm-dialog__body jm-stack">
          <img
            class="drift-photo-lightbox-img"
            src={day.photo.dataUrl}
            alt={day.photo.caption || 'Daily photo moment'}
          />
          <p class="jm-secondary-text">
            Captured at {day.photo.capturedAt}
            {day.photo.caption ? `: ${day.photo.caption}` : ''}
          </p>
        </div>
      )}
    </dialog>
  );
}
