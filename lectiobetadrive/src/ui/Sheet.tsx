import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

import { onBack } from '@/app/navigation';
import { useI18n } from '@/i18n';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  foot?: ReactNode;
  wide?: boolean;
  className?: string;
  /** Shown before the title. */
  icon?: ReactNode;
}

/** A panel above the page: at the bottom on a phone, in the middle on a larger screen. */
export function Sheet({ title, onClose, children, foot, wide, className = '', icon }: Props) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const label = useId();

  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    // The browser moves to the first button: a panel made for writing starts in its field.
    element.querySelector<HTMLElement>('[data-focus]')?.focus();
    return () => element.close();
  }, []);

  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => onBack(() => close.current()), []);

  return (
    <dialog
      ref={dialog}
      className={`sheet ${wide ? 'wide' : ''} ${className}`}
      aria-labelledby={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Outside the panel, a press lands on the dialog itself.
        if (event.target !== dialog.current) return;
        const box = dialog.current.getBoundingClientRect();
        const inside =
          event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!inside) onClose();
      }}
    >
      <div className="sheet-head">
        {icon}
        <h2 id={label}>{title}</h2>
        <button type="button" className="icon-button" aria-label={t('close')} onClick={onClose}>
          <X size={22} />
        </button>
      </div>
      <div className="sheet-body">{children}</div>
      {foot && <div className="sheet-foot">{foot}</div>}
    </dialog>
  );
}
