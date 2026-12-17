import { useEffect, useState } from 'react';
import { PowerBiReportMock } from '../mocks/PowerBiReportMock';
import { FabricAppMock, type Enhancements } from '../mocks/FabricAppMock';

export function Comparison() {
  const [on, setOn] = useState<Enhancements>([false, false, false]);
  const [admin, setAdmin] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const i = Number(e.key) - 1;
        setOn((p) => p.map((v, j) => (j === i ? !v : v)) as Enhancements);
      } else if (e.key === 'a' || e.key === 'A') setOn([true, true, true]);
      else if (e.key === 'r' || e.key === 'R') setAdmin((v) => !v);
      else if (e.key === '0') {
        setOn([false, false, false]);
        setAdmin(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="cmp-slide">
      <h1>Same data. Different experience.</h1>
      <div className="cmp-cols">
        <section className="cmp-col old">
          <header>
            <span className="tag">The report</span>
            <em>Power BI, the classic way</em>
          </header>
          <PowerBiReportMock />
        </section>
        <section className="cmp-col new">
          <header>
            <span className="tag">The Fabric App</span>
            <em>Same model, enhanced experience</em>
          </header>
          <FabricAppMock on={on} admin={admin} onRole={setAdmin} />
        </section>
      </div>
    </div>
  );
}
