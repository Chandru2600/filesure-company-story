import { Printer } from 'lucide-react';
import { Logo } from './Logo';

export function Header() {
  return (
    <header className="border-t-2 border-brand border-b border-b-border bg-surface print:border-b-slate-300">
      <div className="mx-auto flex h-14 max-w-[var(--layout-max-width)] items-center justify-between gap-3 px-4 sm:h-15 sm:px-6 lg:px-8 print:h-12 print:px-0">
        <a
          href="#overview"
          className="inline-flex min-h-[40px] shrink-0 items-center rounded-[var(--radius-xs)] focus-visible:outline-offset-4"
          aria-label="FileSure Company Story — back to overview"
        >
          <Logo variant="primary" size={24} hideSubtitleOnMobile />
        </a>

        <button
          type="button"
          onClick={() => window.print()}
          aria-label="Print or save as PDF"
          className="no-print inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-[var(--button-radius)] border border-control-border bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors duration-[var(--duration-fast)] hover:bg-surface-muted sm:min-h-[36px] sm:px-3"
        >
          <Printer className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          <span className="hidden sm:inline">Print / PDF</span>
        </button>
      </div>
    </header>
  );
}
