"use client";

import { useEffect, useRef } from "react";
import type { TraceFrame } from "@/lib/algorithm";

interface Props {
  frames: TraceFrame[];
  frameIndex: number;
  onFrameIndexChange: (i: number) => void;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  speed: number; // steps per second
  onSpeedChange: (speed: number) => void;
}

export default function PlaybackControls({
  frames,
  frameIndex,
  onFrameIndexChange,
  playing,
  onPlayingChange,
  speed,
  onSpeedChange,
}: Props) {
  const total = frames.length;
  const frame = frames[frameIndex];
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Autoplay tick
  useEffect(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (!playing || total === 0) return;
    const interval = Math.max(30, Math.round(1000 / speed));
    timerRef.current = setInterval(() => {
      onFrameIndexChange(Math.min(frameIndex + 1, total - 1));
    }, interval);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [playing, speed, frameIndex, total, onFrameIndexChange]);

  // Auto-pause when we hit the end
  useEffect(() => {
    if (playing && total > 0 && frameIndex >= total - 1) {
      onPlayingChange(false);
    }
  }, [playing, frameIndex, total, onPlayingChange]);

  if (total === 0) return null;

  const atStart = frameIndex <= 0;
  const atEnd = frameIndex >= total - 1;

  return (
    <div className="border-b border-[#1f2a44] bg-[#0f1524]/90 px-3 py-2 backdrop-blur">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => {
            onPlayingChange(false);
            onFrameIndexChange(0);
          }}
          className="rounded-md border border-[#26314e] bg-[#111827] px-2 py-1 text-xs font-semibold text-[#c5d0ea] hover:border-[#7c9cff]"
          title="Restart"
        >
          ⏮
        </button>
        <button
          onClick={() => {
            onPlayingChange(false);
            onFrameIndexChange(Math.max(0, frameIndex - 1));
          }}
          disabled={atStart}
          className="rounded-md border border-[#26314e] bg-[#111827] px-2 py-1 text-xs font-semibold text-[#c5d0ea] hover:border-[#7c9cff] disabled:opacity-40"
          title="Step back"
        >
          ◀
        </button>
        <button
          onClick={() => {
            if (atEnd) {
              onFrameIndexChange(0);
              onPlayingChange(true);
            } else {
              onPlayingChange(!playing);
            }
          }}
          className="rounded-md border border-[#7c9cff]/60 bg-[#7c9cff]/20 px-3 py-1 text-xs font-semibold text-[#b6c4ff] hover:border-[#7c9cff] hover:bg-[#7c9cff]/30"
        >
          {playing ? "⏸ Pause" : atEnd ? "↻ Replay" : "▶ Play"}
        </button>
        <button
          onClick={() => {
            onPlayingChange(false);
            onFrameIndexChange(Math.min(total - 1, frameIndex + 1));
          }}
          disabled={atEnd}
          className="rounded-md border border-[#26314e] bg-[#111827] px-2 py-1 text-xs font-semibold text-[#c5d0ea] hover:border-[#7c9cff] disabled:opacity-40"
          title="Step forward"
        >
          ▶
        </button>
        <button
          onClick={() => {
            onPlayingChange(false);
            onFrameIndexChange(total - 1);
          }}
          disabled={atEnd}
          className="rounded-md border border-[#26314e] bg-[#111827] px-2 py-1 text-xs font-semibold text-[#c5d0ea] hover:border-[#7c9cff] disabled:opacity-40"
          title="Jump to end"
        >
          ⏭
        </button>

        <div className="ml-2 flex items-center gap-2 text-xs text-[#a4b1cd]">
          <span className="font-mono tabular-nums">
            {frameIndex + 1} / {total}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2 text-xs text-[#a4b1cd]">
          <label htmlFor="speed" className="text-[10px] uppercase tracking-wider">
            Speed
          </label>
          <input
            id="speed"
            type="range"
            min={0.5}
            max={20}
            step={0.5}
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            className="w-24 accent-[#7c9cff]"
          />
          <span className="w-12 text-right font-mono tabular-nums">{speed.toFixed(1)}×</span>
        </div>
      </div>

      {/* Scrubber */}
      <input
        type="range"
        min={0}
        max={total - 1}
        value={frameIndex}
        onChange={(e) => {
          onPlayingChange(false);
          onFrameIndexChange(Number(e.target.value));
        }}
        className="mt-2 w-full accent-[#7c9cff]"
      />

      {/* Frame message + variables */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        {frame?.message ? (
          <div className="text-xs text-[#e6edf7]">
            <span className="mr-2 text-[10px] uppercase tracking-wider text-[#7c9cff]">
              Step
            </span>
            {frame.message}
          </div>
        ) : null}
        {frame && Object.keys(frame.variables).length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(frame.variables).map(([name, value]) => (
              <span
                key={name}
                className="rounded-md border border-[#26314e] bg-[#111827] px-2 py-0.5 font-mono text-[10px] text-[#c5d0ea]"
                title={value}
              >
                <span className="text-[#7c9cff]">{name}</span>
                <span className="text-[#6b7999]"> = </span>
                <span className="max-w-[220px] truncate align-bottom inline-block">
                  {value}
                </span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
