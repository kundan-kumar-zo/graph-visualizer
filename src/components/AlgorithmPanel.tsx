"use client";

import { useCallback } from "react";
import { ALGORITHM_EXAMPLES } from "@/lib/algorithmExamples";

interface Props {
  code: string;
  onCodeChange: (code: string) => void;
  onRun: () => void;
  onStop: () => void;
  error: string | null;
  frameCount: number;
  weighted: boolean;
  hasFrames: boolean;
  nodes: string[];
  startNode: string;
  onStartNodeChange: (id: string) => void;
}

export default function AlgorithmPanel({
  code,
  onCodeChange,
  onRun,
  onStop,
  error,
  frameCount,
  weighted,
  hasFrames,
  nodes,
  startNode,
  onStartNodeChange,
}: Props) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const el = e.currentTarget;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const next = code.substring(0, start) + "  " + code.substring(end);
        onCodeChange(next);
        // Restore caret after React re-render
        requestAnimationFrame(() => {
          el.selectionStart = el.selectionEnd = start + 2;
        });
      } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        onRun();
      }
    },
    [code, onCodeChange, onRun],
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-[#1f2a44] bg-[#0f1524] p-4 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="algorithm-code"
            className="block text-xs font-semibold uppercase tracking-wider text-[#94a3d0]"
          >
            Algorithm (JavaScript)
          </label>
          <div className="flex items-center gap-1.5">
            <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#94a3d0]">
              <span>Start</span>
              <select
                value={startNode}
                onChange={(e) => onStartNodeChange(e.target.value)}
                disabled={nodes.length === 0}
                className="rounded-md border border-[#26314e] bg-[#111827] px-1.5 py-0.5 font-mono text-xs text-[#e6edf7] outline-none focus:border-[#7c9cff] focus:ring-1 focus:ring-[#7c9cff]/40 disabled:opacity-40"
                title="Which node the built-in presets treat as the start (available as graph.start)"
              >
                {nodes.length === 0 ? (
                  <option value="">—</option>
                ) : (
                  nodes.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))
                )}
              </select>
            </label>
            {hasFrames ? (
              <button
                onClick={onStop}
                className="rounded-md border border-[#26314e] bg-[#111827] px-2.5 py-1 text-xs font-semibold text-[#c5d0ea] hover:border-[#ff6b6b] hover:text-[#ffb4b4]"
              >
                Clear
              </button>
            ) : null}
            <button
              onClick={onRun}
              className="rounded-md border border-[#7c9cff]/60 bg-[#7c9cff]/20 px-3 py-1 text-xs font-semibold text-[#b6c4ff] hover:border-[#7c9cff] hover:bg-[#7c9cff]/30"
              title="Run (Cmd/Ctrl+Enter)"
            >
              Run ▶
            </button>
          </div>
        </div>
        <textarea
          id="algorithm-code"
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          rows={16}
          className="mt-2 w-full resize-y rounded-lg border border-[#26314e] bg-[#0b0f1a] px-3 py-2 font-mono text-[12px] leading-relaxed text-[#e6edf7] outline-none focus:border-[#7c9cff] focus:ring-2 focus:ring-[#7c9cff]/30"
          style={{ minHeight: 260, tabSize: 2 }}
        />

        {error ? (
          <div className="mt-3 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            <div className="font-semibold">Runtime error</div>
            <div className="mt-1 font-mono">{error}</div>
          </div>
        ) : hasFrames ? (
          <div className="mt-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            Captured {frameCount} step{frameCount === 1 ? "" : "s"}. Use the playback controls
            below the graph.
          </div>
        ) : null}
      </div>

      <div className="rounded-xl border border-[#1f2a44] bg-[#0f1524] p-4 shadow-lg">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#94a3d0]">
          Algorithm presets
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {ALGORITHM_EXAMPLES.map((ex) => {
            const needsWeights = ex.worksWith === "weighted" && !weighted;
            return (
              <button
                key={ex.id}
                onClick={() => onCodeChange(ex.code)}
                className="rounded-md border border-[#26314e] bg-[#111827] px-3 py-2 text-left text-xs hover:border-[#7c9cff] hover:bg-[#131e3d]"
                title={needsWeights ? "Requires a weighted graph" : undefined}
              >
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-[#e6edf7]">{ex.label}</div>
                  {needsWeights ? (
                    <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300">
                      Weighted
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 text-[10px] text-[#8b98bc]">{ex.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      <details className="rounded-xl border border-[#1f2a44] bg-[#0f1524] p-4 text-xs text-[#c5d0ea] shadow-lg">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-[#94a3d0]">
          Algorithm API
        </summary>
        <div className="mt-3 space-y-3">
          <div>
            <div className="font-semibold text-[#e6edf7]">graph</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#a4b1cd]">
              <li>
                <code>graph.nodes</code> — array of node ids
              </li>
              <li>
                <code>graph.edges</code> — array of{" "}
                <code>{"{source, target, weight}"}</code>
              </li>
              <li>
                <code>graph.adj(id)</code> — neighbours as{" "}
                <code>{"{node, weight}"}</code>
              </li>
              <li>
                <code>graph.weight(a, b)</code> — edge weight (Infinity if none)
              </li>
              <li>
                <code>graph.start</code> — the node chosen in the{" "}
                <span className="text-[#b6c4ff]">Start</span> selector above
                (falls back to the first node)
              </li>
              <li>
                <code>graph.hasEdge(a, b)</code> · <code>graph.directed</code> ·{" "}
                <code>graph.weighted</code>
              </li>
            </ul>
          </div>
          <div>
            <div className="font-semibold text-[#e6edf7]">trace</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#a4b1cd]">
              <li>
                <code>trace.enter(id)</code> / <code>trace.exit()</code> —
                current node (pulsing)
              </li>
              <li>
                <code>trace.visit(id)</code> / <code>trace.unvisit(id)</code>
              </li>
              <li>
                <code>trace.markEdge(a, b)</code> — persistent edge highlight
              </li>
              <li>
                <code>trace.considerEdge(a, b)</code> — transient{" "}
                <span className="text-amber-300">yellow</span> (&quot;about to
                consider&quot;), cleared next commit
              </li>
              <li>
                <code>trace.rejectEdge(a, b)</code> — transient{" "}
                <span className="text-red-300">red dashed</span> (&quot;already
                visited / dead end&quot;), cleared next commit
              </li>
              <li>
                <code>trace.label(id, value)</code> — annotation near a node
              </li>
              <li>
                <code>trace.setVar(name, value)</code> — shows in state panel
              </li>
              <li>
                <code>trace.log(msg)</code> · <code>trace.commit(msg?)</code> —
                snapshot the current state
              </li>
            </ul>
          </div>
          <div className="text-[10px] text-[#8b98bc]">
            Call <code>trace.commit()</code> anywhere you want the visualizer to
            pause. Cap: 5000 frames.
          </div>
        </div>
      </details>
    </div>
  );
}
