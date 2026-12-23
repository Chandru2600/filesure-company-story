export type LogoVariant = 'primary' | 'mono' | 'reversed' | 'tile';

interface LogoProps {
  variant?: LogoVariant;
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  hideSubtitleOnMobile?: boolean;
}

/**
 * Original "Ledger F" mark: vertical timeline spine + two stacked filing bars.
 * Flat colours only, no gradients or shadows.
 */
export function Logo({
  variant = 'primary',
  size = 28,
  showWordmark = true,
  subtitle = 'Company Story',
  hideSubtitleOnMobile = false,
}: LogoProps) {
  const markFill =
    variant === 'reversed'
      ? '#FFFFFF'
      : variant === 'mono'
        ? '#111827'
        : '#1B365D';
  const dotFill = variant === 'primary' ? '#0F766E' : markFill;
  const wordmarkColor = variant === 'reversed' ? '#FFFFFF' : '#111827';
  const subtitleColor = variant === 'reversed' ? '#E2E8F0' : '#475569';
  const dividerColor = variant === 'reversed' ? '#64748B' : '#CBD5E1';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {variant === 'tile' ? (
        <svg
          viewBox="0 0 32 32"
          width={size}
          height={size}
          aria-hidden={showWordmark ? true : undefined}
          role={showWordmark ? undefined : 'img'}
          aria-label={showWordmark ? undefined : 'FileSure'}
          className="shrink-0"
        >
          <rect width="32" height="32" rx="6" fill="#1B365D" />
          <rect x="8" y="6" width="4" height="20" rx="1" fill="#FFFFFF" />
          <rect x="8" y="6" width="16" height="4" rx="1" fill="#FFFFFF" />
          <rect x="8" y="14" width="12" height="4" rx="1" fill="#FFFFFF" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 32 32"
          width={size}
          height={size}
          aria-hidden={showWordmark ? true : undefined}
          role={showWordmark ? undefined : 'img'}
          aria-label={showWordmark ? undefined : 'FileSure'}
          className="shrink-0"
        >
          <rect x="5" y="4" width="5" height="24" rx="1" fill={markFill} />
          <rect x="5" y="4" width="22" height="5" rx="1" fill={markFill} />
          <rect x="5" y="13.5" width="15" height="5" rx="1" fill={markFill} />
          <circle cx="24.5" cy="16" r="2.5" fill={dotFill} />
        </svg>
      )}

      {showWordmark && (
        <span className="inline-flex items-center gap-2.5 leading-none">
          <span
            className="text-[17px] font-semibold tracking-[-0.02em]"
            style={{ color: wordmarkColor }}
          >
            FileSure
          </span>
          {subtitle && (
            <span className={hideSubtitleOnMobile ? 'hidden items-center gap-2.5 sm:inline-flex' : 'inline-flex items-center gap-2.5'}>
              <span
                aria-hidden="true"
                className="h-4 w-px"
                style={{ backgroundColor: dividerColor }}
              />
              <span className="text-[13px] font-normal" style={{ color: subtitleColor }}>
                {subtitle}
              </span>
            </span>
          )}
        </span>
      )}
    </span>
  );
}
