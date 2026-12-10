import { useMemo } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

/**
 * The investigator's office. An illustrated room drawn in SVG, with pieces
 * that move and objects the player can use:
 *
 * * the door is the accusation (one attempt, so it is a door you walk through)
 * * the filing cabinet is the evidence board
 * * the telephone calls the analyst
 * * every answer is a sheet of paper on the desk, and a click reads it
 *
 * The blackboard on the wall is HTML laid over the frame drawn here (see
 * `Blackboard`), because it carries real text that has to wrap and scale.
 *
 * Decorative parts are aria-hidden. The usable parts are real buttons with
 * labels, and the door and cabinet are also reachable from the room tabs in
 * the header, so the scene is never the only way to do something.
 *
 * All motion is CSS (see `.office-*` in global.css) and is switched off for
 * `prefers-reduced-motion`. Animated elements are positioned with absolute
 * coordinates, never a `transform` attribute, because a CSS animation on
 * `transform` would overwrite the attribute.
 */

/** One answer, as a piece of paper on the desk. */
export interface SheetInfo {
  id: string;
  /** Position in the order asked, starting at 1. */
  n: number;
  question: string;
  /** Arrived and not opened yet. */
  isNew: boolean;
  pinned: boolean;
}

/** Someone being brought in to be accused. */
export interface Visitor {
  name: string;
  /** Decides the colour of the coat and hair, so each suspect looks like themselves. */
  seed: string;
  figure: 'female' | 'male';
  stage: 'walking' | 'sitting' | 'seated' | 'slamming';
}

const COATS = ['#6a3a3a', '#3a4f6a', '#4a5a3a', '#5a4a6a', '#7a6a3a', '#3a5a5a'];
const HAIR = ['#2a1a10', '#6a4a2a', '#c8b070', '#1a1a1a', '#8a3a1a'];

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

const BOTTLES = [
  { x: 414, h: 30, c: '#b7c8d0' },
  { x: 446, h: 22, c: '#8aa87a' },
  { x: 480, h: 34, c: '#c0cbd0' },
  { x: 640, h: 26, c: '#a86a3a' },
  { x: 676, h: 32, c: '#9fb4bd' },
];

function Hot({
  label,
  hint,
  hx,
  hy,
  onActivate,
  children,
}: {
  label: string;
  hint: string;
  /** Where the hover label sits, in scene coordinates. */
  hx: number;
  hy: number;
  onActivate: () => void;
  children: ReactNode;
}) {
  const key = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onActivate();
    }
  };
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      className="office-hot"
      onClick={onActivate}
      onKeyDown={key}
    >
      {children}
      <text x={hx} y={hy} className="office-hint" textAnchor="middle" aria-hidden="true">
        {hint}
      </text>
    </g>
  );
}

export function OfficeScene({
  pinnedCount,
  sheets,
  analystReady,
  onSheet,
  onDoor,
  onCabinet,
  onPhone,
  onNotes,
  visitor,
}: {
  pinnedCount: number;
  sheets: SheetInfo[];
  analystReady: boolean;
  onSheet: (id: string) => void;
  /** Undefined when the case is closed and there is nothing to accuse. */
  onDoor?: () => void;
  onCabinet?: () => void;
  onPhone?: () => void;
  /** The notepad on the desk. Undefined once the case is closed. */
  onNotes?: () => void;
  /** The suspect walking in, sitting down, and being accused. */
  visitor?: Visitor | null;
}) {
  // The wall clock shows the real time. The second hand is CSS.
  const { hour, minute } = useMemo(() => {
    const now = new Date();
    return {
      minute: now.getMinutes() * 6,
      hour: (now.getHours() % 12) * 30 + now.getMinutes() * 0.5,
    };
  }, []);

  return (
    <svg
      viewBox="0 0 1000 560"
      className={
        'absolute inset-0 h-full w-full '
        + (visitor?.stage === 'walking' ? 'door-ajar' : '')
      }
      role="group"
      aria-label="The investigator's office"
    >
      <defs>
        <linearGradient id="of-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fb4de" />
          <stop offset="1" stopColor="#c4e4f0" />
        </linearGradient>
        <linearGradient id="of-shaft" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9a8" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffe9a8" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="of-glow">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <clipPath id="of-window">
          <rect x="40" y="36" width="250" height="150" />
        </clipPath>
      </defs>

      {/* Room */}
      <rect width="1000" height="404" fill="#3b4333" />
      {Array.from({ length: 25 }, (_, i) => (
        <rect key={i} x={i * 40} y="0" width="2" height="404" fill="#000" opacity="0.07" />
      ))}
      <rect y="372" width="1000" height="34" fill="#2c2619" />
      <rect y="404" width="1000" height="156" fill="#5a3e26" />
      {[432, 466, 506].map((y) => (
        <rect key={y} y={y} width="1000" height="2" fill="#000" opacity="0.28" />
      ))}
      <polygon
        points="40,186 290,186 470,560 150,560"
        fill="url(#of-shaft)"
        className="office-shaft"
        aria-hidden="true"
      />

      {/* Window */}
      <g aria-hidden="true">
        <rect x="32" y="28" width="266" height="166" fill="#2a2218" />
        <g clipPath="url(#of-window)">
          <rect x="40" y="36" width="250" height="150" fill="url(#of-sky)" />
          <polygon points="150,186 215,96 260,150 290,120 290,186" fill="#4f9a74" />
          <polygon points="40,186 40,140 90,110 150,186" fill="#3c7f60" />
          <g className="office-cloud">
            <ellipse cx="90" cy="84" rx="30" ry="9" fill="#fff" opacity="0.9" />
            <ellipse cx="112" cy="78" rx="20" ry="9" fill="#fff" opacity="0.9" />
          </g>
          <g className="office-cloud office-cloud-b">
            <ellipse cx="210" cy="70" rx="26" ry="8" fill="#fff" opacity="0.85" />
          </g>
          <rect x="40" y="36" width="250" height="30" fill="#d9b43a" />
          {Array.from({ length: 10 }, (_, i) => (
            <circle key={i} cx={52 + i * 25} cy="66" r="13" fill="#d9b43a" />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <rect key={i} x={40 + i * 50} y="36" width="25" height="30" fill="#e9c94e" />
          ))}
        </g>
        <rect x="163" y="36" width="5" height="150" fill="#2a2218" />
      </g>

      {/* Wall clock */}
      <g aria-hidden="true">
        <circle cx="332" cy="72" r="30" fill="#e9e1c8" stroke="#2a2218" strokeWidth="5" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x="331"
            y="46"
            width="2"
            height="5"
            fill="#2a2218"
            style={{ transformOrigin: '332px 72px', transform: `rotate(${i * 30}deg)` }}
          />
        ))}
        <rect
          x="330.5"
          y="54"
          width="3"
          height="19"
          fill="#2a2218"
          style={{ transformOrigin: '332px 72px', transform: `rotate(${hour}deg)` }}
        />
        <rect
          x="331"
          y="48"
          width="2"
          height="25"
          fill="#2a2218"
          style={{ transformOrigin: '332px 72px', transform: `rotate(${minute}deg)` }}
        />
        <rect x="331.4" y="46" width="1.2" height="28" fill="#9e2b22" className="office-second" />
        <circle cx="332" cy="72" r="3" fill="#9e2b22" />
      </g>

      {/* Blackboard frame. The text on it is HTML, laid over this. */}
      <g aria-hidden="true">
        <rect x="386" y="24" width="310" height="252" fill="#2a2218" />
        <rect x="394" y="32" width="294" height="236" fill="#26332a" />
        <ellipse cx="541" cy="150" rx="130" ry="70" fill="#e8e4da" opacity="0.04" />
        <rect x="394" y="266" width="294" height="6" fill="#6a3f2a" />
        {/* a wall shelf with bottles under it */}
        <rect x="400" y="294" width="296" height="7" fill="#6a3f2a" />
        {BOTTLES.map((b) => (
          <g key={b.x}>
            <rect x={b.x} y={294 - b.h} width="16" height={b.h} rx="3" fill={b.c} opacity="0.85" />
            <rect x={b.x + 5} y={294 - b.h - 7} width="6" height="8" fill={b.c} opacity="0.85" />
          </g>
        ))}
      </g>

      {/* Sconce, with a moth that circles it */}
      <g aria-hidden="true">
        <circle cx="706" cy="52" r="46" fill="url(#of-glow)" className="office-lamp" />
        <path d="M692 64 h28 l-4 -22 h-20 z" fill="#c8922a" />
        <rect x="702" y="64" width="8" height="12" fill="#8a6116" />
        <g className="office-moth">
          <circle cx="734" cy="52" r="2" fill="#e8e4da" />
        </g>
      </g>

      {/* Door: the accusation */}
      {onDoor ? (
        <Hot
          label="Open the door to the accusation"
          hint="ACCUSATION"
          hx={798}
          hy={72}
          onActivate={onDoor}
        >
          <Door />
        </Hot>
      ) : (
        <g aria-hidden="true">
          <Door />
        </g>
      )}

      {/* Filing cabinet: the evidence board */}
      {onCabinet ? (
        <Hot
          label="Filing cabinet, pinned evidence"
          hint="EVIDENCE"
          hx={945}
          hy={184}
          onActivate={onCabinet}
        >
          <Cabinet pinnedCount={pinnedCount} />
        </Hot>
      ) : (
        <g aria-hidden="true">
          <Cabinet pinnedCount={pinnedCount} />
        </g>
      )}

      {/* Fan on the cabinet */}
      <g aria-hidden="true">
        <rect x="940" y="170" width="10" height="22" fill="#2a2218" />
        <circle cx="945" cy="140" r="34" fill="#1d2118" opacity="0.5" />
        <g className="office-fan">
          {[0, 90, 180, 270].map((deg) => (
            <ellipse
              key={deg}
              cx="945"
              cy="116"
              rx="9"
              ry="22"
              fill="#7f8a7a"
              opacity="0.85"
              style={{ transformOrigin: '945px 140px', transform: `rotate(${deg}deg)` }}
            />
          ))}
        </g>
        <circle cx="945" cy="140" r="6" fill="#2a2218" />
      </g>

      {/* Chair: the back is about a metre, so 150 against a 310 door.
          Everything is mirrored about x 615, which is where the suspect sits. */}
      <g aria-hidden="true">
        <rect x="571" y="240" width="88" height="170" rx="7" fill="#cfc4a4" />
        <rect x="567" y="236" width="96" height="14" rx="5" fill="#b8ac8a" />
        {[579, 600, 621, 642].map((x) => (
          <rect key={x} x={x} y="256" width="9" height="146" fill="#a89c7c" />
        ))}
        <rect x="571" y="404" width="10" height="10" fill="#6a5a3a" />
        <rect x="649" y="404" width="10" height="10" fill="#6a5a3a" />
      </g>

      {/* The suspect: behind the desk, so only the top half shows when seated */}
      {visitor && <Person visitor={visitor} />}

      {/* Desk */}
      <g aria-hidden="true">
        <polygon points="440,400 900,400 972,500 380,500" fill="#7b5230" />
        <polygon points="462,408 892,408 950,492 404,492" fill="#2f5a36" />
        <rect x="380" y="500" width="592" height="34" fill="#5a3a1f" />
        <rect x="410" y="534" width="22" height="26" fill="#4a2f19" />
        <rect x="920" y="534" width="22" height="26" fill="#4a2f19" />
        <rect x="610" y="508" width="150" height="18" fill="#6b4626" />
        <rect x="678" y="514" width="14" height="5" fill="#c8922a" />
        {/* skull with a candle */}
        <circle cx="468" cy="452" r="16" fill="#d9d2bd" />
        <rect x="459" y="461" width="19" height="9" fill="#cbc3ab" />
        <circle cx="462" cy="450" r="3.4" fill="#2a2218" />
        <circle cx="474" cy="450" r="3.4" fill="#2a2218" />
        <rect x="464" y="424" width="8" height="14" fill="#efe6c8" />
        <ellipse cx="468" cy="418" rx="4" ry="8" fill="#ffb347" className="office-flame" />
      </g>

      {/* Notepad: opens the notes */}
      {onNotes ? (
        <Hot label="Open the notepad" hint="NOTES" hx={532} hy={424} onActivate={onNotes}>
          <Notepad />
        </Hot>
      ) : (
        <g aria-hidden="true">
          <Notepad />
        </g>
      )}

      {/* The answers: one sheet each, in the order asked */}
      {sheets.map((sheet, i) => {
        const col = i % 6;
        const row = Math.floor(i / 6);
        const x = 592 + col * 38 + (row % 2) * 8;
        const y = 416 + row * 36;
        const tilt = ((i * 7) % 9) - 4;
        return (
          <g
            key={sheet.id}
            role="button"
            tabIndex={0}
            aria-label={`Open sheet ${sheet.n}: ${sheet.question}`}
            className={sheet.isNew ? 'office-sheet sheet-new' : 'office-sheet'}
            onClick={() => onSheet(sheet.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSheet(sheet.id);
              }
            }}
          >
            <g className="sheet-lift">
              <g style={{ transformOrigin: `${x + 20}px ${y + 15}px`, transform: `rotate(${tilt}deg)` }}>
                <rect x={x} y={y} width="40" height="30" fill="#f1e8cf" stroke="#8a7f62" strokeWidth="1" />
                <rect x={x + 5} y={y + 8} width="26" height="2" fill="#4a1f12" opacity="0.5" />
                <rect x={x + 5} y={y + 14} width="30" height="2" fill="#4a1f12" opacity="0.35" />
                <rect x={x + 5} y={y + 20} width="20" height="2" fill="#4a1f12" opacity="0.35" />
                <text x={x + 4} y={y + 6.5} fontFamily="VT323, monospace" fontSize="8" fill="#8a2a1e">
                  {`№${sheet.n}`}
                </text>
                {sheet.pinned && <circle cx={x + 34} cy={y + 5} r="3.5" fill="#2f8a3c" />}
                {sheet.isNew && (
                  <g>
                    <circle cx={x + 36} cy={y + 24} r="6" fill="#b4332c" />
                    <text x={x + 36} y={y + 27} textAnchor="middle" fontFamily="VT323, monospace" fontSize="9" fill="#f6efe6">
                      NEW
                    </text>
                  </g>
                )}
              </g>
            </g>
            <title>{sheet.question}</title>
          </g>
        );
      })}

      {/* The accusation: a fist on the desk and what it says */}
      {visitor?.stage === 'slamming' && (
        <g aria-hidden="true">
          {/* Seen from the player's chair: a forearm rising from the bottom of
              the picture, wide at the near end, gripping a hammer whose head
              comes down flat on the desk. */}
          <ellipse cx="700" cy="484" rx="64" ry="11" fill="#000" opacity="0.35" className="fist-shadow" />
          <g className="fist-slam">
            <g transform="translate(100 -58) rotate(-45 722 640)">
            <polygon points="626,700 818,700 778,604 666,604" fill="#3a4f6a" />
            <polygon points="626,700 656,700 686,604 666,604" fill="#2f4056" />
            <polygon points="666,604 778,604 774,588 670,588" fill="#e9e1c8" />
            {/* handle, between the grip and the head */}
            <polygon points="711,560 733,560 730,490 714,490" fill="#8a5a2e" />
            <polygon points="711,560 718,560 716,490 714,490" fill="#a8743c" />
            {/* head: a mallet lying across the top of the handle */}
            <rect x="666" y="450" width="112" height="44" rx="12" fill="#6a3f22" />
            <rect x="670" y="454" width="104" height="9" rx="4" fill="#8a5a2e" />
            <rect x="684" y="450" width="7" height="44" fill="#3a2210" />
            <rect x="753" y="450" width="7" height="44" fill="#3a2210" />
            <ellipse cx="668" cy="472" rx="7" ry="22" fill="#8a5a2e" stroke="#3a2210" strokeWidth="2" />
            {/* the hand around the handle */}
            <path d="M684 604 L760 604 Q776 586 764 562 L682 562 Q670 586 684 604 Z" fill="#d8b090" />
            <path d="M682 562 Q722 548 764 562 Q770 554 758 550 Q722 540 688 550 Q676 554 682 562 Z" fill="#c49a78" />
            {[694, 712, 730, 748].map((x) => (
              <path key={x} d={`M${x} 566 q2 14 0 30`} fill="none" stroke="#a87c5a" strokeWidth="1.6" />
            ))}
            <ellipse cx="676" cy="584" rx="9" ry="17" fill="#cfa684" transform="rotate(12 676 584)" />
            </g>
          </g>
          <g className="slam-bubble">
            <rect x="388" y="262" width="226" height="42" fill="#f1e8cf" stroke="#1d1a12" strokeWidth="3" />
            <polygon points="540,304 560,304 556,330" fill="#f1e8cf" stroke="#1d1a12" strokeWidth="3" />
            <rect x="541" y="300" width="18" height="6" fill="#f1e8cf" />
            <text x="501" y="293" textAnchor="middle" fontFamily="VT323, monospace" fontSize="30" fill="#b4332c" letterSpacing="2">
              I ACCUSE YOU!
            </text>
          </g>
        </g>
      )}

      {/* Telephone: the analyst */}
      {onPhone ? (
        <Hot label="Ring the analyst" hint="ANALYST" hx={869} hy={394} onActivate={onPhone}>
          <Phone ringing={analystReady} />
        </Hot>
      ) : (
        <g aria-hidden="true">
          <Phone ringing={false} />
        </g>
      )}

      {/* Dust in the light */}
      <g aria-hidden="true" fill="#ffe9a8" opacity="0.55">
        {[
          [120, 230, 0],
          [210, 300, 1.4],
          [260, 250, 2.6],
          [180, 340, 3.8],
        ].map(([x, y, d]) => (
          <circle
            key={`${x}`}
            cx={x}
            cy={y}
            r="1.6"
            className="office-dust"
            style={{ animationDelay: `${d}s` }}
          />
        ))}
      </g>
    </svg>
  );
}

function Door() {
  // 156 wide, centred on x 798. The cabinet is to its right, so it grows left.
  return (
    <g>
      <rect x="720" y="82" width="156" height="310" fill="#2a2218" />
      <rect x="730" y="92" width="136" height="300" fill="#7b4b2c" />
      <rect x="730" y="92" width="136" height="300" fill="#ffe9a8" opacity="0" className="office-door-open" />
      <rect x="756" y="108" width="84" height="86" fill="#e9e1c8" opacity="0.88" />
      {/* Lettering is on the other side of the glass, so it reads backwards. */}
      <g transform="translate(1596 0) scale(-1 1)">
        <text x="798" y="140" textAnchor="middle" fontFamily="VT323, monospace" fontSize="18" fill="#2a2218">
          LEDGER
        </text>
        <text x="798" y="160" textAnchor="middle" fontFamily="VT323, monospace" fontSize="18" fill="#2a2218">
          DETECTIVE
        </text>
      </g>
      <circle cx="798" cy="180" r="7" fill="none" stroke="#2a2218" strokeWidth="2" />
      <rect x="756" y="214" width="84" height="64" fill="#6a3f22" />
      <rect x="756" y="292" width="84" height="64" fill="#6a3f22" />
      <circle cx="850" cy="250" r="5" fill="#c8922a" />
    </g>
  );
}

function Notepad() {
  return (
    <g>
      <rect x="506" y="440" width="52" height="42" fill="#f1e8cf" stroke="#8a7f62" strokeWidth="1" style={{ transformOrigin: '532px 461px', transform: 'rotate(-6deg)' }} />
      <g style={{ transformOrigin: '532px 461px', transform: 'rotate(-6deg)' }}>
        {Array.from({ length: 9 }, (_, i) => (
          <rect key={i} x={509 + i * 5.6} y="437" width="2.4" height="7" fill="#1d1a12" />
        ))}
        <rect x="512" y="452" width="34" height="2" fill="#4a1f12" opacity="0.5" />
        <rect x="512" y="459" width="38" height="2" fill="#4a1f12" opacity="0.35" />
        <rect x="512" y="466" width="26" height="2" fill="#4a1f12" opacity="0.35" />
        <rect x="498" y="474" width="40" height="3" fill="#c8922a" transform="rotate(-18 498 474)" />
      </g>
    </g>
  );
}

function Cabinet({ pinnedCount }: { pinnedCount: number }) {
  return (
    <g>
      <rect x="890" y="192" width="110" height="212" fill="#4a5d45" />
      <rect x="890" y="192" width="110" height="8" fill="#3a4a37" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} className={`office-drawer office-drawer-${i}`}>
          <rect
            x="896"
            y={204 + i * 49}
            width="98"
            height="44"
            fill="#587052"
            stroke="#2f3b2d"
            strokeWidth="2"
          />
          <rect x="925" y={222 + i * 49} width="40" height="8" fill="#c8c0a0" />
        </g>
      ))}
      {pinnedCount > 0 && (
        <g aria-hidden="true">
          <circle cx="988" cy="206" r="13" fill="#2f8a3c" />
          <text x="988" y="212" textAnchor="middle" fontFamily="VT323, monospace" fontSize="18" fill="#f6efe6">
            {pinnedCount}
          </text>
        </g>
      )}
    </g>
  );
}

function Phone({ ringing }: { ringing: boolean }) {
  return (
    <g transform="translate(80 30)">
      <g className={ringing ? 'office-phone office-phone-ring' : 'office-phone'}>
        <rect x="758" y="392" width="62" height="22" rx="4" fill="#15130f" />
        <ellipse cx="789" cy="388" rx="26" ry="10" fill="#1d1a14" />
        <circle cx="789" cy="386" r="11" fill="#2b261c" stroke="#c8922a" strokeWidth="2" />
        <circle cx="789" cy="386" r="3" fill="#c8922a" />
        <path
          d="M758 380 q-6 -16 12 -20 h40 q18 4 12 20"
          fill="none"
          stroke="#15130f"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <rect x="762" y="364" width="14" height="9" rx="3" fill="#15130f" />
        <rect x="804" y="364" width="14" height="9" rx="3" fill="#15130f" />
      </g>
    </g>
  );
}

/**
 * A figure in a coat, drawn from the feet up and to the scale of the room: the
 * door is 310 tall and about two metres, so a man is 258 and a woman 244. They
 * walk along the back wall from the door to the chair, then sit, which lowers
 * the head by the height of the seat. Seated, the desk hides everything below
 * the table.
 */
function Person({ visitor }: { visitor: Visitor }) {
  const h = hash(visitor.seed);
  const coat = COATS[h % COATS.length];
  const hair = HAIR[(h >> 3) % HAIR.length];
  const walking = visitor.stage === 'walking';
  const woman = visitor.figure === 'female';
  const swing = (kind: 'a' | 'b') =>
    walking ? `suspect-leg suspect-leg-${kind}` : undefined;
  const armSwing = (kind: 'a' | 'b') =>
    walking ? `suspect-arm suspect-leg-${kind}` : undefined;

  const man = (
    <g>
      <g className={swing('a')}>
        <rect x="-18" y="-137" width="15" height="137" fill="#2a2420" />
        <rect x="-20" y="-8" width="18" height="8" rx="2" fill="#15110e" />
      </g>
      <g className={swing('b')}>
        <rect x="3" y="-137" width="15" height="137" fill="#2a2420" />
        <rect x="2" y="-8" width="18" height="8" rx="2" fill="#15110e" />
      </g>
      <g className={armSwing('b')}>
        <rect x="-47" y="-220" width="13" height="96" rx="6" fill={coat} />
        <circle cx="-40.5" cy="-122" r="7" fill="#d8b090" />
      </g>
      <g className={armSwing('a')}>
        <rect x="34" y="-220" width="13" height="96" rx="6" fill={coat} />
        <circle cx="40.5" cy="-122" r="7" fill="#d8b090" />
      </g>
      <rect x="-34" y="-222" width="68" height="124" rx="8" fill={coat} />
      <rect x="-7" y="-222" width="14" height="52" fill="#e9e1c8" />
      <rect x="-3" y="-218" width="6" height="40" fill="#8a2a1e" />
      <rect x="-6" y="-232" width="12" height="14" fill="#d8b090" />
      <circle cx="0" cy="-241" r="17" fill="#d8b090" />
      <path d="M-17 -243 q0 -20 17 -20 q17 0 17 20 q-8 -9 -17 -9 q-9 0 -17 9z" fill={hair} />
      <circle cx="-6" cy="-241" r="2" fill="#2a2218" />
      <circle cx="6" cy="-241" r="2" fill="#2a2218" />
      <rect x="-4" y="-232" width="8" height="2" fill="#6a3a2a" />
    </g>
  );

  const lady = (
    <g>
      <g className={swing('a')}>
        <rect x="-14" y="-72" width="11" height="72" fill="#4a3a3a" />
        <rect x="-16" y="-7" width="15" height="7" rx="2" fill="#15110e" />
      </g>
      <g className={swing('b')}>
        <rect x="3" y="-72" width="11" height="72" fill="#4a3a3a" />
        <rect x="2" y="-7" width="15" height="7" rx="2" fill="#15110e" />
      </g>
      {/* hair falls behind the shoulders */}
      <rect x="-19" y="-244" width="38" height="58" rx="14" fill={hair} />
      <g className={armSwing('b')}>
        <rect x="-40" y="-204" width="11" height="84" rx="5" fill={coat} />
        <circle cx="-34.5" cy="-118" r="6" fill="#d8b090" />
      </g>
      <g className={armSwing('a')}>
        <rect x="29" y="-204" width="11" height="84" rx="5" fill={coat} />
        <circle cx="34.5" cy="-118" r="6" fill="#d8b090" />
      </g>
      <rect x="-27" y="-206" width="54" height="62" rx="9" fill={coat} />
      <polygon points="-28,-150 28,-150 38,-66 -38,-66" fill={coat} />
      <rect x="-27" y="-166" width="54" height="5" fill="#1d1a12" opacity="0.5" />
      <rect x="-5" y="-216" width="10" height="12" fill="#d8b090" />
      <circle cx="0" cy="-228" r="16" fill="#d8b090" />
      <path d="M-17 -229 q0 -19 17 -19 q17 0 17 19 q-7 -10 -17 -10 q-10 0 -17 10z" fill={hair} />
      <circle cx="-5.5" cy="-228" r="1.9" fill="#2a2218" />
      <circle cx="5.5" cy="-228" r="1.9" fill="#2a2218" />
      <rect x="-3.5" y="-219" width="7" height="2" fill="#a03a3a" />
    </g>
  );
  const body = woman ? lady : man;

  if (walking) {
    return (
      <g aria-hidden="true" className="suspect-walking">
        <g className="suspect-bob">{body}</g>
      </g>
    );
  }

  const w = visitor.name.length * 7 + 14;
  // Hips on the seat: the same body, lowered by the difference in height.
  // They arrive beside the chair and sidestep into it, so no one ever walks
  // across the chair with their feet moving.
  const drop = woman ? 70 : 77;
  return (
    <g aria-hidden="true" transform={`translate(615 ${woman ? 466 : 473})`}>
      <g
        className="suspect-sit-in"
        style={{ ['--drop' as string]: `${drop}px` }}
      >
        {body}
        <rect x={-w / 2} y={woman ? -272 : -286} width={w} height="20" fill="#1d1a12" opacity="0.85" />
        <text x="0" y={woman ? -258 : -272} textAnchor="middle" fontFamily="VT323, monospace" fontSize="16" fill="#e8e4da">
          {visitor.name}
        </text>
      </g>
    </g>
  );
}
