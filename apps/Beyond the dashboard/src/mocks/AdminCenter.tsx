import { feedbackStats, type Entry } from './FeedbackPanel';

// Fictional operational data for the admin center
export const FAILURE_COUNT = 3;
const USERS = [
  { name: 'Anco van den Berg', role: 'Admin', seen: 'now' },
  { name: 'Sophie de Vries', role: 'Planner', seen: '12 min ago' },
  { name: 'Mark Jansen', role: 'Planner', seen: '1 h ago' },
  { name: 'Lena Bakker', role: 'Viewer', seen: 'yesterday' },
  { name: 'Tom Visser', role: 'Viewer', seen: '3 days ago' },
];
const REFRESHES = [
  { item: 'Sales semantic model', when: 'Today 06:02', took: '1m 42s' },
  { item: 'Inventory lakehouse', when: 'Today 05:30', took: '4m 10s' },
  { item: 'Forecast ML scoring', when: 'Yesterday 22:15', took: '12m 03s' },
];
const FAILURES = [
  { item: 'Warehouse feed', when: 'Yesterday 03:12', why: 'Source timeout after 300 s' },
  { item: 'Supplier API', when: 'Mon 14:40', why: '401 · access token expired' },
  { item: 'Order sync', when: 'Sun 02:05', why: "Schema drift: column 'channel' missing" },
];

export function AdminCenter({ entries, onClose }: { entries: Entry[]; onClose: () => void }) {
  const { counts, total, avg } = feedbackStats(entries);
  const latest = entries.slice(0, 2);

  return (
    <div className="fb-scrim" onClick={onClose}>
      <section className="fb-dialog ac-dialog pop" role="dialog" aria-label="Admin center" onClick={(e) => e.stopPropagation()}>
        <header>
          <h4>⚙ Admin center</h4>
          <button type="button" className="so-close" aria-label="Close" onClick={onClose}>×</button>
        </header>

        <div className="ac-grid">
          <div className="ac-card">
            <h5>Feedback</h5>
            <div className="fb-avg">
              <strong>{avg.toFixed(1)}</strong>
              <div>
                <span className="ac-stars">{'★'.repeat(Math.round(avg))}{'☆'.repeat(5 - Math.round(avg))}</span>
                <small>{total} reviews</small>
              </div>
            </div>
            <ul className="fb-dist">
              {[5, 4, 3, 2, 1].map((n) => (
                <li key={n}>
                  <span>{n}★</span>
                  <i><u style={{ width: `${(counts[n] / total) * 100}%` }} /></i>
                  <span>{counts[n]}</span>
                </li>
              ))}
            </ul>
            <ul className="ac-quotes">
              {latest.map((e, i) => (
                <li key={i}>“{e.text || 'No remarks'}” <small>{e.who}</small></li>
              ))}
            </ul>
          </div>

          <div className="ac-card">
            <h5>Users & roles <small>42 users · 3 admins</small></h5>
            <table className="ac-table">
              <tbody>
                {USERS.map((u) => (
                  <tr key={u.name}>
                    <td>{u.name}</td>
                    <td><span className={`role-pill ${u.role.toLowerCase()}`}>{u.role}</span></td>
                    <td>{u.seen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ac-card">
            <h5>Latest data refreshes</h5>
            <ul className="ac-log">
              {REFRESHES.map((r) => (
                <li key={r.item}>
                  <i className="ok">✓</i>
                  <span><b>{r.item}</b><small>{r.when} · {r.took}</small></span>
                </li>
              ))}
            </ul>
          </div>

          <div className="ac-card bad">
            <h5>Latest failures <small>{FAILURE_COUNT} this week</small></h5>
            <ul className="ac-log">
              {FAILURES.map((f) => (
                <li key={f.item}>
                  <i className="fail">✕</i>
                  <span><b>{f.item}</b><small>{f.when} · {f.why}</small></span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
