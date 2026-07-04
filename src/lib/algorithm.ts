import type { ParsedGraph } from "./parseGraph";

/**
 * A snapshot of "the current state of the algorithm" at a moment in time.
 * The playback UI renders one of these per step.
 *
 * `visitedNodes` and `visitedEdges` are cumulative up to this frame — they
 * make it easy to render "everything visited so far". `highlightedEdges` is
 * transient — cleared automatically after each `trace.commit()` call.
 */
export interface TraceFrame {
  message?: string;
  currentNode: string | null;
  visitedNodes: string[];
  visitedEdges: Array<[string, string]>;
  highlightedEdges: Array<[string, string]>;
  /**
   * Edges marked as "rejected" this step — e.g. BFS peeked at a neighbour
   * and found it already visited. Transient (cleared on commit) and drawn
   * in a distinct rejection color.
   */
  rejectedEdges: Array<[string, string]>;
  nodeLabels: Record<string, string | number>;
  /** Free-form scalar variables the user wants shown in the side panel. */
  variables: Record<string, string>;
}

export interface RunResult {
  frames: TraceFrame[];
  logs: string[];
  error: string | null;
}

export const MAX_FRAMES = 5000;

/**
 * Public shape of the `graph` object passed to user code. Written in a
 * comment here so it's discoverable from the panel description.
 *
 *   graph.nodes         string[]
 *   graph.edges         Array<{source, target, weight}>
 *   graph.weighted      boolean
 *   graph.directed      boolean
 *   graph.start         string    // chosen start node (from the UI dropdown)
 *   graph.adj(id)       Array<{node, weight}>    // outgoing (or both if undirected)
 *   graph.hasEdge(a, b) boolean
 *   graph.weight(a, b)  number   (Infinity if no edge; 1 for unweighted)
 */
export interface GraphHelper {
  nodes: string[];
  edges: Array<{ source: string; target: string; weight: number }>;
  weighted: boolean;
  directed: boolean;
  /** Start node chosen in the UI. Defaults to the first node if not set. */
  start: string;
  adj(id: string | number): Array<{ node: string; weight: number }>;
  hasEdge(a: string | number, b: string | number): boolean;
  weight(a: string | number, b: string | number): number;
}

/**
 * Public shape of the `trace` object passed to user code.
 *
 *   trace.enter(id)          - set the "current" node (pulsing highlight)
 *   trace.exit()             - clear the current node
 *   trace.visit(id)          - mark node visited (persists)
 *   trace.unvisit(id)
 *   trace.markEdge(a, b)     - mark edge visited (persists)
 *   trace.considerEdge(a, b) - transient yellow highlight ("about to consider")
 *   trace.rejectEdge(a, b)   - transient red highlight ("dead end / already visited")
 *   trace.label(id, value)   - annotation drawn near the node
 *   trace.clearLabel(id)
 *   trace.setVar(name, val)  - variable shown in the state panel
 *   trace.clearVar(name)
 *   trace.log(message)       - narrative for the next commit
 *   trace.commit(message?)   - snapshot current state as a frame
 */
export interface Trace {
  enter(id: string | number): void;
  exit(): void;
  visit(id: string | number): void;
  unvisit(id: string | number): void;
  markEdge(a: string | number, b: string | number): void;
  considerEdge(a: string | number, b: string | number): void;
  rejectEdge(a: string | number, b: string | number): void;
  label(id: string | number, value: string | number): void;
  clearLabel(id: string | number): void;
  setVar(name: string, value: unknown): void;
  clearVar(name: string): void;
  log(message: string): void;
  commit(message?: string): void;
}

const EDGE_SEP = "\u0000";
const edgeKey = (a: string, b: string) => `${a}${EDGE_SEP}${b}`;
const parseEdgeKey = (k: string): [string, string] => {
  const i = k.indexOf(EDGE_SEP);
  return [k.slice(0, i), k.slice(i + 1)];
};

function buildGraphHelper(
  graph: ParsedGraph,
  directed: boolean,
  start: string,
): GraphHelper {
  const adj = new Map<string, Array<{ node: string; weight: number }>>();
  for (const id of graph.nodes) adj.set(id, []);
  for (const e of graph.edges) {
    const w = e.weight ?? 1;
    adj.get(e.source)?.push({ node: e.target, weight: w });
    if (!directed && e.source !== e.target) {
      adj.get(e.target)?.push({ node: e.source, weight: w });
    }
  }
  return {
    nodes: [...graph.nodes],
    edges: graph.edges.map((e) => ({
      source: e.source,
      target: e.target,
      weight: e.weight ?? 1,
    })),
    weighted: graph.weighted,
    directed,
    start,
    adj(id) {
      const list = adj.get(String(id));
      return list ? list.map((x) => ({ ...x })) : [];
    },
    hasEdge(a, b) {
      const ka = String(a);
      const kb = String(b);
      return (adj.get(ka) ?? []).some((n) => n.node === kb);
    },
    weight(a, b) {
      const ka = String(a);
      const kb = String(b);
      const found = (adj.get(ka) ?? []).find((n) => n.node === kb);
      return found ? found.weight : Infinity;
    },
  };
}

function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  if (value instanceof Set) return `Set(${[...value].map((v) => stringifyValue(v)).join(", ")})`;
  if (value instanceof Map) {
    const parts: string[] = [];
    value.forEach((v, k) => parts.push(`${stringifyValue(k)}: ${stringifyValue(v)}`));
    return `Map(${parts.join(", ")})`;
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stringifyValue(v)).join(", ")}]`;
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

interface TraceState {
  currentNode: string | null;
  visitedNodes: Set<string>;
  visitedEdges: Set<string>;
  highlightedEdges: Set<string>;
  rejectedEdges: Set<string>;
  nodeLabels: Record<string, string | number>;
  variables: Record<string, string>;
  latestMessage?: string;
}

function buildTrace(state: TraceState, frames: TraceFrame[], logs: string[]): Trace {
  return {
    enter(id) {
      state.currentNode = String(id);
    },
    exit() {
      state.currentNode = null;
    },
    visit(id) {
      state.visitedNodes.add(String(id));
    },
    unvisit(id) {
      state.visitedNodes.delete(String(id));
    },
    markEdge(a, b) {
      state.visitedEdges.add(edgeKey(String(a), String(b)));
    },
    considerEdge(a, b) {
      state.highlightedEdges.add(edgeKey(String(a), String(b)));
    },
    rejectEdge(a, b) {
      state.rejectedEdges.add(edgeKey(String(a), String(b)));
    },
    label(id, value) {
      state.nodeLabels[String(id)] = value;
    },
    clearLabel(id) {
      delete state.nodeLabels[String(id)];
    },
    setVar(name, value) {
      state.variables[name] = stringifyValue(value);
    },
    clearVar(name) {
      delete state.variables[name];
    },
    log(message) {
      logs.push(message);
      state.latestMessage = message;
    },
    commit(message) {
      if (frames.length >= MAX_FRAMES) {
        throw new Error(
          `Exceeded max frames (${MAX_FRAMES}). Do you have an infinite loop? ` +
            `Reduce the number of trace.commit() calls or add a termination condition.`,
        );
      }
      frames.push({
        message: message ?? state.latestMessage,
        currentNode: state.currentNode,
        visitedNodes: [...state.visitedNodes],
        visitedEdges: [...state.visitedEdges].map(parseEdgeKey),
        highlightedEdges: [...state.highlightedEdges].map(parseEdgeKey),
        rejectedEdges: [...state.rejectedEdges].map(parseEdgeKey),
        nodeLabels: { ...state.nodeLabels },
        variables: { ...state.variables },
      });
      // Transient state clears every commit
      state.highlightedEdges = new Set();
      state.rejectedEdges = new Set();
      state.latestMessage = undefined;
    },
  };
}

/**
 * Execute a user-provided algorithm string. The code has direct access to
 * two globals inside its scope: `graph` (a `GraphHelper`) and `trace` (a `Trace`).
 *
 * Runs on the main thread via `new Function`. This is fine for a local dev
 * tool where the user runs their own code. Infinite loops that don't touch
 * the trace API will still hang the tab — the `MAX_FRAMES` cap catches the
 * common case where the loop does emit frames.
 */
export function runAlgorithm(
  code: string,
  parsedGraph: ParsedGraph,
  directed: boolean,
  startNode?: string,
): RunResult {
  const frames: TraceFrame[] = [];
  const logs: string[] = [];
  const state: TraceState = {
    currentNode: null,
    visitedNodes: new Set(),
    visitedEdges: new Set(),
    highlightedEdges: new Set(),
    rejectedEdges: new Set(),
    nodeLabels: {},
    variables: {},
  };

  try {
    const start =
      startNode && parsedGraph.nodes.includes(startNode)
        ? startNode
        : parsedGraph.nodes[0];
    const graph = buildGraphHelper(parsedGraph, directed, start);
    const trace = buildTrace(state, frames, logs);
    const fn = new Function("graph", "trace", `"use strict";\n${code}`);
    fn(graph, trace);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { frames, logs, error: message };
  }

  return { frames, logs, error: null };
}
