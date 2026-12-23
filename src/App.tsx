import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawData from '../filings.json';
import { processCompanyFilings } from './data/normalize';
import { buildCompanyStory } from './data/story';
import { Header } from './components/Header';
import { Overview } from './components/Overview';
import { SectionNav } from './components/SectionNav';
import { CompanyStory } from './components/CompanyStory';
import { FinancialsSection } from './components/FinancialsSection';
import { TimelineSection } from './components/TimelineSection';
import { PeopleCapitalLoans } from './components/PeopleCapitalLoans';
import { DataNotesSection } from './components/DataNotesSection';
import { SourceInspectorDrawer } from './components/SourceInspectorDrawer';
import { EmptyState } from './components/EmptyState';
import { Logo } from './components/Logo';

export function App() {
  const dataset = useMemo(() => processCompanyFilings(rawData), []);
  const story = useMemo(() => buildCompanyStory(dataset), [dataset]);

  useEffect(() => {
    document.title = dataset.company
      ? `FileSure — Company Story | ${dataset.company}`
      : 'FileSure — Company Story';
  }, [dataset.company]);

  const [inspectedSourceIndex, setInspectedSourceIndex] = useState<number | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const handleInspect = useCallback((sourceIndex: number, triggerEl?: HTMLElement | null) => {
    if (triggerEl) {
      lastTriggerRef.current = triggerEl;
    } else if (document.activeElement instanceof HTMLElement) {
      lastTriggerRef.current = document.activeElement;
    }
    setInspectedSourceIndex(sourceIndex);
  }, []);

  const handleCloseInspector = useCallback(() => {
    setInspectedSourceIndex(null);
    const trigger = lastTriggerRef.current;
    lastTriggerRef.current = null;
    if (trigger && trigger.isConnected) {
      // Defer one tick so dialog unmount restores scroll before focusing.
      window.setTimeout(() => trigger.focus(), 0);
    }
  }, []);

  const isEmpty = dataset.rawCount === 0;
  const isAllInvalid = dataset.rawCount > 0 && dataset.invalidRecordCount === dataset.rawCount;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink-body print:min-h-0 print:bg-white">
      <a
        href="#main-content"
        className="no-print sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[var(--button-radius)] focus:border focus:border-brand focus:bg-surface focus:px-3 focus:py-2 focus:text-[13px] focus:font-medium focus:text-ink"
      >
        Skip to main content
      </a>

      <Header />

      <main id="main-content" className="flex-1">
        {isEmpty || isAllInvalid ? (
          <div className="mx-auto w-full max-w-[var(--layout-max-width)] px-4 sm:px-6 lg:px-8 print:px-0">
            <EmptyState
              variant={isEmpty ? 'empty' : 'invalid'}
              rawCount={dataset.rawCount}
              invalidCount={dataset.invalidRecordCount}
              disclaimer={dataset.disclaimer}
            />
          </div>
        ) : (
          <>
            <div className="mx-auto w-full max-w-[var(--layout-max-width)] px-4 sm:px-6 lg:px-8 print:px-0">
              <Overview dataset={dataset} />
            </div>

            <SectionNav />

            <div className="mx-auto w-full max-w-[var(--layout-max-width)] px-4 sm:px-6 lg:px-8 print:px-0">
              <CompanyStory story={story} />
              <FinancialsSection dataset={dataset} onInspect={handleInspect} />
              <TimelineSection dataset={dataset} onInspect={handleInspect} />
              <PeopleCapitalLoans dataset={dataset} onInspect={handleInspect} />
              <DataNotesSection dataset={dataset} onInspect={handleInspect} />
            </div>
          </>
        )}
      </main>

      <footer className="mt-8 border-t border-border bg-canvas print:mt-1 print:border-slate-300 print:bg-white">
        <div className="mx-auto flex max-w-[var(--layout-max-width)] flex-col gap-2 px-4 py-6 text-[12.5px] text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 print:py-1.5 print:px-0">
          <Logo variant="mono" size={18} subtitle="" />
          <p>Prepared strictly from the recorded filings in this dataset.</p>
        </div>
      </footer>

      <SourceInspectorDrawer
        dataset={dataset}
        sourceIndex={inspectedSourceIndex}
        onSelectSource={(idx) => setInspectedSourceIndex(idx)}
        onClose={handleCloseInspector}
      />
    </div>
  );
}
