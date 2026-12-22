import { useEffect, useMemo } from 'react';
import { BAAZAAR_CONNECT_DOWNLOADS, detectDesktopOs, type DesktopOs } from '../downloads';
import '../downloads.css';

const OPTIONS: { os: DesktopOs; label: string; href: string }[] = [
  { os: 'windows', label: 'Download for Windows (.exe)', href: BAAZAAR_CONNECT_DOWNLOADS.windows },
  { os: 'macos', label: 'Download for macOS (.dmg)', href: BAAZAAR_CONNECT_DOWNLOADS.macos },
];

export const DownloadIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <path d="M10 3v9.5M6 9l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4 14.5V16.5h12v-2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function DownloadsDialog({ onClose }: { onClose: () => void }) {
  const detected = useMemo(detectDesktopOs, []);
  const ordered = detected ? [...OPTIONS].sort((a, b) => Number(b.os === detected) - Number(a.os === detected)) : OPTIONS;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop center" onMouseDown={onClose}>
      <div className="modal downloads-modal" role="dialog" aria-modal="true" aria-labelledby="downloads-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>Downloads</span>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="downloads-body">
          <div className="downloads-hero">
            <span className="downloads-badge" aria-hidden="true">
              <DownloadIcon size={22} />
            </span>
            <div>
              <h2 id="downloads-title">Baazaar Connect</h2>
              <p className="downloads-tagline">A multi-asset desktop trading terminal for forex, stocks and futures, with built-in paper trading.</p>
            </div>
          </div>

          <div className="downloads-actions">
            {ordered.map((o) => {
              const primary = !detected || o.os === detected;
              return (
                <a key={o.os} className={`btn ${primary ? 'primary' : 'ghost'} downloads-btn`} href={o.href}>
                  <DownloadIcon />
                  {o.label}
                </a>
              );
            })}
          </div>
          {detected && <p className="muted small downloads-detected">We picked {detected === 'windows' ? 'Windows' : 'macOS'} based on your device.</p>}
          <a className="downloads-notes" href={BAAZAAR_CONNECT_DOWNLOADS.releases} target="_blank" rel="noopener noreferrer">
            Release notes and all versions ↗
          </a>

          <dl className="downloads-fine">
            <div>
              <dt>System requirements</dt>
              <dd>Windows 10/11 (x64). macOS 11 or later (Apple Silicon and Intel).</dd>
            </div>
            <div>
              <dt>Installing</dt>
              <dd>
                Builds are not code-signed yet, so Windows SmartScreen or macOS Gatekeeper may show a warning. On Windows, choose
                More info, then Run anyway. On macOS, right-click the app and choose Open.
              </dd>
            </div>
          </dl>
          <p className="downloads-disclaimer muted small">Paper trading only. Simulated prices are clearly labelled. Not investment advice.</p>
        </div>
      </div>
    </div>
  );
}
