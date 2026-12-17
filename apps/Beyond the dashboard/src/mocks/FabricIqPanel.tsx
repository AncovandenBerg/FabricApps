import { useEffect, useRef, useState } from 'react';

type Msg = { role: 'user' | 'assistant'; text: string };

// Scripted, fictional answers. The real app would call assistant.ask(itemId, messages).
const SCRIPT: Record<string, { answer: string; followUp?: string }> = {
  'What were sales last month?': {
    answer: 'November sales were €3.9M, 8% above forecast.',
    followUp: 'Break those down by region.',
  },
  'Which region is at risk of running out of stock?': {
    answer: 'The North. Gift stock covers 9 days, below the 14-day target.',
    followUp: 'How much should we reorder?',
  },
  'Break those down by region.': {
    answer: 'North €1.56M · South €1.37M · West €0.98M. The North is growing fastest.',
  },
  'How much should we reorder?': {
    answer: 'About 22k units gets the North back to 14 days of cover.',
  },
};
const STARTERS = ['What were sales last month?', 'Which region is at risk of running out of stock?'];

export function FabricIqPanel() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [pending, setPending] = useState(false);
  const [followUp, setFollowUp] = useState<string | undefined>();
  const timer = useRef<number | undefined>(undefined);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, pending]);

  const ask = (q: string) => {
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    setFollowUp(undefined);
    setPending(true);
    timer.current = window.setTimeout(() => {
      const s = SCRIPT[q];
      setMsgs((m) => [...m, { role: 'assistant', text: s.answer }]);
      setFollowUp(s.followUp);
      setPending(false);
    }, 1400);
  };

  const cancel = () => {
    window.clearTimeout(timer.current);
    setPending(false);
    setMsgs((m) => [...m, { role: 'assistant', text: 'Cancelled.' }]);
  };

  const reset = () => {
    setMsgs([]);
    setFollowUp(undefined);
  };

  const chips = msgs.length === 0 ? STARTERS : followUp ? [followUp] : [];

  return (
    <div className="iq pop">
      <div className="iq-inner">
        <div className="iq-head">
          <b>✦ Fabric IQ</b>
          <span>MCP · asks as you</span>
        </div>
        <div className="iq-msgs" ref={scroller}>
          {msgs.length === 0 && <p className="iq-hint">Ask a question about your Power BI data.</p>}
          {msgs.map((m, i) => (
            <p key={i} className={`iq-msg ${m.role}`}>{m.text}</p>
          ))}
          {pending && <p className="iq-msg assistant iq-status">Working on it…</p>}
        </div>
        <div className="iq-chips">
          {pending && <button type="button" className="cancel" onClick={cancel}>Cancel</button>}
          {!pending && chips.map((c) => (
            <button key={c} type="button" onClick={() => ask(c)}>{c}</button>
          ))}
          {!pending && msgs.length > 0 && !followUp && (
            <button type="button" className="ghost" onClick={reset}>New conversation</button>
          )}
        </div>
      </div>
    </div>
  );
}
