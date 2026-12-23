import { useEffect, useState } from 'react';

interface NavItem {
  id: string;
  label: string;
  mobileLabel: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', mobileLabel: 'Overview' },
  { id: 'story', label: 'The Story', mobileLabel: 'Story' },
  { id: 'financials', label: 'Financials', mobileLabel: 'Financials' },
  { id: 'timeline', label: 'Timeline', mobileLabel: 'Timeline' },
  { id: 'data-notes', label: 'Data Notes', mobileLabel: 'Notes' },
];

export function SectionNav() {
  const [activeId, setActiveId] = useState<string>('overview');

  useEffect(() => {
    const ids = NAV_ITEMS.map((i) => i.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <nav
      aria-label="Company report sections"
      className="no-print sticky top-0 z-20 border-y border-border bg-canvas"
    >
      <div className="mx-auto flex max-w-[var(--layout-max-width)] items-center justify-between gap-3 overflow-x-auto px-4 [scrollbar-width:none] sm:justify-start sm:gap-7 sm:px-6 lg:px-8 [&::-webkit-scrollbar]:hidden">
        {NAV_ITEMS.map((item) => {
          const isActive = activeId === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={isActive ? 'location' : undefined}
              onClick={() => setActiveId(item.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap border-b-2 text-[13px] transition-colors duration-[var(--duration-fast)] ${
                isActive
                  ? 'border-brand font-semibold text-ink'
                  : 'border-transparent font-medium text-ink-muted hover:text-ink'
              }`}
            >
              <span className="sm:hidden">{item.mobileLabel}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
