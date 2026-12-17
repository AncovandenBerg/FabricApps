import { useState } from 'react';
import { PEOPLE, type TileInfo } from './tileInfo';

export function AdminSlideout({
  info, onChange, onClose,
}: {
  info: TileInfo;
  onChange: (patch: Partial<TileInfo>) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState('');

  const addSource = () => {
    const v = draft.trim();
    if (!v) return;
    onChange({ sources: [...info.sources, v] });
    setDraft('');
  };

  return (
    <aside className="slideout" aria-label={`Admin: ${info.title}`}>
      <header>
        <div>
          <small>⚙ Admin · metadata</small>
          <h4>{info.title}</h4>
        </div>
        <button type="button" className="so-close" aria-label="Close" onClick={onClose}>×</button>
      </header>

      <label className="so-field">
        <span>Description</span>
        <textarea rows={3} value={info.what} onChange={(e) => onChange({ what: e.target.value })} />
      </label>

      <label className="so-field">
        <span>Owner</span>
        <input list="so-people" value={info.owner} onChange={(e) => onChange({ owner: e.target.value })} />
        <datalist id="so-people">
          {PEOPLE.map((p) => <option key={p} value={p} />)}
        </datalist>
      </label>

      <div className="so-field">
        <span>Sources</span>
        <ul className="so-sources">
          {info.sources.map((s, i) => (
            <li key={`${s}-${i}`}>
              <em>{s}</em>
              <button
                type="button"
                aria-label={`Remove ${s}`}
                onClick={() => onChange({ sources: info.sources.filter((_, j) => j !== i) })}
              >×</button>
            </li>
          ))}
        </ul>
        <div className="so-add">
          <input
            placeholder="Add a source…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addSource()}
          />
          <button type="button" onClick={addSource}>Add</button>
        </div>
      </div>

      <footer>
        <small>Changes apply instantly</small>
        <button type="button" className="so-done" onClick={onClose}>Done</button>
      </footer>
    </aside>
  );
}
