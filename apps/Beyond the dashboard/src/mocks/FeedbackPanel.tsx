import { useState } from 'react';

export type Entry = { stars: number; text: string; who: string };

// Fictional existing feedback. BASE_COUNTS is the full history behind the average.
export const INITIAL_ENTRIES: Entry[] = [
  { stars: 5, text: 'Seeing the owner on every tile finally ends the "who do I ask?" emails.', who: 'Ruben · Planner' },
  { stars: 4, text: 'The stock runway is great. Would love a weekly email digest too.', who: 'Mila · Supply Chain' },
  { stars: 3, text: 'Slow on the first load in the morning.', who: 'Jos · Sales Ops' },
];
const BASE_COUNTS: Record<number, number> = { 5: 14, 4: 8, 3: 3, 2: 1, 1: 1 };

export function feedbackStats(entries: Entry[]) {
  const counts: Record<number, number> = { ...BASE_COUNTS };
  // The three listed entries are already part of BASE_COUNTS; only new ones add.
  entries.filter((e) => e.who === 'You').forEach((e) => { counts[e.stars] += 1; });
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const sum = Object.entries(counts).reduce((a, [k, v]) => a + Number(k) * v, 0);
  return { counts, total, avg: sum / total };
}

function Stars({ value, onPick, size = 30 }: { value: number; onPick?: (n: number) => void; size?: number }) {
  return (
    <span className="stars" style={{ fontSize: size }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onPick}
          className={n <= value ? 'on' : ''}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onPick?.(n)}
        >★</button>
      ))}
    </span>
  );
}

export function FeedbackPanel({
  entries, onSubmit, onClose,
}: {
  entries: Entry[];
  onSubmit: (e: Entry) => void;
  onClose: () => void;
}) {
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const { counts, total, avg } = feedbackStats(entries);

  const submit = () => {
    onSubmit({ stars, text: text.trim(), who: 'You' });
    setSent(true);
    setStars(0);
    setText('');
  };

  return (
    <div className="fb-scrim" onClick={onClose}>
      <section className="fb-dialog pop" role="dialog" aria-label="App feedback" onClick={(e) => e.stopPropagation()}>
        <header>
          <h4>💬 App feedback</h4>
          <button type="button" className="so-close" aria-label="Close" onClick={onClose}>×</button>
        </header>
        <div className="fb-cols">
          <div className="fb-overview">
            <div className="fb-avg">
              <strong>{avg.toFixed(1)}</strong>
              <div>
                <Stars value={Math.round(avg)} size={22} />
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
            <ul className="fb-list">
              {entries.map((e, i) => (
                <li key={i} className={e.who === 'You' ? 'mine' : ''}>
                  <Stars value={e.stars} size={16} />
                  <p>{e.text || <em>No remarks</em>}</p>
                  <small>{e.who}</small>
                </li>
              ))}
            </ul>
          </div>
          <div className="fb-form">
            <h5>Your feedback</h5>
            {sent && <p className="fb-thanks">Thanks! Your feedback is in the overview.</p>}
            <small>How would you rate this app?</small>
            <Stars value={stars} onPick={setStars} />
            <small>Remarks</small>
            <textarea
              rows={5}
              placeholder="What works well? What should we improve?"
              value={text}
              onChange={(e) => { setText(e.target.value); setSent(false); }}
            />
            <button type="button" className="so-done" disabled={stars === 0} onClick={submit}>Submit feedback</button>
          </div>
        </div>
      </section>
    </div>
  );
}
