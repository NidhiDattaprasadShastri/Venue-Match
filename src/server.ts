import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { parseBrief, ValidationError } from "./brief";
import { matchVenues } from "./match";
import type { RawBrief, Venue } from "./types";

const MAX_BODY_BYTES = 64 * 1024;

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(json),
    "x-content-type-options": "nosniff",
    "cache-control": "no-store",
  });
  res.end(json);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const type = req.headers["content-type"] ?? "";
  if (!type.includes("application/json")) {
    throw new HttpError(415, "send the brief as JSON with content-type: application/json");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "request body too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "request body is not valid JSON");
  }
}

export function createApp(venues: Venue[], sampleBriefs: unknown[] = []) {
  const knownTags = new Set(venues.flatMap((v) => v.tags));
  const startedAt = Date.now();
  const briefsById = new Map(
    sampleBriefs
      .filter((b): b is RawBrief & { id: string } => typeof (b as RawBrief)?.id === "string")
      .map((b) => [b.id, b]),
  );

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    const route = `${req.method} ${url.pathname}`;

    switch (route) {
      case "GET /":
        return send(res, 200, {
          service: "venue-match",
          endpoints: ["POST /api/match", "GET /api/briefs", "GET /healthz"],
        });

      case "GET /healthz":
      case "GET /api/health":
        return send(res, 200, {
          status: "ok",
          venuesLoaded: venues.length,
          uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
          version: process.env.APP_VERSION ?? "dev",
        });

      case "GET /api/briefs":
        return send(res, 200, { briefs: sampleBriefs });

      case "POST /api/match": {
        let body = (await readJson(req)) as RawBrief & { briefId?: unknown };
        if (body && typeof body === "object" && typeof body.briefId === "string") {
          const sample = briefsById.get(body.briefId);
          if (!sample) throw new HttpError(404, `no sample brief with id '${body.briefId}'`);
          body = sample;
        }
        const brief = parseBrief(body);
        return send(res, 200, { briefId: brief.id, ...matchVenues(venues, brief, knownTags) });
      }

      default:
        if (["/", "/healthz", "/api/health", "/api/briefs", "/api/match"].includes(url.pathname)) {
          throw new HttpError(405, `${req.method} not allowed on ${url.pathname}`);
        }
        throw new HttpError(404, "not found");
    }
  }

  return http.createServer(async (req, res) => {
    const start = process.hrtime.bigint();
    try {
      await handle(req, res);
    } catch (err) {
      if (err instanceof HttpError) send(res, err.status, { error: err.message });
      else if (err instanceof ValidationError) send(res, 400, { error: err.message });
      else {
        console.error(JSON.stringify({ level: "error", msg: String(err), stack: (err as Error)?.stack }));
        send(res, 500, { error: "internal error" });
      }
    } finally {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      if (process.env.NODE_ENV !== "test") {
        console.log(JSON.stringify({ level: "info", method: req.method, path: req.url, status: res.statusCode, ms: Math.round(ms * 10) / 10 }));
      }
    }
  });
}
