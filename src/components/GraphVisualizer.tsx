"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { parseGraphInput, hasCycle } from "@/lib/parseGraph";
import { runAlgorithm, type TraceFrame } from "@/lib/algorithm";
import { DEFAULT_ALGORITHM_CODE } from "@/lib/algorithmExamples";
import AlgorithmPanel from "./AlgorithmPanel";
import PlaybackControls from "./PlaybackControls";
import VisitedPanel from "./VisitedPanel";

const GraphCanvas = dynamic(() => import("./GraphCanvas"), { ssr: false });

// 10-node weighted "network" — two clusters bridged by two weighted edges.
// Great for Dijkstra: the shortest path from 1 to 10 is 1→3→5→6→8→10
// (total 14), not the more direct-looking 1→2→4→7→9→10 (total 26).
const NETWORK_10 =
  "[[1,2,4],[1,3,2],[2,4,5],[2,5,3],[3,4,7],[3,5,1],[4,7,8],[5,6,2],[6,7,2],[6,8,5],[7,9,3],[8,9,1],[8,10,4],[9,10,6]]";

// 3x3 grid with varied weights — every cell has 4 neighbours (except edges).
// Shortest 1→9 is 1→2→5→6→9 (weight 12) rather than the symmetric 1→4→7→8→9.
const GRID_9 =
  "[[1,2,3],[2,3,4],[4,5,2],[5,6,5],[7,8,1],[8,9,6],[1,4,7],[2,5,3],[3,6,8],[4,7,2],[5,8,4],[6,9,1]]";

// 10-node unweighted "web" with lots of cycles — good for BFS/DFS.
const WEB_10 =
  "[[1,2],[1,3],[2,4],[2,5],[3,5],[3,6],[4,7],[5,7],[5,8],[6,8],[7,9],[8,9],[8,10],[9,10]]";

const EXAMPLES: { label: string; value: string; hint: string }[] = [
  {
    label: "Network",
    value: NETWORK_10,
    hint: "10 nodes · weighted · Dijkstra-friendly",
  },
  {
    label: "Grid",
    value: GRID_9,
    hint: "9 nodes · weighted 3×3 grid",
  },
  {
    label: "Web",
    value: WEB_10,
    hint: "10 nodes · unweighted · dense",
  },
  {
    label: "Tree",
    value: "[[1,2],[1,3],[2,4],[2,5],[3,6],[3,7]]",
    hint: "7 nodes · binary tree",
  },
  {
    label: "Cycle",
    value: "[[1,2],[1,3],[2,4],[3,4],[4,5],[5,1]]",
    hint: "5 nodes · unweighted",
  },
  {
    label: "Small",
    value: "[[1,2,2],[1,3,4],[3,4,7],[2,4,1],[4,5,3]]",
    hint: "5 nodes · weighted",
  },
];

const DEFAULT_INPUT = NETWORK_10;

type Tab = "graph" | "algorithm";

export default function GraphVisualizer() {
  const [input, setInput] = useState<string>(DEFAULT_INPUT);
  const [directed, setDirected] = useState<boolean>(false);
  const [tab, setTab] = useState<Tab>("graph");

  const [code, setCode] = useState<string>(DEFAULT_ALGORITHM_CODE);
  const [frames, setFrames] = useState<TraceFrame[]>([]);
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(3);
  const [runError, setRunError] = useState<string | null>(null);
  const [startNode, setStartNode] = useState<string>("");

  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({
    w: 800,
    h: 600,
  });
  const canvasHostRef = useRef<HTMLDivElement | null>(null);

  const { graph, error } = useMemo(() => {
    const { graph, error } = parseGraphInput(input);
    return { graph, error };
  }, [input]);

  const cycleDetected = useMemo(
    () => (graph ? hasCycle(graph, directed) : false),
    [graph, directed],
  );

  useEffect(() => {
    if (!canvasHostRef.current) return;
    const el = canvasHostRef.current;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setCanvasSize({
          w: Math.max(320, Math.floor(width)),
          h: Math.max(320, Math.floor(height)),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Any change to the parsed graph or directed toggle invalidates existing frames.
  const graphKey = useMemo(() => {
    if (!graph) return "";
    return JSON.stringify({
      nodes: graph.nodes,
      edges: graph.edges,
      directed,
    });
  }, [graph, directed]);

  useEffect(() => {
    setFrames([]);
    setFrameIndex(0);
    setPlaying(false);
    setRunError(null);
  }, [graphKey]);

  // Keep the start-node selection valid whenever the graph changes.
  // If the previously selected id no longer exists, fall back to the first node.
  useEffect(() => {
    if (!graph || graph.nodes.length === 0) {
      if (startNode !== "") setStartNode("");
      return;
    }
    if (!graph.nodes.includes(startNode)) {
      setStartNode(graph.nodes[0]);
    }
  }, [graph, startNode]);

  const runCode = useCallback(() => {
    if (!graph) {
      setRunError("Fix the graph input before running an algorithm.");
      setFrames([]);
      return;
    }
    const result = runAlgorithm(code, graph, directed, startNode);
    setRunError(result.error);
    setFrames(result.frames);
    setFrameIndex(0);
    if (result.frames.length > 0 && !result.error) {
      setPlaying(true);
    } else {
      setPlaying(false);
    }
  }, [code, graph, directed, startNode]);

  const clearRun = useCallback(() => {
    setFrames([]);
    setFrameIndex(0);
    setPlaying(false);
    setRunError(null);
  }, []);

  const currentFrame = frames[frameIndex] ?? null;

  return (
    <div className="min-h-screen w-full">
      <header className="px-6 pt-8 pb-4 md:px-10">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
          <span className="bg-gradient-to-r from-[#7c9cff] to-[#5eead4] bg-clip-text text-transparent">
            Graph Visualizer
          </span>
        </h1>
        <p className="mt-2 text-sm md:text-base text-[#a4b1cd] max-w-3xl">
          Paste an edge list to render an interactive graph, then step through
          BFS, DFS, Dijkstra, or your own algorithm one iteration at a time.
        </p>
      </header>

      <main className="px-6 pb-10 md:px-10">
        <div className="grid gap-4 md:grid-cols-[400px_1fr]">
          {/* Left panel */}
          <section className="flex flex-col gap-3">
            <div className="flex gap-1 rounded-lg border border-[#1f2a44] bg-[#0f1524] p-1">
              <TabButton active={tab === "graph"} onClick={() => setTab("graph")}>
                Graph
              </TabButton>
              <TabButton
                active={tab === "algorithm"}
                onClick={() => setTab("algorithm")}
              >
                Algorithm
              </TabButton>
            </div>

            {tab === "graph" ? (
              <GraphInputPanel
                input={input}
                onInputChange={setInput}
                directed={directed}
                onDirectedChange={setDirected}
                error={error}
                graph={graph}
                cycleDetected={cycleDetected}
              />
            ) : (
              <AlgorithmPanel
                code={code}
                onCodeChange={setCode}
                onRun={runCode}
                onStop={clearRun}
                error={runError}
                frameCount={frames.length}
                weighted={graph?.weighted ?? false}
                hasFrames={frames.length > 0}
                nodes={graph?.nodes ?? []}
                startNode={startNode}
                onStartNodeChange={setStartNode}
              />
            )}

            <div className="rounded-xl border border-[#1f2a44] bg-[#0f1524] p-4 text-xs text-[#8b98bc] shadow-lg">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#94a3d0]">
                Tips
              </div>
              <ul className="list-disc space-y-1 pl-4">
                <li>Drag any node to reposition it.</li>
                <li>Scroll to zoom, drag empty space to pan.</li>
                <li>
                  Cmd/Ctrl + Enter in the algorithm editor runs the code.
                </li>
              </ul>
            </div>
          </section>

          {/* Right panel: playback + canvas */}
          <section
            className="relative flex min-h-[520px] flex-col overflow-hidden rounded-xl border border-[#1f2a44] bg-[#0b0f1a] shadow-lg"
            style={{ height: "calc(100vh - 200px)" }}
          >
            <PlaybackControls
              frames={frames}
              frameIndex={frameIndex}
              onFrameIndexChange={setFrameIndex}
              playing={playing}
              onPlayingChange={setPlaying}
              speed={speed}
              onSpeedChange={setSpeed}
            />
            <div ref={canvasHostRef} className="relative flex-1 overflow-hidden">
              {graph && graph.nodes.length > 0 ? (
                <>
                  <GraphCanvas
                    graph={graph}
                    directed={directed}
                    width={canvasSize.w}
                    height={canvasSize.h}
                    frame={currentFrame}
                    startNode={startNode}
                  />
                  <VisitedPanel frame={currentFrame} />
                </>
              ) : (
                <EmptyState hasError={Boolean(error)} />
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function TabButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        active
          ? "flex-1 rounded-md bg-[#7c9cff]/20 px-3 py-1.5 text-xs font-semibold text-[#b6c4ff]"
          : "flex-1 rounded-md px-3 py-1.5 text-xs font-semibold text-[#94a3d0] hover:bg-[#131b30] hover:text-[#c5d0ea]"
      }
    >
      {children}
    </button>
  );
}

function GraphInputPanel({
  input,
  onInputChange,
  directed,
  onDirectedChange,
  error,
  graph,
  cycleDetected,
}: {
  input: string;
  onInputChange: (s: string) => void;
  directed: boolean;
  onDirectedChange: (b: boolean) => void;
  error: string | null;
  graph: ReturnType<typeof parseGraphInput>["graph"];
  cycleDetected: boolean;
}) {
  return (
    <>
      <div className="rounded-xl border border-[#1f2a44] bg-[#0f1524] p-4 shadow-lg">
        <label
          htmlFor="edges"
          className="block text-xs font-semibold uppercase tracking-wider text-[#94a3d0]"
        >
          Edge list
        </label>
        <textarea
          id="edges"
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          spellCheck={false}
          rows={7}
          className="mt-2 w-full resize-y rounded-lg border border-[#26314e] bg-[#0b0f1a] px-3 py-2 font-mono text-sm text-[#e6edf7] outline-none focus:border-[#7c9cff] focus:ring-2 focus:ring-[#7c9cff]/30"
          placeholder="[[1,2,2],[1,3,4],[3,4,7]]"
        />

        {error ? (
          <div className="mt-3 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        ) : graph ? (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Badge>{graph.nodes.length} nodes</Badge>
            <Badge>{graph.edges.length} edges</Badge>
            <Badge accent>{graph.weighted ? "Weighted" : "Unweighted"}</Badge>
            <Badge accent>{directed ? "Directed" : "Undirected"}</Badge>
            {cycleDetected ? (
              <Badge tone="warn" title="Run the Cycles algorithm to see them highlighted">
                Contains cycles
              </Badge>
            ) : (
              <Badge tone="ok">Acyclic</Badge>
            )}
          </div>
        ) : null}
      </div>

      <div className="rounded-xl border border-[#1f2a44] bg-[#0f1524] p-4 shadow-lg">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#94a3d0]">
          Options
        </div>
        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-[#131b30]">
          <div>
            <div className="text-sm">Directed edges</div>
            <div className="text-xs text-[#8b98bc]">
              Show arrowheads and treat order as direction.
            </div>
          </div>
          <input
            type="checkbox"
            checked={directed}
            onChange={(e) => onDirectedChange(e.target.checked)}
            className="h-4 w-4 accent-[#7c9cff]"
          />
        </label>
      </div>

      <div className="rounded-xl border border-[#1f2a44] bg-[#0f1524] p-4 shadow-lg">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#94a3d0]">
          Graph presets
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              onClick={() => onInputChange(ex.value)}
              className="rounded-md border border-[#26314e] bg-[#111827] px-3 py-2 text-left text-xs hover:border-[#7c9cff] hover:bg-[#131e3d]"
            >
              <div className="font-semibold text-[#e6edf7]">{ex.label}</div>
              <div className="mt-0.5 text-[10px] text-[#8b98bc]">{ex.hint}</div>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function Badge({
  children,
  accent = false,
  tone,
  title,
}: {
  children: React.ReactNode;
  accent?: boolean;
  tone?: "ok" | "warn";
  title?: string;
}) {
  const base = "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider";
  let cls: string;
  if (tone === "warn") {
    cls = `${base} border-amber-400/40 bg-amber-400/10 text-amber-300`;
  } else if (tone === "ok") {
    cls = `${base} border-emerald-400/30 bg-emerald-400/10 text-emerald-300`;
  } else if (accent) {
    cls = `${base} border-[#7c9cff]/40 bg-[#7c9cff]/10 text-[#b6c4ff]`;
  } else {
    cls = `${base} border-[#26314e] bg-[#111827] text-[#a4b1cd]`;
  }
  return (
    <span className={cls} title={title}>
      {children}
    </span>
  );
}

function EmptyState({ hasError }: { hasError: boolean }) {
  return (
    <div className="flex h-full w-full items-center justify-center p-6 text-center">
      <div className="max-w-md">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#26314e] bg-[#111827]">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#7c9cff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="6" cy="6" r="2.5" />
            <circle cx="18" cy="6" r="2.5" />
            <circle cx="12" cy="18" r="2.5" />
            <line x1="6" y1="6" x2="18" y2="6" />
            <line x1="6" y1="6" x2="12" y2="18" />
            <line x1="18" y1="6" x2="12" y2="18" />
          </svg>
        </div>
        <div className="text-sm text-[#c5d0ea]">
          {hasError
            ? "Fix the input above to render a graph."
            : "Paste an edge list to render a graph."}
        </div>
        <div className="mt-1 font-mono text-xs text-[#7f8db3]">
          e.g. [[1,2,2],[1,3,4],[3,4,7]]
        </div>
      </div>
    </div>
  );
}
