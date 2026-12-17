import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { TitleSlide } from './slides/TitleSlide';
import { IntroFabricApps } from './slides/IntroFabricApps';
import { Comparison } from './slides/Comparison';
import { AppExampleSlide } from './slides/AppExampleSlide';
import { CommunitySlide } from './slides/CommunitySlide';
import { OutroSlide } from './slides/OutroSlide';

const SLIDES: { id: string; render: () => ReactElement }[] = [
  { id: 'title', render: () => <TitleSlide /> },
  { id: 'intro', render: () => <IntroFabricApps /> },
  { id: 'comparison', render: () => <Comparison /> },
  { id: 'app-example', render: () => <AppExampleSlide /> },
  { id: 'community', render: () => <CommunitySlide /> },
  { id: 'outro', render: () => <OutroSlide /> },
];

const W = 1920;
const H = 1080;

function readIndex(): number {
  const n = parseInt(window.location.hash.replace('#/', ''), 10);
  if (Number.isNaN(n)) return 0;
  return Math.min(Math.max(n - 1, 0), SLIDES.length - 1);
}

export function Deck() {
  const [index, setIndex] = useState(readIndex);
  const [scale, setScale] = useState(1);

  const go = useCallback((i: number) => {
    const next = Math.min(Math.max(i, 0), SLIDES.length - 1);
    setIndex(next);
    window.history.replaceState(null, '', `#/${next + 1}`);
  }, []);

  useEffect(() => {
    const onResize = () =>
      setScale(Math.min(window.innerWidth / W, window.innerHeight / H));
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onHash = () => setIndex(readIndex());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      if (document.querySelector('[data-modal]')) return; // a zoomed/modal view handles its own keys
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        go(index + 1);
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(SLIDES.length - 1);
      else if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, go]);

  return (
    <div className="viewport">
      <div
        className="stage"
        style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <div className="lights" aria-hidden="true">
          {Array.from({ length: 32 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${(i % 4) * 0.5}s` }} />
          ))}
        </div>
        <div className="slide" key={SLIDES[index].id}>
          {SLIDES[index].render()}
        </div>
        <div className="progress" aria-hidden="true">
          {SLIDES.map((s, i) => (
            <i key={s.id} className={i === index ? 'on' : ''} />
          ))}
        </div>
      </div>
    </div>
  );
}
