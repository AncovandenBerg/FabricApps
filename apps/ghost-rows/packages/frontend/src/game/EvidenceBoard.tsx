import { useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

import { buzz, thud } from './sound';
import { Button, Citation } from './ui';
import type { Card, Link, Turn } from './useGame';

/**
 * Screen 3. The board: a corkboard with the pinned answers as index cards and
 * red string between them.
 *
 * Section 8 describes drawing lines between cards with a label, and the label
 * is the whole mechanic. "Same approver", "paid after the order was voided":
 * writing the connection down is the player reasoning out loud, and it is the
 * step that turns four separate findings into one case. So a string is run in
 * two clicks, pin to pin, and then the reason is written on its tag.
 *
 * Cards can be dragged, or moved with the arrow keys. Where the player puts
 * them is theirs and is not saved to the server: it is remembered for the page
 * session so closing the board does not scramble it.
 */

const BOARD_W = 1000;
const BOARD_H = 620;
const CARD_W = 220;
const CARD_H = 150;

type Point = { x: number; y: number };

/** Positions survive the board being closed and opened again. */
const remembered = new Map<string, Point>();

/** Where the nth card goes before the player moves it: four to a row. */
function slot(index: number): Point {
  return { x: 21 + (index % 4) * 246, y: 36 + Math.floor(index / 4) * 200 };
}

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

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
   * server, so every control that changes the case would be a call the server
   * refuses. Cards can still be moved around: that is only the player's view.
   */
  readOnly?: boolean;
}) {
  const [moved, setMoved] = useState<Record<string, Point>>({});
  const [stringFrom, setStringFrom] = useState<string | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(
    null
  );
  const [label, setLabel] = useState('');
  const [citation, setCitation] = useState<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const at = (id: string, index: number): Point =>
    moved[id] ?? remembered.get(id) ?? slot(index);

  const place = (id: string, point: Point) => {
    const next = {
      x: clamp(point.x, 0, BOARD_W - CARD_W),
      y: clamp(point.y, 0, BOARD_H - CARD_H),
    };
    remembered.set(id, next);
    setMoved((previous) => ({ ...previous, [id]: next }));
  };

  const degree = (id: string) =>
    links.filter((link) => link.fromCardId === id || link.toCardId === id)
      .length;

  const numberOf = (id: string) =>
    cards.findIndex((card) => card.id === id) + 1;

  function startDrag(
    event: PointerEvent<HTMLElement>,
    id: string,
    point: Point
  ) {
    if ((event.target as HTMLElement).closest('button')) return;
    const rect = board.current?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id,
      dx: event.clientX - rect.left - point.x,
      dy: event.clientY - rect.top - point.y,
    };
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const held = drag.current;
    const rect = board.current?.getBoundingClientRect();
    if (!held || !rect) return;
    place(held.id, {
      x: event.clientX - rect.left - held.dx,
      y: event.clientY - rect.top - held.dy,
    });
  }

  function keyMove(event: KeyboardEvent<HTMLElement>, id: string, point: Point) {
    const step = event.shiftKey ? 40 : 12;
    const by: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const delta = by[event.key];
    if (!delta) return;
    event.preventDefault();
    place(id, { x: point.x + delta.x, y: point.y + delta.y });
  }

  function pinClicked(id: string) {
    if (readOnly || busy) return;
    if (stringFrom === null) {
      setStringFrom(id);
      setCitation(null);
      return;
    }
    if (stringFrom === id) {
      setStringFrom(null);
      return;
    }
    const dup = links.some(
      (link) =>
        (link.fromCardId === stringFrom && link.toCardId === id) ||
        (link.fromCardId === id && link.toCardId === stringFrom)
    );
    if (dup) {
      buzz();
      setCitation(
        'These two cards are already connected. Erase the old string first if the reason has changed.'
      );
      setStringFrom(null);
      return;
    }
    setPending({ from: stringFrom, to: id });
    setStringFrom(null);
    setLabel('');
  }

  function drawTheLine() {
    if (!pending || label.trim().length === 0) return;
    thud();
    onConnect(pending.from, pending.to, label.trim());
    setPending(null);
    setLabel('');
  }

  const positions = new Map(
    cards.map((card, index) => [card.id, at(card.id, index)])
  );

  return (
    <div className="flex flex-col gap-300">
      <div className="cork-bar">
        {cards.length === 0 ? null : readOnly ? (
          <p>
            The case is closed. You can still move the cards around.
          </p>
        ) : pending ? (
          <div className="flex flex-wrap items-end gap-300">
            <div className="flex min-w-[16rem] flex-1 flex-col gap-100">
              <label htmlFor="link-label" className="cork-label">
                Why are these connected
              </label>
              <input
                id="link-label"
                autoFocus
                value={label}
                maxLength={80}
                onChange={(event) => setLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') drawTheLine();
                }}
                placeholder="Same approver signed both"
                className="cork-input"
              />
            </div>
            <Button
              disabled={busy || label.trim().length === 0}
              onClick={drawTheLine}
            >
              Draw the line
            </Button>
            <Button tone="quiet" onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        ) : stringFrom ? (
          <p>
            String tied to card {numberOf(stringFrom)}. Now click the pin of
            the card it connects to.{' '}
            <button
              type="button"
              className="underline"
              onClick={() => setStringFrom(null)}
            >
              Cancel
            </button>
          </p>
        ) : cards.length < 2 ? (
          <p>Pin at least two cards to run a string between them.</p>
        ) : (
          <p>
            Click a pin, then a second pin, to run a string and write why. A
            glowing pin has two or more strings: that is where your findings
            meet.
          </p>
        )}
      </div>

      {!readOnly && citation !== null && (
        <Citation title="Duplicate filing" onDismiss={() => setCitation(null)}>
          {citation}
        </Citation>
      )}

      <div className="cork-scroll">
        <div ref={board} className="cork" style={{ width: BOARD_W, height: BOARD_H }}>
          {cards.length === 0 && (
            <p className="cork-note">
              {readOnly
                ? 'You pinned nothing during this case.'
                : 'Nothing pinned yet. Pin an answer in the interrogation room and it appears here.'}
            </p>
          )}

          {cards.map((card, index) => {
            const p = positions.get(card.id)!;
            const turn = turns.find((t) => t.id === card.questionId);
            const strings = degree(card.id);
            return (
              <article
                key={card.id}
                role="group"
                aria-label={`Card ${index + 1}: ${card.title}`}
                tabIndex={0}
                className={
                  'cork-card '
                  + (strings >= 2 ? 'is-hub ' : '')
                  + (stringFrom === card.id ? 'is-tied' : '')
                }
                style={{ left: p.x, top: p.y, width: CARD_W, height: CARD_H }}
                onPointerDown={(event) => startDrag(event, card.id, p)}
                onPointerMove={moveDrag}
                onPointerUp={() => {
                  drag.current = null;
                }}
                onKeyDown={(event) => keyMove(event, card.id, p)}
              >
                {readOnly ? (
                  <span className="cork-pin" aria-hidden="true" />
                ) : (
                  <button
                    type="button"
                    className="cork-pin"
                    aria-label={`Run a string from card ${index + 1}`}
                    aria-pressed={stringFrom === card.id}
                    onClick={() => pinClicked(card.id)}
                  />
                )}
                <p className="flex items-start gap-200 text-300 leading-300">
                  <span className="font-pixel text-400 text-[#8a2a1e]">
                    {index + 1}
                  </span>
                  <span className="line-clamp-2">{card.title}</span>
                </p>
                {turn && (
                  <p className="line-clamp-3 text-200 leading-300 opacity-75">
                    {turn.answer}
                  </p>
                )}
                <div className="mt-auto flex items-center justify-between gap-200">
                  <span className="font-mono text-200 opacity-70">
                    {strings} {strings === 1 ? 'string' : 'strings'}
                  </span>
                  {!readOnly && (
                    <Button
                      tone="quiet"
                      disabled={busy}
                      onClick={() => onUnpin(card.id)}
                      className="cork-remove"
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </article>
            );
          })}

          {/* The strings lie over the cards. They ignore the pointer, so the
              pins and cards underneath keep working. */}
          <svg
            width={BOARD_W}
            height={BOARD_H}
            className="cork-strings"
            aria-hidden="true"
          >
            {links.map((link) => {
              const a = positions.get(link.fromCardId);
              const b = positions.get(link.toCardId);
              if (!a || !b) return null;
              const ax = a.x + CARD_W / 2;
              const ay = a.y + 2;
              const bx = b.x + CARD_W / 2;
              const by = b.y + 2;
              const sag = (ay + by) / 2 + 70;
              return (
                <path
                  key={link.id}
                  d={`M${ax} ${ay} Q${(ax + bx) / 2} ${sag} ${bx} ${by}`}
                  fill="none"
                  stroke="#b4332c"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {links.map((link) => {
            const a = positions.get(link.fromCardId);
            const b = positions.get(link.toCardId);
            if (!a || !b) return null;
            const mx = (a.x + b.x) / 2 + CARD_W / 2;
            const my = (a.y + b.y) / 2 + 2 + 35;
            return (
              <div
                key={link.id}
                className="cork-tag"
                style={{ left: mx, top: my }}
              >
                <span>
                  <span className="opacity-60">{numberOf(link.fromCardId)}</span>
                  {' · '}
                  {link.label}
                  {' · '}
                  <span className="opacity-60">{numberOf(link.toCardId)}</span>
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    aria-label={`Erase the string: ${link.label}`}
                    disabled={busy}
                    onClick={() => onDisconnect(link.id)}
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
