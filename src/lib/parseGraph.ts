export type EdgeInput = [string | number, string | number] | [string | number, string | number, number];

export interface ParsedEdge {
  source: string;
  target: string;
  weight?: number;
}

export interface ParsedGraph {
  nodes: string[];
  edges: ParsedEdge[];
  weighted: boolean;
}

export interface ParseResult {
  graph: ParsedGraph | null;
  error: string | null;
}

/**
 * Parse an edge list from a string. Accepts several forgiving formats:
 *   [[1,2,2],[1,3,4],[3,4,7]]         // weighted
 *   [[1,2],[1,3],[3,4]]               // unweighted
 *   1 2 2, 1 3 4, 3 4 7               // whitespace-separated
 *   1,2,2 \n 1,3,4                    // one edge per line
 *
 * A graph is considered "weighted" if every edge has a third element.
 * If some rows have a weight and some don't we surface a clear error.
 */
export function parseGraphInput(raw: string): ParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { graph: null, error: null };
  }

  const edges = tryParseEdges(trimmed);
  if (!edges) {
    return {
      graph: null,
      error:
        "Could not parse input. Try a format like [[1,2,2],[1,3,4]] for weighted graphs or [[1,2],[1,3]] for unweighted.",
    };
  }

  const withWeight: ParsedEdge[] = [];
  let anyWeighted = false;
  let anyUnweighted = false;

  for (let i = 0; i < edges.length; i++) {
    const row = edges[i];
    if (row.length < 2 || row.length > 3) {
      return {
        graph: null,
        error: `Edge #${i + 1} has ${row.length} value(s); expected 2 (unweighted) or 3 (weighted).`,
      };
    }
    const [a, b, w] = row;
    if (a === undefined || b === undefined || a === "" || b === "") {
      return { graph: null, error: `Edge #${i + 1} is missing a start or end node.` };
    }
    const source = String(a);
    const target = String(b);

    if (row.length === 3) {
      anyWeighted = true;
      const numeric = typeof w === "number" ? w : Number(w);
      if (!Number.isFinite(numeric)) {
        return {
          graph: null,
          error: `Edge #${i + 1} has a non-numeric weight: ${String(w)}`,
        };
      }
      withWeight.push({ source, target, weight: numeric });
    } else {
      anyUnweighted = true;
      withWeight.push({ source, target });
    }
  }

  if (anyWeighted && anyUnweighted) {
    return {
      graph: null,
      error:
        "Mixed edge formats: some edges have weights and others don't. Use one format consistently.",
    };
  }

  const nodeSet = new Set<string>();
  for (const e of withWeight) {
    nodeSet.add(e.source);
    nodeSet.add(e.target);
  }

  return {
    graph: {
      nodes: Array.from(nodeSet),
      edges: withWeight,
      weighted: anyWeighted,
    },
    error: null,
  };
}

/**
 * Best-effort tokenizer: first try `JSON.parse`, then fall back to a
 * loose "split by newlines / commas / spaces" parser.
 */
function tryParseEdges(input: string): Array<Array<string | number>> | null {
  // Attempt 1: strict JSON, e.g. [[1,2,2],[1,3,4]]
  try {
    const parsed = JSON.parse(input);
    if (Array.isArray(parsed) && parsed.every((r) => Array.isArray(r))) {
      return parsed as Array<Array<string | number>>;
    }
  } catch {
    // fall through
  }

  // Attempt 2: JSON-ish with quotes stripped and single quotes normalized
  try {
    const relaxed = input
      .replace(/'/g, '"')
      .replace(/\bNaN\b/g, "null")
      .replace(/\bundefined\b/g, "null");
    const parsed = JSON.parse(relaxed);
    if (Array.isArray(parsed) && parsed.every((r) => Array.isArray(r))) {
      return parsed as Array<Array<string | number>>;
    }
  } catch {
    // fall through
  }

  // Attempt 3: line-based, whitespace/comma separated
  const rows: Array<Array<string | number>> = [];
  const lines = input
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  for (const line of lines) {
    // Split on commas or whitespace
    const tokens = line
      .replace(/[[\]()]/g, " ")
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) continue;

    // If a single "line" actually contains multiple bracketed edges like
    // "1 2 2 1 3 4 3 4 7" we don't know the width — bail.
    if (tokens.length >= 2 && tokens.length <= 3) {
      rows.push(tokens.map(coerce));
    } else {
      return null;
    }
  }

  return rows.length > 0 ? rows : null;
}

function coerce(token: string): string | number {
  const asNumber = Number(token);
  return Number.isFinite(asNumber) && token !== "" ? asNumber : token;
}
