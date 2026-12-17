import { useEffect, useState } from 'react';

const modules = import.meta.glob('../assets/securityMatrix/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

// Story order: groups -> members -> role matrix per environment
const ORDER = [
  ['SecurityGroups', 'Security groups'],
  ['GroupMembers', 'Group members'],
  ['RoleMatrixDev', 'Role matrix · Dev'],
  ['RoleMatrixTst', 'Role matrix · Tst'],
] as const;

const SHOTS = ORDER.map(([file, label]) => ({
  label,
  src: Object.entries(modules).find(([p]) => p.endsWith(`/${file}.png`))?.[1] ?? '',
}));

export function AppExampleSlide() {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);

  // While zoomed: Esc closes, arrows flip screenshots (and don't change slide)
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoom(false);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        setI((n) => (n + (e.key === 'ArrowRight' ? 1 : SHOTS.length - 1)) % SHOTS.length);
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [zoom]);

  const tabs = (stop: boolean) => (
    <div className="cc-tabs" onClick={stop ? (e) => e.stopPropagation() : undefined}>
      {SHOTS.map((s, n) => (
        <button
          key={s.label}
          type="button"
          className={n === i ? 'on' : ''}
          onClick={(e) => { e.stopPropagation(); setI(n); }}
        >
          {s.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="intro-slide">
      <h1>Not everything is a dashboard</h1>
      <div className="sm-head">
        <b>Fabric Security Matrix</b>
        <span>Entra security groups (Microsoft Graph) mapped to Fabric workspace roles (Fabric API), per environment.</span>
      </div>
      <div className="community-card shown sm-card" onClick={() => setZoom(true)} role="button" title="Click to zoom in">
        <div className="sm-shot">
          <img src={SHOTS[i].src} alt={`Fabric Security Matrix: ${SHOTS[i].label}`} />
        </div>
        <div className="sm-foot">
          {tabs(false)}
          <span className="cc-hint">🔍 Click to zoom in</span>
        </div>
      </div>
      {zoom && (
        <div className="cc-zoom pop" data-modal onClick={() => setZoom(false)}>
          <button type="button" className="cc-close" aria-label="Zoom out" onClick={() => setZoom(false)}>✕</button>
          <img src={SHOTS[i].src} alt={SHOTS[i].label} onClick={(e) => e.stopPropagation()} />
          {tabs(true)}
        </div>
      )}
    </div>
  );
}
