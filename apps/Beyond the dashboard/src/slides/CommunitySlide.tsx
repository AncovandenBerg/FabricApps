import { useEffect, useState } from 'react';

type Shot = { src: string; label: string };

// Screenshots are sorted by file name: 01-..., 02-..., 03-...
function toShots(modules: Record<string, string>): Shot[] {
  return Object.entries(modules)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, src]) => {
      const name = path.split('/').pop()!.replace(/^\d+-/, '').replace('.png', '').replace(/-/g, ' ');
      return { src, label: name.charAt(0).toUpperCase() + name.slice(1) };
    });
}

const LANDSCAPE = toShots(
  import.meta.glob('../assets/community/fabric-landscape/*.png', {
    eager: true,
    query: '?url',
    import: 'default',
  }) as Record<string, string>,
);

const EMPIRES = toShots(
  import.meta.glob('../assets/community/fabric-empires/*.png', {
    eager: true,
    query: '?url',
    import: 'default',
  }) as Record<string, string>,
);

function ShowcaseCard({ title, author, shots }: { title: string; author: string; shots: Shot[] }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);

  // While zoomed: Esc closes, arrows flip screenshots (and don't change slide)
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoom(false);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        setI((n) => (n + (e.key === 'ArrowRight' ? 1 : shots.length - 1)) % shots.length);
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [zoom, shots.length]);

  const tabs = (stop: boolean) => (
    <div className="cc-tabs" onClick={stop ? (e) => e.stopPropagation() : undefined}>
      {shots.map((s, n) => (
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
    <>
      <div className="community-card shown" onClick={() => setZoom(true)} role="button" title="Click to zoom in">
        <div className="cc-head">
          <b>{title}</b>
          <span>by {author}</span>
        </div>
        <img className="cc-shot" src={shots[i].src} alt={`${title}: ${shots[i].label}`} />
        <span className="cc-hint">🔍 Click to zoom in</span>
        {tabs(false)}
      </div>
      {zoom && (
        <div className="cc-zoom pop" data-modal onClick={() => setZoom(false)}>
          <button type="button" className="cc-close" aria-label="Zoom out" onClick={() => setZoom(false)}>✕</button>
          <img
            src={shots[i].src}
            alt={`${title}: ${shots[i].label}`}
            onClick={(e) => e.stopPropagation()}
          />
          {tabs(true)}
        </div>
      )}
    </>
  );
}

export function CommunitySlide() {
  return (
    <div className="intro-slide">
      <p className="eyebrow">Community</p>
      <h1>Built by the community</h1>
      <div className="community-grid two">
        <ShowcaseCard title="Fabric landscape" author="Teemu Multanen" shots={LANDSCAPE} />
        <ShowcaseCard title="Fabric empires" author="Alexander Korn" shots={EMPIRES} />
      </div>
    </div>
  );
}
