import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  /** What screen readers call the pop-up, e.g. "Your bag". */
  label: string;
  /** Called on Escape. The caller plays its own closing animation, then stops rendering the dialog. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * A full-screen, transparent native <dialog> opened with showModal(): the page behind becomes inert (Tab and screen
 * readers can't reach it), Escape calls onClose, and focus returns to whatever opened it. The children draw their own
 * backdrop, panel and animation.
 */
export default function Dialog({ label, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    // Focus the dialog itself, not its first button (in the GCash window that would be "Confirm Payment").
    dialog.focus();
    // React strict mode (dev) runs this effect twice: closing here lets the second run open it again.
    return () => {
      dialog.close();
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      tabIndex={-1}
      onCancel={(e) => {
        // A file input inside fires its own `cancel` when its picker is dismissed, and it bubbles up to here.
        if (e.target !== e.currentTarget) return;
        e.preventDefault(); // stay open while the caller's closing animation plays
        onClose();
      }}
      // The browser can still close it without a cancelable Escape. The dev remount closes and reopens it, so a close
      // event for a dialog that is open again is ignored.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-visible bg-transparent p-0 text-ink outline-none backdrop:bg-transparent"
    >
      {children}
    </dialog>
  );
}
