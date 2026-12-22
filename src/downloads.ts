export const BAAZAAR_CONNECT_DOWNLOADS = {
  windows: 'https://github.com/SaintShariar/baazaar-connect/releases/latest/download/Baazaar-Connect-Setup.exe',
  macos: 'https://github.com/SaintShariar/baazaar-connect/releases/latest/download/Baazaar-Connect.dmg',
  releases: 'https://github.com/SaintShariar/baazaar-connect/releases',
} as const;

export type DesktopOs = 'windows' | 'macos';

/** Best guess at the visitor's desktop OS, or null when it is neither (Linux, phones, unknown). */
export function detectDesktopOs(): DesktopOs | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const hint = `${nav.userAgentData?.platform ?? ''} ${nav.platform ?? ''} ${nav.userAgent ?? ''}`.toLowerCase();
  if (/iphone|ipad|ipod|android/.test(hint)) return null;
  if (hint.includes('win')) return 'windows';
  if (hint.includes('mac')) return 'macos';
  return null;
}
