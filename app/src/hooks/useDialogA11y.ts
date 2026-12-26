import { useEffect, useRef } from 'react';

/** Esc-to-close, initial focus, and focus return for modal/drawer surfaces. */
export function useDialogA11y<T extends HTMLElement = HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T | null>(null);
  const previouslyFocused = useRef<Element | null>(null);
  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([aria-label="Close"])',
    );
    (first ?? node)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previouslyFocused.current instanceof HTMLElement) previouslyFocused.current.focus();
    };
  }, [open, onClose]);
  return ref;
}
