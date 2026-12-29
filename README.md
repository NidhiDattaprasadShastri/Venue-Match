# venue-match

A small TypeScript service that takes an event brief, finds Boston venues that fit it, and returns the top five with an all-in cost estimate and a one-line reason for each.

Plain Node (`node:http`), no framework, no runtime dependencies. Data is read from `data/venues.json` at startup.

## Run it

**Locally** (Node 22+):

```bash
npm ci
npm test          # 38 tests: cost math, brief parsing, filtering, ranking, HTTP
npm run dev       # http://localhost:3000, reloads on change
# or: npm run build && npm start
```

**In Docker:**

```bash
docker build -t venue-match .
docker run --rm -p 3000:3000 venue-match
```

**Try it:**

```bash
curl localhost:3000/healthz

# a full brief
curl -X POST localhost:3000/api/match -H 'content-type: application/json' \
  -d '{"guests":"12 to 16","day":"saturday","budget":1200,"mustHaves":["accessible"],"style":"seated dinner"}'

# or one of the sample briefs by id (b1 to b5)
curl -X POST localhost:3000/api/match -H 'content-type: application/json' -d '{"briefId":"b4"}'
```

## API

| Endpoint | What it does |
| --- | --- |
| `POST /api/match` | Body is a brief (same shape as `briefs.json`) or `{"briefId": "b1"}`. Returns up to 5 matches. |
| `GET /healthz` | `{"status":"ok","venuesLoaded":25,...}`. Also at `/api/health`. Used by the Docker `HEALTHCHECK`. |
| `GET /api/briefs` | The five sample briefs. |

Each match has the venue, the space the group would use, its capacity, the estimate broken into minimum, service charge, tax and total, `withinBudget`, `budgetDifference` (positive is under budget) and a `reason`. The response also echoes how the brief was interpreted and any `notes` (guest range used, no budget, unknown tags).

Bad input gets a 400 with a message, for example `guests must be a number or a range like '12 to 16'`.

## How matching works

1. **Must-haves are hard filters.** A venue needs every tag. Tags match exactly, so `semi-private` does not satisfy `private-room`.
2. **Capacity is a hard filter.** The brief's `style` decides which capacity to use: a seated dinner uses `seatedCapacity`, a standing reception uses `standingCapacity`. The group goes in the smallest single space that holds it.
3. **Cost.** All-in estimate = minimum + service charge on the minimum + tax on (minimum + service), as `venues.json` specifies. Calculated in cents and rounded per line, like a bill.
4. **Ranking.** Within-budget venues first, then over-budget venues by smallest overage. Within budget (or with no budget), rooms the group fills at least half of come first, cheapest first. A much bigger room goes after, because 60 people in a 144-person room feels empty.

### The guest range and the missing budget

- **Guest range (`"12 to 16"`):** capacity is checked against the top of the range, 16. A host cannot turn away guests who show up, and a room for 16 also holds 12. The estimate does not change, since a food and beverage minimum is flat whatever the headcount.
- **No budget (`null`):** no venue is excluded on cost. Results are ranked on room fit, then price, and each reason says no budget was given. I did not invent a budget, because any number I picked would silently drop venues the host might choose.

### Budget is not a hard filter

The data makes this matter. With budget as a hard filter, two of the five briefs return nothing:

| Brief | Fits requirements | Within budget | Closest option |
| --- | --- | --- | --- |
| b1 birthday, 40, $3,000 | 5 | 2 | |
| b2 happy hour, 25, $1,500 | 4 | **0** | $1,540.80, $40.80 over |
| b3 graduation, 12 to 16, $1,200 | 5 | **0** | $2,247.00, $1,047 over |
| b4 engagement, 60, no budget | 5 | n/a | |
| b5 holiday, 100, $8,000 | 4 | 2 | |

An empty list tells the host nothing. Showing the closest over-budget options, clearly flagged ("$40.80 over budget, shown because no venue meets all requirements within budget"), lets them decide whether to stretch the budget or drop a must-have.

## Assumptions

- **Full buyout uses the whole venue.** When `full-buyout` is a must-have, capacity is the sum of all spaces. Without that, North End Trattoria Rossa (largest room 75 standing, whole venue 126) could never host the 100-guest holiday party even though buying it out is the point. The listed minimum is used as the buyout cost. A real buyout minimum is probably higher, and the data has no separate figure.
- **Minimums are per venue, not per space**, because that is how the data is shaped.
- **The estimate is a floor.** It is the minimum plus service and tax. A big group can spend more than the minimum. The response says so.
- **Days.** `weekday`, `friday`, `saturday`, and Monday to Thursday map to `weekday`. Sunday is rejected with a clear message, because no venue publishes a Sunday minimum and guessing one would be wrong.
- **Missing `style` defaults to seated**, the stricter capacity, so a venue is never shown that cannot hold the group.
- **Budget** is the all-in total including service and tax, per `briefs.json`.

## What I cut

- A UI. The API and curl examples cover the task, and the time went into the edge cases.
- Real search (neighborhood, cuisine, scoring on nice-to-haves). `style` is only used for capacity.
- Auth, rate limiting, CORS. Fine for a demo, not for production.
- Schema validation with a library like zod. The validation is hand-written and small.

## What I would do next

- Ask the planner the questions the data does not answer: per-head pricing, buyout minimums, Sunday and holiday pricing, time slots and duration, deposits.
- Tie-break and score on more than price and room size, with weights a product person can tune.
- Load venues from a store with versioning instead of a file baked into the image.
- Production basics: request IDs in logs, metrics (latency, error rate, empty-result rate), rate limiting, an OpenAPI spec, and image scanning plus Dependabot in CI (`npm audit` already runs on every push).

## CI

`.github/workflows/ci.yml` runs on every push and pull request:

1. `test` job: install, fail on high or critical `npm audit` findings, typecheck, run tests, build.
2. `docker` job: build the image, start it, wait for `/healthz`, call `/api/match`, print container logs.

## Operational notes

- One JSON log line per request (method, path, status, ms).
- Graceful shutdown on `SIGTERM`: stop accepting connections, let in-flight requests finish, exit.
- Venue data is validated at startup. A malformed file crashes the process, so a bad deploy fails its health check instead of serving wrong numbers.
- The container runs as the non-root `node` user, contains only compiled JS and data, and has a `HEALTHCHECK`.
- `PORT`, `DATA_DIR` and `APP_VERSION` are configurable by environment variable.

## How I used AI

**What I asked it to do**
- Read the brief and the two data files, and point out edge cases before writing any code.
- Help me fix issues when I ran it on my machine.

**What came out of the data review, before any code**
Running the five briefs through a quick filter showed problems the email did not mention:
- With budget as a hard filter, b2 and b3 return no venues at all. The closest AV venue for b2 is $40.80 over budget. That is why over-budget venues are shown, flagged, after within-budget ones.
- Each brief has a `style` field, so seated and standing capacity give different answers.
- b5 needs `full-buyout`. Checking only the largest single room wrongly excludes a venue whose combined spaces hold 100.
- Several venues are tagged `semi-private` but not `private-room`. Those are not treated as a match.

**What changed after checking real output**
- The first ranking sorted purely by how full the room would be. For b4 that put a $7,891 venue above a $1,926 one. Ranking now puts rooms the group fills at least half of first, cheapest first, and oversized rooms last.
- On my Windows machine, `npm ci` reported 7 vulnerabilities (3 critical) in the test tooling. I did not run `npm audit fix --force`, which upgrades blindly across major versions. Instead the tooling was upgraded deliberately (vitest 2 to 4, tsx, Node types) and the tests re-run: 0 vulnerabilities, 38 tests passing. I also added `npm audit --audit-level=high` to CI so this cannot slip back in.

**What I checked myself**
- Ran `npm ci` and `npm test` locally on Windows: 38 passing.
- Main code required here and Dockerfile.
- Started the server and called `/healthz` and `/api/match` with brief b3, and checked the output by hand. For example, Somerville Brewing Hall: $1,750 + 20% service ($350) + 7% tax on $2,100 ($147) = $2,247.
- Pushed to GitHub and confirmed the Actions run builds and smoke-tests the Docker image.

**Where AI saved the most time**
ReadME and test cases. The decisions that needed judgment were how to treat the guest range, the missing budget, over-budget venues, full buyouts and the vulnerable dependencies. Those are the parts I'd most like to discuss.

## Project layout

```
src/
  types.ts    data and response shapes
  cost.ts     estimate math (cents, per-line rounding)
  brief.ts    validates and normalizes a brief (guests, day, budget, style)
  match.ts    filtering, space choice, ranking, reasons
  data.ts     loads and checks venues.json at startup
  server.ts   HTTP routes, errors, logging
  index.ts    starts the server, handles SIGTERM
test/         vitest tests for each of the above
data/         venues.json, briefs.json
```
