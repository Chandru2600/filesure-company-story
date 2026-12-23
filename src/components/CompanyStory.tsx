interface CompanyStoryProps {
  story: string;
}

/** Keeps labels like "FY 2016-17" from splitting awkwardly across lines while preserving searchable text. */
function renderWithUnbrokenFy(text: string) {
  const parts = text.split(/(FY \d{4}-\d{2})/g);
  return parts.map((part, idx) =>
    /^FY \d{4}-\d{2}$/.test(part) ? (
      <span key={`${part}-${idx}`} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export function CompanyStory({ story }: CompanyStoryProps) {
  return (
    <section
      id="story"
      aria-labelledby="story-heading"
      className="scroll-mt-14 py-9 sm:py-12 print:py-5 print:break-inside-avoid"
    >
      <h2
        id="story-heading"
        className="font-serif text-[21px] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[24px]"
      >
        The Story So Far
      </h2>

      <div className="mt-5 max-w-[48rem] border-l-2 border-brand pl-5 sm:pl-6">
        <p className="text-[16px] leading-[1.72] text-ink-body text-pretty sm:text-[17px] tabular-nums">
          {renderWithUnbrokenFy(story)}
        </p>
      </div>

      <p className="mt-4 max-w-[48rem] text-[13px] leading-relaxed text-ink-muted text-pretty">
        Written strictly from recorded filings in this dataset. No assumptions are made about
        business causes, loan status, or missing years.
      </p>
    </section>
  );
}
