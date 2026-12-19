/** Square emblem tile (arch, globe and exchange hall) for compact placements. */
export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <img className="brand-mark" src="/brand/baahzaar-mark.png" width={size} height={size} alt="Baahzaar" draggable={false} />
  );
}

/** Full logo artwork on its parchment card, for hero placements like the splash and sign-in screens. */
export function BrandLogo({ className = '' }: { className?: string }) {
  return (
    <div className={`brand-logo ${className}`}>
      <img
        src="/brand/baahzaar-logo.webp"
        srcSet="/brand/baahzaar-logo-sm.webp 512w, /brand/baahzaar-logo.webp 1024w"
        sizes="(max-width: 600px) 80vw, 440px"
        width={1024}
        height={682}
        alt="Baahzaar"
        draggable={false}
      />
    </div>
  );
}

export default function Brand() {
  return (
    <div className="brand" title="Baahzaar, an OSRU Group company" aria-label="Baahzaar">
      <BrandMark size={34} />
      <div className="brand-text">
        <span className="brand-name">Baahzaar</span>
        <span className="brand-tagline">an OSRU Group company</span>
      </div>
    </div>
  );
}
