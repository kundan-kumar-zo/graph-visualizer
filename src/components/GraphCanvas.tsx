"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  forceCenter,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { select, type Selection } from "d3-selection";
import { drag as d3drag, type D3DragEvent } from "d3-drag";
import { zoom as d3zoom, zoomIdentity, type D3ZoomEvent } from "d3-zoom";
import type { ParsedGraph } from "@/lib/parseGraph";
import type { TraceFrame } from "@/lib/algorithm";

interface Props {
  graph: ParsedGraph;
  directed: boolean;
  width: number;
  height: number;
  frame?: TraceFrame | null;
  /** Node id chosen in the Algorithm panel as the start of traversal. */
  startNode?: string | null;
}

// How far to pull the endpoint back from the target-node center so the
// arrow head sits on the circle's edge instead of vanishing under the
// filled node. A little extra gap for directed graphs (to clear the
// arrow head itself); tiny gap for undirected (cosmetic).
const ARROW_GAP = 6;

interface Node extends SimulationNodeDatum {
  id: string;
}
interface Link extends SimulationLinkDatum<Node> {
  source: string | Node;
  target: string | Node;
  weight?: number;
  parallelIndex: number;
  parallelCount: number;
  reversed: boolean;
  loop: boolean;
}

const NODE_RADIUS = 22;

// Palette
const COLOR = {
  nodeFill: "#1a2544",
  nodeStroke: "#7c9cff",
  nodeText: "#e6edf7",
  nodeVisitedFill: "#233761",
  nodeVisitedStroke: "#a3b8ff",
  nodeCurrentFill: "#5eead4",
  nodeCurrentStroke: "#a7f3d0",
  nodeCurrentText: "#0b0f1a",
  nodeStartStroke: "#facc15",
  edge: "#5b6a94",
  edgeVisited: "#7c9cff",
  edgeHighlight: "#facc15",
  edgeReject: "#ff6b6b",
  arrow: "#7c9cff",
  arrowVisited: "#a3b8ff",
  arrowHighlight: "#facc15",
  arrowReject: "#ff6b6b",
  labelBg: "#0b0f1a",
  labelBorder: "#26314e",
  labelText: "#e6edf7",
  annotationBg: "#1a2544",
  annotationBorder: "#5eead4",
  annotationText: "#5eead4",
};

export default function GraphCanvas({
  graph,
  directed,
  width,
  height,
  frame,
  startNode,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const simRef = useRef<Simulation<Node, Link> | null>(null);
  const nodeSelRef = useRef<Selection<SVGGElement, Node, SVGGElement, unknown> | null>(null);
  const linkSelRef = useRef<Selection<SVGPathElement, Link, SVGGElement, unknown> | null>(null);
  const annotationSelRef =
    useRef<Selection<SVGGElement, Node, SVGGElement, unknown> | null>(null);
  const directedRef = useRef<boolean>(directed);

  // Build stable node/link datums per graph change.
  const { nodes, links } = useMemo(() => {
    const nodeMap = new Map<string, Node>();
    for (const id of graph.nodes) nodeMap.set(id, { id });

    const pairBuckets = new Map<string, Link[]>();
    const allLinks: Link[] = graph.edges.map((e) => {
      const isLoop = e.source === e.target;
      const key = isLoop ? `loop::${e.source}` : [e.source, e.target].sort().join("::");
      const [a, b] = [e.source, e.target].sort();
      const reversed = !isLoop && e.source === b && e.target === a;
      const link: Link = {
        source: e.source,
        target: e.target,
        weight: e.weight,
        parallelIndex: 0,
        parallelCount: 1,
        reversed,
        loop: isLoop,
      };
      const bucket = pairBuckets.get(key) ?? [];
      bucket.push(link);
      pairBuckets.set(key, bucket);
      return link;
    });
    for (const bucket of pairBuckets.values()) {
      bucket.forEach((link, i) => {
        link.parallelIndex = i;
        link.parallelCount = bucket.length;
      });
    }
    return { nodes: Array.from(nodeMap.values()), links: allLinks };
  }, [graph]);

  // ---------- Effect A: build simulation, run once per graph/directed/size change ----------
  useEffect(() => {
    if (!svgRef.current) return;
    directedRef.current = directed;

    const svg = select(svgRef.current);
    svg.selectAll("*").remove();

    const defs = svg.append("defs");
    // Multiple arrow markers so we can color arrowheads differently per state
    const arrowSpecs: Array<{ id: string; color: string }> = [
      { id: "arrow", color: COLOR.arrow },
      { id: "arrow-visited", color: COLOR.arrowVisited },
      { id: "arrow-highlight", color: COLOR.arrowHighlight },
      { id: "arrow-reject", color: COLOR.arrowReject },
    ];
    for (const spec of arrowSpecs) {
      defs
        .append("marker")
        .attr("id", spec.id)
        .attr("viewBox", "0 -5 10 10")
        .attr("refX", 8)
        .attr("refY", 0)
        .attr("markerWidth", 8)
        .attr("markerHeight", 8)
        .attr("orient", "auto")
        // Draw arrows at absolute pixel size, not multiplied by stroke width,
        // so the head stays visible regardless of edge state (thin default
        // vs. thicker visited/highlight edges).
        .attr("markerUnits", "userSpaceOnUse")
        .append("path")
        .attr("d", "M0,-5L10,0L0,5")
        .attr("fill", spec.color);
    }

    const rootG = svg.append("g").attr("class", "root");
    const linkG = rootG.append("g").attr("class", "links");
    const linkLabelG = rootG.append("g").attr("class", "link-labels");
    const nodeG = rootG.append("g").attr("class", "nodes");
    const annotationG = rootG.append("g").attr("class", "annotations");

    const weightVals = graph.weighted
      ? links.map((l) => l.weight ?? 0).filter((w) => Number.isFinite(w))
      : [];
    const minW = weightVals.length ? Math.min(...weightVals) : 1;
    const maxW = weightVals.length ? Math.max(...weightVals) : 1;
    const distanceFor = (l: Link): number => {
      if (!graph.weighted || l.weight === undefined) return 110;
      if (minW === maxW) return 130;
      const t = (l.weight - minW) / (maxW - minW);
      return 70 + t * 160;
    };

    const sim = forceSimulation<Node>(nodes)
      .force(
        "link",
        forceLink<Node, Link>(links)
          .id((d) => d.id)
          .distance(distanceFor)
          .strength(0.9),
      )
      .force("charge", forceManyBody().strength(-380))
      .force("center", forceCenter(width / 2, height / 2))
      .force("x", forceX(width / 2).strength(0.04))
      .force("y", forceY(height / 2).strength(0.04));

    simRef.current = sim;

    // ---- Links ----
    // Set default styling (including marker-end for directed graphs) here so
    // arrows are visible as soon as the DOM is created — even if the
    // frame-styling effect below doesn't run because there's no active
    // algorithm. The frame effect will overwrite these for visited /
    // highlighted / rejected states.
    const linkSel = linkG
      .selectAll<SVGPathElement, Link>("path")
      .data(links)
      .enter()
      .append("path")
      .attr("fill", "none")
      .attr("stroke", COLOR.edge)
      .attr("stroke-opacity", 0.75)
      .attr("stroke-width", 1.75)
      .attr("marker-end", directed ? "url(#arrow)" : null);
    linkSelRef.current = linkSel;

    // ---- Weight labels (only for weighted graphs) ----
    const linkLabelBg = linkLabelG
      .selectAll<SVGRectElement, Link>("rect")
      .data(graph.weighted ? links : [])
      .enter()
      .append("rect")
      .attr("rx", 4)
      .attr("ry", 4)
      .attr("fill", COLOR.labelBg)
      .attr("stroke", COLOR.labelBorder)
      .attr("stroke-width", 1);

    const linkLabelText = linkLabelG
      .selectAll<SVGTextElement, Link>("text")
      .data(graph.weighted ? links : [])
      .enter()
      .append("text")
      .attr("fill", COLOR.labelText)
      .attr("font-size", 11)
      .attr("font-weight", 600)
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "middle")
      .attr("pointer-events", "none")
      .text((d) => (d.weight !== undefined ? String(d.weight) : ""));

    // ---- Nodes ----
    const nodeSel = nodeG
      .selectAll<SVGGElement, Node>("g")
      .data(nodes)
      .enter()
      .append("g")
      .attr("class", "graph-node");
    nodeSelRef.current = nodeSel;

    nodeSel
      .append("circle")
      .attr("class", "graph-node-circle")
      .attr("r", NODE_RADIUS)
      .attr("fill", COLOR.nodeFill)
      .attr("stroke", COLOR.nodeStroke)
      .attr("stroke-width", 2);

    // Optional pulsing ring for the "current" node (shown/hidden per frame)
    nodeSel
      .append("circle")
      .attr("class", "graph-node-pulse")
      .attr("r", NODE_RADIUS + 4)
      .attr("fill", "none")
      .attr("stroke", COLOR.nodeCurrentStroke)
      .attr("stroke-width", 2)
      .attr("opacity", 0);

    // Static "start node" indicator — shown when no algorithm is running so
    // the user can see which node the next Run will start from.
    nodeSel
      .append("circle")
      .attr("class", "graph-node-start")
      .attr("r", NODE_RADIUS + 5)
      .attr("fill", "none")
      .attr("stroke", COLOR.nodeStartStroke)
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "3 3")
      .attr("opacity", 0);

    nodeSel
      .append("text")
      .attr("class", "graph-node-text")
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "central")
      .attr("fill", COLOR.nodeText)
      .attr("font-size", 13)
      .attr("font-weight", 700)
      .attr("pointer-events", "none")
      .text((d) => d.id);

    // ---- Node annotations (from trace.label) ----
    const annotationSel = annotationG
      .selectAll<SVGGElement, Node>("g")
      .data(nodes)
      .enter()
      .append("g")
      .attr("class", "graph-annotation")
      .attr("opacity", 0);
    annotationSel
      .append("rect")
      .attr("class", "graph-annotation-bg")
      .attr("rx", 3)
      .attr("ry", 3)
      .attr("fill", COLOR.annotationBg)
      .attr("stroke", COLOR.annotationBorder)
      .attr("stroke-width", 1);
    annotationSel
      .append("text")
      .attr("class", "graph-annotation-text")
      .attr("fill", COLOR.annotationText)
      .attr("font-size", 10)
      .attr("font-weight", 700)
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "middle")
      .attr("pointer-events", "none");
    annotationSelRef.current = annotationSel;

    // ---- Drag ----
    const dragBehavior = d3drag<SVGGElement, Node>()
      .on("start", (event: D3DragEvent<SVGGElement, Node, Node>, d) => {
        if (!event.active) sim.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on("drag", (event: D3DragEvent<SVGGElement, Node, Node>, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on("end", (event: D3DragEvent<SVGGElement, Node, Node>, d) => {
        if (!event.active) sim.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });
    nodeSel.call(dragBehavior);

    // ---- Zoom/pan ----
    const zoomBehavior = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 4])
      .on("zoom", (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        rootG.attr("transform", event.transform.toString());
      });
    svg.call(zoomBehavior);
    svg.call(zoomBehavior.transform, zoomIdentity);

    // ---- Tick ----
    sim.on("tick", () => {
      linkSel.attr("d", (d) => linkPath(d, directed));

      if (graph.weighted) {
        linkLabelText
          .attr("x", (d) => labelPos(d).x)
          .attr("y", (d) => labelPos(d).y);
        linkLabelBg.each(function (d) {
          const rect = select(this);
          const text = linkLabelText.filter((t) => t === d).node();
          if (!text) return;
          const bbox = text.getBBox();
          const padX = 5;
          const padY = 2;
          rect
            .attr("x", bbox.x - padX)
            .attr("y", bbox.y - padY)
            .attr("width", bbox.width + padX * 2)
            .attr("height", bbox.height + padY * 2);
        });
      }

      nodeSel.attr("transform", (d) => `translate(${d.x ?? 0}, ${d.y ?? 0})`);
      annotationSel.attr(
        "transform",
        (d) => `translate(${(d.x ?? 0) + NODE_RADIUS + 8}, ${(d.y ?? 0) - NODE_RADIUS - 4})`,
      );
    });

    return () => {
      sim.stop();
      simRef.current = null;
      nodeSelRef.current = null;
      linkSelRef.current = null;
      annotationSelRef.current = null;
    };
  }, [nodes, links, graph.weighted, directed, width, height]);

  // ---------- Effect B: apply frame styling (runs on every frame change) ----------
  useEffect(() => {
    const nodeSel = nodeSelRef.current;
    const linkSel = linkSelRef.current;
    const annotationSel = annotationSelRef.current;
    if (!nodeSel || !linkSel || !annotationSel) return;

    const visitedNodes = new Set(frame?.visitedNodes ?? []);
    const current = frame?.currentNode ?? null;
    const visitedEdges = frame?.visitedEdges ?? [];
    const highlightedEdges = frame?.highlightedEdges ?? [];
    const rejectedEdges = frame?.rejectedEdges ?? [];
    const nodeLabels = frame?.nodeLabels ?? {};
    const dir = directedRef.current;

    // Node colors
    nodeSel
      .select<SVGCircleElement>("circle.graph-node-circle")
      .attr("fill", (d) =>
        d.id === current
          ? COLOR.nodeCurrentFill
          : visitedNodes.has(d.id)
            ? COLOR.nodeVisitedFill
            : COLOR.nodeFill,
      )
      .attr("stroke", (d) =>
        d.id === current
          ? COLOR.nodeCurrentStroke
          : visitedNodes.has(d.id)
            ? COLOR.nodeVisitedStroke
            : COLOR.nodeStroke,
      );

    nodeSel
      .select<SVGTextElement>("text.graph-node-text")
      .attr("fill", (d) => (d.id === current ? COLOR.nodeCurrentText : COLOR.nodeText));

    // Pulsing ring
    nodeSel
      .select<SVGCircleElement>("circle.graph-node-pulse")
      .attr("opacity", (d) => (d.id === current ? 1 : 0))
      .attr("class", (d) =>
        d.id === current ? "graph-node-pulse graph-node-pulse--active" : "graph-node-pulse",
      );

    // Start-node ring: visible only when no algorithm frame is active
    // (i.e. before the first Run or after Clear).
    const showStart = !frame && startNode;
    nodeSel
      .select<SVGCircleElement>("circle.graph-node-start")
      .attr("opacity", (d) => (showStart && d.id === startNode ? 1 : 0));

    // Edges — compute state once per link, then apply all attrs.
    const edgeStateCache = new Map<Link, EdgeVisualState>();
    const stateFor = (d: Link): EdgeVisualState => {
      let s = edgeStateCache.get(d);
      if (!s) {
        s = edgeState(d, visitedEdges, highlightedEdges, rejectedEdges, dir);
        edgeStateCache.set(d, s);
      }
      return s;
    };
    linkSel
      .attr("stroke", (d) => stateFor(d).stroke)
      .attr("stroke-width", (d) => stateFor(d).width)
      .attr("stroke-opacity", (d) => stateFor(d).opacity)
      .attr("stroke-dasharray", (d) => stateFor(d).dash)
      .attr("marker-end", (d) => (dir ? `url(#${stateFor(d).arrow})` : null));

    // Node annotations
    annotationSel.each(function (d) {
      const group = select(this);
      const raw = nodeLabels[d.id];
      const text = group.select<SVGTextElement>("text");
      const bg = group.select<SVGRectElement>("rect");
      if (raw === undefined || raw === null) {
        group.attr("opacity", 0);
        return;
      }
      const value = String(raw);
      text.text(value).attr("x", 0).attr("y", 0);
      const bbox = text.node()?.getBBox();
      if (bbox) {
        const padX = 4;
        const padY = 2;
        bg
          .attr("x", bbox.x - padX)
          .attr("y", bbox.y - padY)
          .attr("width", bbox.width + padX * 2)
          .attr("height", bbox.height + padY * 2);
      }
      group.attr("opacity", 1);
    });
  }, [frame, startNode]);

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      className="graph-svg"
      viewBox={`0 0 ${width} ${height}`}
    />
  );
}

interface EdgeVisualState {
  stroke: string;
  width: number;
  opacity: number;
  arrow: string;
  /** Dash pattern; null removes the attribute (solid line). */
  dash: string | null;
}

function edgeState(
  link: Link,
  visited: Array<[string, string]>,
  highlighted: Array<[string, string]>,
  rejected: Array<[string, string]>,
  directed: boolean,
): EdgeVisualState {
  const s = (link.source as Node).id;
  const t = (link.target as Node).id;
  const matches = (pairs: Array<[string, string]>): boolean =>
    pairs.some(([a, b]) => {
      if (a === s && b === t) return true;
      if (!directed && a === t && b === s) return true;
      return false;
    });

  // Reject takes precedence over consider so a single edge that was first
  // considered then rejected in the same step renders as rejected.
  if (matches(rejected)) {
    return {
      stroke: COLOR.edgeReject,
      width: 3,
      opacity: 1,
      arrow: "arrow-reject",
      dash: "6 4",
    };
  }
  if (matches(highlighted)) {
    return {
      stroke: COLOR.edgeHighlight,
      width: 3,
      opacity: 1,
      arrow: "arrow-highlight",
      dash: null,
    };
  }
  if (matches(visited)) {
    return {
      stroke: COLOR.edgeVisited,
      width: 2.5,
      opacity: 1,
      arrow: "arrow-visited",
      dash: null,
    };
  }
  return {
    stroke: COLOR.edge,
    width: 1.75,
    opacity: 0.7,
    arrow: "arrow",
    dash: null,
  };
}

function linkPath(d: Link, directed: boolean): string {
  const source = d.source as Node;
  const target = d.target as Node;
  const sx = source.x ?? 0;
  const sy = source.y ?? 0;
  const tx = target.x ?? 0;
  const ty = target.y ?? 0;

  if (d.loop) {
    const r = 28;
    const x1 = sx - 8;
    const y1 = sy - NODE_RADIUS;
    const x2 = sx + 8;
    const y2 = sy - NODE_RADIUS;
    return `M ${x1} ${y1} C ${sx - r} ${sy - r * 2.2}, ${sx + r} ${sy - r * 2.2}, ${x2} ${y2}`;
  }

  // Pull the target endpoint back so the arrow head sits on the circle's
  // edge (or in the undirected case, so the line just doesn't disappear
  // under the node fill).
  const pullback = NODE_RADIUS + (directed ? ARROW_GAP : 0);

  if (d.parallelCount <= 1) {
    const { x: ex, y: ey } = shortenAlong(sx, sy, tx, ty, pullback);
    return `M ${sx} ${sy} L ${ex} ${ey}`;
  }

  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const step = 22;
  const centered = d.parallelIndex - (d.parallelCount - 1) / 2;
  let offset = centered * step;
  if (d.reversed) offset = -offset;
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const nx = -dy / dist;
  const ny = dx / dist;
  const cx = mx + nx * offset;
  const cy = my + ny * offset;
  // Tangent of a quadratic curve at t=1 points from the control point to
  // the endpoint. Shortening along that direction keeps the arrow tip
  // aligned with the curve.
  const { x: ex, y: ey } = shortenAlong(cx, cy, tx, ty, pullback);
  return `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;
}

/**
 * Return a new endpoint moved from `(endX, endY)` back toward `(refX, refY)`
 * by `pullback` pixels. If the two points are too close, returns the
 * original endpoint unchanged.
 */
function shortenAlong(
  refX: number,
  refY: number,
  endX: number,
  endY: number,
  pullback: number,
): { x: number; y: number } {
  const dx = endX - refX;
  const dy = endY - refY;
  const dist = Math.hypot(dx, dy);
  if (dist <= pullback + 1) return { x: endX, y: endY };
  const t = (dist - pullback) / dist;
  return { x: refX + dx * t, y: refY + dy * t };
}

function labelPos(d: Link): { x: number; y: number } {
  const source = d.source as Node;
  const target = d.target as Node;
  const sx = source.x ?? 0;
  const sy = source.y ?? 0;
  const tx = target.x ?? 0;
  const ty = target.y ?? 0;
  if (d.loop) return { x: sx, y: sy - NODE_RADIUS - 34 };
  if (d.parallelCount <= 1) return { x: (sx + tx) / 2, y: (sy + ty) / 2 };
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const step = 22;
  const centered = d.parallelIndex - (d.parallelCount - 1) / 2;
  let offset = centered * step;
  if (d.reversed) offset = -offset;
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const nx = -dy / dist;
  const ny = dx / dist;
  return { x: mx + (nx * offset) / 2, y: my + (ny * offset) / 2 };
}
