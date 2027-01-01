export function WaveformMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="2" y="11" width="2.4" height="6" rx="1.2" fill="#94a3b8" />
      <rect x="6.5" y="7" width="2.6" height="14" rx="1.3" fill="#e2e8f0" />
      <rect x="12.2" y="3.5" width="3.6" height="21" rx="1.8" fill="#ffffff" />
      <rect x="18.9" y="7" width="2.6" height="14" rx="1.3" fill="#e2e8f0" />
      <rect x="23.6" y="11" width="2.4" height="6" rx="1.2" fill="#94a3b8" />
    </svg>
  );
}

export function HeroWaveformSvg() {
  return (
    <svg width="78%" height="78%" viewBox="0 0 200 200" fill="none" aria-hidden="true">
      <ellipse cx="32" cy="100" rx="7" ry="18" fill="#64748b" />
      <ellipse cx="52" cy="100" rx="8" ry="34" fill="#94a3b8" />
      <ellipse cx="75" cy="100" rx="10" ry="52" fill="#cbd5e1" />
      <ellipse cx="100" cy="100" rx="12" ry="68" fill="#ffffff" />
      <ellipse cx="125" cy="100" rx="10" ry="52" fill="#cbd5e1" />
      <ellipse cx="148" cy="100" rx="8" ry="34" fill="#94a3b8" />
      <ellipse cx="168" cy="100" rx="7" ry="18" fill="#64748b" />
    </svg>
  );
}

export function GitHubIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.79 23.4c.6.11.82-.26.82-.58v-2.04c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5.99.1-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.17 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.66 1.65.25 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.82.58A12 12 0 0 0 12 .5z" />
    </svg>
  );
}

export function DownloadIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
