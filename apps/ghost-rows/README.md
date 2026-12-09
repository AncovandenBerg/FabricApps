# Ghost Rows

A data detective game, built as a Microsoft Fabric App with Rayfin 2.0.

Fabric Apps GA Challenge, Builder Track. Solo entry by Anco van den Berg.

> The data never lies, but it does not volunteer either.

Somebody has manipulated the procurement ledger of a small Irish municipality.
You have 12 questions to find out who did it and how. Then you get one
accusation. Every answer comes with the evidence rows and the query behind it,
so the way to win is to check the answer, not to trust it.

All data is synthetic. No real people, companies or bank accounts.

## Start here

| Read | For |
| --- | --- |
| [docs/submission/WRITEUP.md](docs/submission/WRITEUP.md) | What it does, how it works, how it was built |
| [AGENT_LOG.md](AGENT_LOG.md) | How coding agents were used, session by session, with corrections |
| [HANDOVER.md](HANDOVER.md) | The original brief, with dated amendments |
| [docs/playthrough-solved.md](docs/playthrough-solved.md) | A full solved game |
| [docs/analyst-design.md](docs/analyst-design.md) | Design of the "consult the analyst" move |

## How it works

| Part | Where | Notes |
| --- | --- | --- |
| Game screens | `packages/frontend` | React and Vite. Case file, interrogation room, evidence board, accusation, debrief |
| Entities | `packages/data` | Decorated Rayfin entities. `CaseSolution` is never exposed |
| Functions | `packages/functions` | `newCase`, `ask`, `askTenant`, `judge`. The question budget is charged on the server |
| Shared contracts | `packages/shared` | Browser-safe types |
| Ledger generator | `notebooks/` | Seeded, reproducible. Tests prove each planted pattern is findable and the culprit is not found by one question |
| App database load | `app-db/` | Loads the ledger copy used by the allow-listed query templates |
| Semantic model | `semantic-model/` | What Fabric IQ reads for the open question |
| Fabric config | `rayfin/` | `rayfin.yml` and the connectors |

Two ways to ask:

- **Ask** costs 1 question. A planner picks an allow-listed query template. The
  function runs it with parameters. The UI shows the rows and the query.
- **Consult the analyst** costs 2 questions. An open question in your own words.

The server charges the budget before it does any work. The LLM never writes SQL.

## Run it

Needs Node 22.13 or later.

```
npm install
npm run typecheck
npm test
npx rayfin dev        # local; connectors do not run here
npx rayfin up         # deploy to Fabric
```

Generator tests:

```
cd notebooks
pip install -r requirements.txt
python -m pytest
```

Players must sign in. Rayfin functions refuse anonymous callers, which is why
the entry is submitted as screenshots and a video.

## Repo layout

```
HANDOVER.md  CLAUDE.md  AGENTS.md  AGENT_LOG.md
rayfin/               Fabric services, connectors
packages/frontend/    React and Vite app
packages/data/        entities
packages/functions/   server functions and query templates
packages/shared/      shared contracts
notebooks/            ledger generator and tests
app-db/               ledger load for the app database
semantic-model/       semantic model for Fabric IQ
docs/                 playthroughs, submission material
scripts/              verification scripts and template tooling
.agents/skills/       in-project Rayfin skills
```

## License

MIT. See [LICENSE](LICENSE).
