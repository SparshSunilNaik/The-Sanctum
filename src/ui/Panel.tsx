import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconClose } from './icons';

interface PanelProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  testId?: string;
}

/** A floating glass panel with a title, close button and Escape-to-close. */
export function Panel({ title, subtitle, onClose, children, className = '', testId }: PanelProps) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    ref.current?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-labelledby={id}
      className={`panel glass ${className}`}
      data-testid={testId}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <header>
        <div>
          <h2 id={id}>{title}</h2>
          {subtitle && <p className="sub">{subtitle}</p>}
        </div>
        <button className="close" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>
      </header>
      {children}
    </div>
  );
}
