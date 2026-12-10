import { useState } from 'react';

import { AutoChart } from './charts';
import { LinkMap } from './LinkMap';
import { buzz, thud } from './sound';
import { Button, Citation, Panel } from './ui';
import type { Card, Link, Turn } from './useGame';

/**
 * Screen 3. The board.
 *
 * Section 8 describes drawing lines between cards with a label, and the label
 * is the whole mechanic. "Same approver", "paid after the order was voided":
 * writing the connection down is the player reasoning out loud, and it is the
 * step that turns four separate findings into one case.
 *
 * Deliberately a list of labelled connections rather than a canvas with
 * draggable nodes. A canvas is a lot of code that works badly on a phone, and
 * section 12 names the board links as the first thing to cut if time runs
 * short. This version is the honest small one.
 */
export function EvidenceBoard({
  cards,
  links,
  turns = [],
  busy,
  onUnpin,
  onConnect,
  onDisconnect,
  readOnly = false,
}: {
  cards: Card[];
  links: Link[];
  turns?: Turn[];
  busy: boolean;
  onUnpin: (cardId: string) => void;
  onConnect: (fromCardId: string, toCardId: string, label: string) => void;
  onDisconnect: (linkId: string) => void;
  /**
   * Reading the board back after the verdict. The session is closed on the
   * server, so every control here would be a call the server refuses.
   */
  readOnly?: boolean;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [label, setLabel] = useState('');
  const [citation, setCitation] = useState<string | null>(null);

  const canConnect =
    from !== '' && to !== '' && from !== to && label.trim().length > 0;

  const titleOf = (id: string) =>
    cards.find((card) => card.id === id)?.title ?? 'a removed card';

  const degree = (id: string) =>
    links.filter((link) => link.fromCardId === id || link.toCardId === id)
      .length;

  return (
    <div className="grid gap-500 xl:grid-cols-[minmax(0,1fr)_minmax(340px,30%)]">
    <div className="flex min-w-0 flex-col gap-500">
      <Panel label={`Pinned evidence (${cards.length})`}>
        {cards.length === 0 ? (
          <p className="text-300 text-muted-foreground">
            {readOnly
              ? 'You pinned nothing during this case.'
              : 'Nothing pinned yet. Pin an answer in the interrogation room and it appears here.'}
          </p>
        ) : (
          <ul className="grid gap-300 sm:grid-cols-2 2xl:grid-cols-3">
            {cards.map((card, index) => {
              const turn = turns.find((t) => t.id === card.questionId);
              return (
              <li
                key={card.id}
                className="flex flex-col justify-between gap-300 border border-border bg-background p-300"
              >
                <p className="flex items-start gap-300 text-300 leading-400">
                  <span className="font-numeric text-primary">{index + 1}</span>
                  <span>{card.title}</span>
                </p>
                {turn && (
                  <>
                    <p className="line-clamp-3 text-200 leading-300 text-muted-foreground">
                      {turn.answer}
                    </p>
                    <div className="max-h-[200px] overflow-hidden">
                      <AutoChart templateId={turn.templateId} rows={turn.rows} />
                    </div>
                  </>
                )}
                <p className="font-mono text-200 text-muted-foreground">
                  {degree(card.id)} connections
                </p>
                {!readOnly && (
                  <Button
                    tone="quiet"
                    disabled={busy}
                    onClick={() => onUnpin(card.id)}
                    className="self-start"
                  >
                    Remove
                  </Button>
                )}
              </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {!readOnly && citation !== null && (
        <Citation title="Duplicate filing" onDismiss={() => setCitation(null)}>
          {citation}
        </Citation>
      )}

      {!readOnly && (
      <Panel label="Connect two cards">
        {cards.length < 2 ? (
          <p className="text-300 text-muted-foreground">
            Pin at least two cards to draw a connection between them.
          </p>
        ) : (
          <div className="flex flex-col gap-300">
            <div className="grid gap-300 sm:grid-cols-2">
              <Select
                id="from-card"
                label="From"
                value={from}
                onChange={setFrom}
                cards={cards}
              />
              <Select
                id="to-card"
                label="To"
                value={to}
                onChange={setTo}
                cards={cards}
              />
            </div>
            <label
              htmlFor="link-label"
              className="font-heading text-200 font-semibold uppercase tracking-[0.14em] text-muted-foreground"
            >
              Why are these connected
            </label>
            <input
              id="link-label"
              value={label}
              maxLength={80}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Same approver signed both"
              className="rounded-lg border border-input bg-background p-300 text-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            <Button
              disabled={busy || !canConnect}
              onClick={() => {
                const dup = links.some(
                  (link) =>
                    (link.fromCardId === from && link.toCardId === to) ||
                    (link.fromCardId === to && link.toCardId === from)
                );
                if (dup) {
                  buzz();
                  setCitation(
                    'These two cards are already connected. Remove the old line first if the reason has changed.'
                  );
                  return;
                }
                setCitation(null);
                thud();
                onConnect(from, to, label.trim());
                setLabel('');
                setFrom('');
                setTo('');
              }}
              className="self-start"
            >
              Draw the line
            </Button>
          </div>
        )}
      </Panel>
      )}

      <Panel label={`Connections (${links.length})`}>
        {links.length === 0 ? (
          <p className="text-300 text-muted-foreground">
            {readOnly
              ? 'You drew no connections during this case.'
              : 'No connections drawn. A case is usually two findings that turn out to be the same finding.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-300">
            {links.map((link) => (
              <li
                key={link.id}
                className="flex flex-wrap items-center justify-between gap-300 border-b border-border pb-300 last:border-b-0 last:pb-0"
              >
                <p className="text-300 leading-400">
                  <span className="text-muted-foreground">
                    {titleOf(link.fromCardId)}
                  </span>
                  <span className="mx-200 font-mono text-primary">
                    {link.label}
                  </span>
                  <span className="text-muted-foreground">
                    {titleOf(link.toCardId)}
                  </span>
                </p>
                {!readOnly && (
                  <Button
                    tone="quiet"
                    disabled={busy}
                    onClick={() => onDisconnect(link.id)}
                  >
                    Erase
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
    <aside aria-label="Connection map" className="xl:sticky xl:top-500 xl:self-start">
      <Panel label="Connection map">
        {cards.length === 0 ? (
          <p className="text-300 text-muted-foreground">
            Pinned cards appear here as dots. Numbers match the cards.
          </p>
        ) : (
          <>
            <LinkMap cards={cards} links={links} />
            <p className="mt-300 text-200 leading-300 text-muted-foreground">
              Filled dots have two or more connections. They are where your
              findings meet.
            </p>
          </>
        )}
      </Panel>
    </aside>
    </div>
  );
}

function Select({
  id,
  label,
  value,
  onChange,
  cards,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  cards: Card[];
}) {
  return (
    <div className="flex flex-col gap-200">
      <label
        htmlFor={id}
        className="font-heading text-200 font-semibold uppercase tracking-[0.14em] text-muted-foreground"
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-input bg-background p-300 text-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <option value="">Choose a card</option>
        {cards.map((card) => (
          <option key={card.id} value={card.id}>
            {card.title.slice(0, 60)}
          </option>
        ))}
      </select>
    </div>
  );
}
