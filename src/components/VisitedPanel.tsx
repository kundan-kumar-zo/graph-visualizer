"use client";

import { useMemo, useState } from "react";
import type { TraceFrame } from "@/lib/algorithm";

interface Props {
  frame: TraceFrame | null;
}

export default function VisitedPanel({ frame }: Props) {
  const [collapsed, setCollapsed] = useState(false);

  const visited = frame?.visitedNodes ?? [];
  const currentNode = frame?.currentNode ?? null;

  // Any node that's the target of a rejected edge is "re-encountered" this step
  const rejectedTargets = useMemo(() => {
    const set = new Set<string>();
    for (const [, target] of frame?.rejectedEdges ?? []) {
      set.add(target);
    }
    return set;
  }, [frame]);

  if (!frame || visited.length === 0) return null;

  return (
    <div
      className="pointer-events-auto absolute right-3 top-3 z-10 flex max-w-[240px] flex-col rounded-lg border border-[#1f2a44] bg-[#0f1524]/95 shadow-xl backdrop-blur"
      style={{ maxHeight: "min(360px, calc(100% - 24px))" }}
    >
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="flex items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7c9cff]">
            Visited
          </span>
          <span className="rounded-full bg-[#7c9cff]/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#b6c4ff]">
            {visited.length}
          </span>
        </div>
        <span className="text-[10px] text-[#8b98bc]">{collapsed ? "▸" : "▾"}</span>
      </button>

      {!collapsed ? (
        <div className="scroll overflow-y-auto px-3 pb-3">
          <div className="flex flex-wrap gap-1.5">
            {visited.map((id, i) => {
              const isLast = i === visited.length - 1;
              const isRejected = rejectedTargets.has(id);
              const isCurrent = id === currentNode;
              return (
                <span
                  key={`${id}-${i}`}
                  className={pillClass({ isCurrent, isLast, isRejected })}
                  title={
                    isRejected
                      ? `${id} — re-encountered this step`
                      : isCurrent
                        ? `${id} — current`
                        : isLast
                          ? `${id} — most recently visited`
                          : id
                  }
                >
                  {id}
                </span>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function pillClass({
  isCurrent,
  isLast,
  isRejected,
}: {
  isCurrent: boolean;
  isLast: boolean;
  isRejected: boolean;
}): string {
  const base =
    "inline-flex min-w-[26px] items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold transition-colors";
  if (isRejected) {
    return `${base} border-[#ff6b6b] bg-[#ff6b6b]/15 text-[#ffb4b4] visited-pill-reject`;
  }
  if (isCurrent) {
    return `${base} border-[#5eead4] bg-[#5eead4]/15 text-[#5eead4]`;
  }
  if (isLast) {
    return `${base} border-[#7c9cff] bg-[#7c9cff]/15 text-[#b6c4ff]`;
  }
  return `${base} border-[#26314e] bg-[#111827] text-[#a4b1cd]`;
}
