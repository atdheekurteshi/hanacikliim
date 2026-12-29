import React, { useEffect, useRef } from 'react';
import { formatToAlbanianDate } from '../utils/cycle';

interface DailyDeleteDialogProps {
  title?: string;
  description?: string;
  date: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DailyDeleteDialog({
  date,
  title = 'Fshij regjistrimin e ditës?',
  description = `Regjistrimi për ${formatToAlbanianDate(date)} do të fshihet nga kjo pajisje. Fshirja nuk mund të zhbëhet.`,
  onCancel,
  onConfirm
}: DailyDeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);

  const close = (action: () => void) => {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    dialog.close();
    action();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="daily-delete-title"
      aria-describedby="daily-delete-description"
      onCancel={event => {
        event.preventDefault();
        close(onCancel);
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border border-white/20 bg-panel p-6 text-white backdrop:bg-black/70"
    >
      <h2 id="daily-delete-title" className="text-lg font-bold">{title}</h2>
      <p id="daily-delete-description" className="mt-3 text-sm text-[#D7D0E8]">
        {description}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => close(onCancel)} className="min-h-11 rounded-xl bg-white/10 px-4 py-2">
          Anulo
        </button>
        <button type="button" onClick={() => close(onConfirm)} className="min-h-11 rounded-xl bg-rose-700 px-4 py-2 font-bold">
          Konfirmo fshirjen
        </button>
      </div>
    </dialog>
  );
}
