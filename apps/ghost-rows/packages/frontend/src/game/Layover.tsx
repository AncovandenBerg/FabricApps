import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { Button } from './ui';

/**
 * A document laid over the office: the evidence board, the accusation form.
 *
 * The office stays behind it, dimmed, so these read as things you take out and
 * look at rather than rooms you leave. Everything inside is restyled to paper
 * by `.paper-theme` (cream sheet, dark ink, typewriter type), so the existing
 * panels match the rest of the office without being rewritten.
 *
 * Escape, the backdrop and the button all put it away, unless there is no
 * `onClose`: the case file at the start has no way back, only forward.
 */
export function Layover({
  title,
  onClose,
  children,
}: {
  title: string;
  /** Omit for a layover that has to be answered, such as the case file. */
  onClose?: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!onClose) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  return (
    <div className="layover-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="layover paper-theme"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="layover-tab">
          <span className="font-pixel text-500 uppercase tracking-[0.18em]">
            {title}
          </span>
          {onClose && (
            <Button tone="quiet" className="layover-close" onClick={onClose}>
              Put it away
            </Button>
          )}
        </div>
        <div className="layover-body">{children}</div>
      </div>
    </div>
  );
}
