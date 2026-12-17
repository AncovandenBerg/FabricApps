import { FORECAST, KPIS, MONTHS, SALES, linePoints, regionKpis } from './data';

const DONUT = [
  { label: 'Gifts', pct: 46, color: '#f2c811' },
  { label: 'Decor', pct: 31, color: '#605e5c' },
  { label: 'Other', pct: 23, color: '#a19f9d' },
];
const CIRC = 2 * Math.PI * 40;

export function PowerBiReportMock() {
  return (
    <div className="mock pbi">
      <div className="pbi-top">
        <b>Sales & Inventory</b>
        <span>Power BI</span>
      </div>
      <div className="pbi-body">
        <aside className="pbi-slicers">
          <h4>Region</h4>
          {['All', 'North', 'South', 'West'].map((r, i) => (
            <label key={r}><u className={i === 0 ? 'on' : ''} />{r}</label>
          ))}
          <h4>Category</h4>
          {['All', 'Gifts', 'Decor'].map((r, i) => (
            <label key={r}><u className={i === 0 ? 'on' : ''} />{r}</label>
          ))}
          <h4>Year</h4>
          {['2025', '2026'].map((r, i) => (
            <label key={r}><u className={i === 1 ? 'on' : ''} />{r}</label>
          ))}
          <h4>Channel</h4>
          {['All', 'Web shop', 'Stores'].map((r, i) => (
            <label key={r}><u className={i === 0 ? 'on' : ''} />{r}</label>
          ))}
        </aside>
        <div className="pbi-main">
          <div className="kpis">
            {KPIS.map((k) => (
              <div className="kpi" key={k.label}>
                <small>{k.label}</small>
                <strong>{k.value}</strong>
                <span>{k.delta}</span>
              </div>
            ))}
          </div>
          <div className="charts">
            <div className="chart">
              <small>Sales by month</small>
              <svg viewBox="0 0 300 150">
                {SALES.map((v, i) => (
                  <rect key={i} x={10 + i * 47} y={140 - v} width={32} height={v} fill="#f2c811" />
                ))}
              </svg>
              <div className="months">{MONTHS.map((m) => <span key={m}>{m}</span>)}</div>
            </div>
            <div className="chart">
              <small>Forecast trend</small>
              <svg viewBox="0 0 300 150">
                <polyline points={linePoints(FORECAST, 290, 130)} transform="translate(5 5)" fill="none" stroke="#605e5c" strokeWidth="3" />
              </svg>
              <div className="months">{MONTHS.map((m) => <span key={m}>{m}</span>)}</div>
            </div>
          </div>
          <div className="pbi-bottom">
            <div className="chart pbi-table">
              <small>Sales by region</small>
              <table>
                <thead>
                  <tr><th>Region</th><th>Revenue</th><th>Orders</th><th>Stock cover</th></tr>
                </thead>
                <tbody>
                  {['North', 'South', 'West', 'All'].map((r) => {
                    const [rev, ord, stock] = regionKpis(r);
                    return (
                      <tr key={r} className={r === 'All' ? 'total' : ''}>
                        <td>{r === 'All' ? 'Total' : r}</td>
                        <td>{rev.value}</td>
                        <td>{ord.value}</td>
                        <td>{stock.value}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="chart pbi-donut">
              <small>Revenue by category</small>
              <div className="donut-wrap">
                <svg viewBox="0 0 100 100">
                  {DONUT.map((d, i) => {
                    const offset = DONUT.slice(0, i).reduce((a, x) => a + x.pct, 0);
                    return (
                      <circle
                        key={d.label}
                        cx="50" cy="50" r="40" fill="none"
                        stroke={d.color} strokeWidth="16"
                        strokeDasharray={`${(d.pct / 100) * CIRC} ${CIRC}`}
                        strokeDashoffset={-(offset / 100) * CIRC}
                        transform="rotate(-90 50 50)"
                      />
                    );
                  })}
                </svg>
                <ul>
                  {DONUT.map((d) => (
                    <li key={d.label}><u style={{ background: d.color }} />{d.label} <b>{d.pct}%</b></li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="pbi-tabs"><span className="on">Overview</span><span>Regions</span><span>Stock</span></div>
    </div>
  );
}
