import { useEffect, useState } from 'react';

const Flow = ({ d }: { d: string }) => (
  <>
    <path d={d} className="fx-line" />
    <circle r="9" className="fx-dot">
      <animateMotion dur="2.4s" repeatCount="indefinite" path={d} />
    </circle>
  </>
);

// The Fabric item is visible on open; each click / forward key then reveals:
// 1 connectors, 2 app hosting, 3 agentic development.
const STEPS = 3;

export function IntroFabricApps() {
  const [step, setStep] = useState(0);

  // Arrow keys step through the build first; at the ends they fall through to the deck's slide navigation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      const fwd = ['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key);
      const back = ['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key);
      if (fwd && step < STEPS) {
        e.preventDefault();
        e.stopPropagation();
        setStep(step + 1);
      } else if (back && step > 0) {
        e.preventDefault();
        e.stopPropagation();
        setStep(step - 1);
      }
    };
    document.addEventListener('keydown', onKey, true); // capture: runs before the deck's window listener
    return () => document.removeEventListener('keydown', onKey, true);
  }, [step]);

  const cls = (base: string, n: number) => `${base} fx-step${step >= n ? ' on' : ''}`;

  return (
    <div className="intro-slide" style={{ height: '100%' }} onClick={() => setStep((s) => Math.min(s + 1, STEPS))}>
      <h1>What is a Fabric App?</h1>
      <div className="fx">
        <svg className="fx-svg" viewBox="0 0 1720 740" aria-hidden="true">
          <g className={cls('', 1)}><Flow d="M410 220 H600" /></g>
          <g className={cls('', 2)}><Flow d="M1310 220 H1120" /></g>
          <g className={cls('', 3)}><Flow d="M860 540 V400" /></g>
        </svg>

        <span className={cls('fx-label', 1)} style={{ left: 410, top: 170, width: 180 }}>data · actions</span>
        <span className={cls('fx-label', 2)} style={{ left: 1130, top: 170, width: 180 }}>serves the UI</span>
        <span className={cls('fx-label', 3)} style={{ left: 880, top: 448 }}>builds &amp; ships</span>

        <div className={cls('fx-node', 1)} style={{ left: 0, top: 40, width: 410, height: 360 }}>
          <b>Connectors</b>
          <ul>
            <li>Database</li>
            <li>Semantic model</li>
            <li>Fabric IQ (MCP)</li>
          </ul>
        </div>

        <div className={cls('fx-app', 0)} style={{ left: 600, top: 40, width: 520, height: 360 }}>
          <small>Fabric item</small>
          <b>Fabric App</b>
          <p>App database, GraphQL, UDF</p>
        </div>

        <div className={cls('fx-node', 2)} style={{ left: 1310, top: 40, width: 410, height: 360 }}>
          <b>App hosting</b>
          <ul>
            <li>Bring your own UI</li>
            <li>Single sign-on built in</li>
            <li>One command to deploy</li>
          </ul>
        </div>

        <div className={cls('fx-node wide', 3)} style={{ left: 310, top: 540, width: 1100, height: 190 }}>
          <div>
            <b>Agentic development</b>
            <ul className="inline">
              <li>Describe the change</li>
              <li>The agent builds it</li>
              <li>Deploy and iterate</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
