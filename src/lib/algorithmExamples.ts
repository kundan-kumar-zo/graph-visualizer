export interface AlgorithmExample {
  id: string;
  label: string;
  hint: string;
  /** Works for both weighted and unweighted graphs. */
  worksWith: "any" | "weighted";
  code: string;
}

const BFS = `// Breadth-First Search from the chosen start node
const start = graph.start;
const visited = new Set();
const queue = [start];

visited.add(start);
trace.visit(start);
trace.label(start, 0);
trace.enter(start);
trace.setVar('queue', queue);
trace.commit(\`Start BFS at \${start}\`);

let depth = new Map([[start, 0]]);

while (queue.length > 0) {
  const u = queue.shift();
  trace.enter(u);
  trace.setVar('queue', queue);
  trace.setVar('current', u);
  trace.commit(\`Dequeue \${u} (depth \${depth.get(u)})\`);

  for (const { node: v } of graph.adj(u)) {
    if (visited.has(v)) {
      // Already in the visited bucket — dead end for BFS
      trace.rejectEdge(u, v);
      trace.commit(\`\${v} already visited — skip\`);
    } else {
      // Fresh discovery — yellow "considering" edge, then commit as visited
      trace.considerEdge(u, v);
      visited.add(v);
      queue.push(v);
      depth.set(v, depth.get(u) + 1);
      trace.visit(v);
      trace.label(v, depth.get(v));
      trace.markEdge(u, v);
      trace.setVar('queue', queue);
      trace.commit(\`Discover \${v} via \${u} (depth \${depth.get(v)})\`);
    }
  }
}

trace.exit();
trace.setVar('queue', queue);
trace.commit('BFS complete — every reachable node visited');
`;

const DFS = `// Depth-First Search (recursive) from the chosen start node
const visited = new Set();
let order = 0;

function dfs(u, parent) {
  visited.add(u);
  order++;
  trace.enter(u);
  trace.visit(u);
  trace.label(u, order);
  trace.commit(\`Visit \${u} (order \${order})\`);

  for (const { node: v } of graph.adj(u)) {
    if (v === parent) continue;
    if (visited.has(v)) {
      trace.rejectEdge(u, v);
      trace.commit(\`\${v} already visited — skip\`);
    } else {
      trace.considerEdge(u, v);
      trace.markEdge(u, v);
      trace.commit(\`Descend \${u} → \${v}\`);
      dfs(v, u);
      trace.enter(u);
      trace.commit(\`Backtrack to \${u}\`);
    }
  }
}

dfs(graph.start, null);
trace.exit();
trace.commit('DFS complete');
`;

const DIJKSTRA = `// Dijkstra's shortest-path from the chosen start node
const start = graph.start;
const dist = new Map();
const done = new Set();

for (const n of graph.nodes) dist.set(n, Infinity);
dist.set(start, 0);

trace.label(start, 0);
trace.enter(start);
trace.commit(\`Start Dijkstra at \${start}\`);

while (done.size < graph.nodes.length) {
  // Pick the unfinished node with smallest tentative distance
  let u = null;
  let best = Infinity;
  for (const n of graph.nodes) {
    if (!done.has(n) && dist.get(n) < best) {
      best = dist.get(n);
      u = n;
    }
  }
  if (u === null) break; // Remaining nodes are unreachable

  done.add(u);
  trace.enter(u);
  trace.visit(u);
  trace.setVar('picked', u + ' (d=' + dist.get(u) + ')');
  trace.commit(\`Pick \${u} — smallest tentative distance \${dist.get(u)}\`);

  for (const { node: v, weight: w } of graph.adj(u)) {
    if (done.has(v)) {
      trace.rejectEdge(u, v);
      trace.commit(\`\${v} already finalised — skip\`);
      continue;
    }
    trace.considerEdge(u, v);
    const alt = dist.get(u) + w;
    if (alt < dist.get(v)) {
      dist.set(v, alt);
      trace.label(v, alt);
      trace.markEdge(u, v);
      trace.commit(\`Relax \${u}→\${v}: dist[\${v}] = \${alt}\`);
    } else {
      trace.rejectEdge(u, v);
      trace.commit(\`No relax \${u}→\${v}: \${alt} ≥ \${dist.get(v)}\`);
    }
  }
}

trace.exit();
trace.commit('Dijkstra complete — labels show shortest distance from start');
`;

const CONNECTED_COMPONENTS = `// Find and label connected components (undirected)
const visited = new Set();
let component = 0;

function bfs(start) {
  component++;
  const queue = [start];
  visited.add(start);
  trace.visit(start);
  trace.label(start, 'C' + component);
  trace.enter(start);
  trace.commit(\`Component \${component}: start at \${start}\`);

  while (queue.length > 0) {
    const u = queue.shift();
    trace.enter(u);
    for (const { node: v } of graph.adj(u)) {
      if (visited.has(v)) {
        trace.rejectEdge(u, v);
        trace.commit(\`\${v} already in component \${component}\`);
      } else {
        trace.considerEdge(u, v);
        visited.add(v);
        queue.push(v);
        trace.visit(v);
        trace.label(v, 'C' + component);
        trace.markEdge(u, v);
        trace.commit(\`Add \${v} to component \${component}\`);
      }
    }
  }
}

for (const n of graph.nodes) {
  if (!visited.has(n)) bfs(n);
}

trace.exit();
trace.setVar('components', component);
trace.commit(\`Found \${component} connected component(s)\`);
`;

export const ALGORITHM_EXAMPLES: AlgorithmExample[] = [
  {
    id: "bfs",
    label: "BFS",
    hint: "Breadth-first with depth labels",
    worksWith: "any",
    code: BFS,
  },
  {
    id: "dfs",
    label: "DFS",
    hint: "Depth-first with visit order",
    worksWith: "any",
    code: DFS,
  },
  {
    id: "dijkstra",
    label: "Dijkstra",
    hint: "Shortest path from node 0",
    worksWith: "weighted",
    code: DIJKSTRA,
  },
  {
    id: "components",
    label: "Components",
    hint: "Label connected components",
    worksWith: "any",
    code: CONNECTED_COMPONENTS,
  },
];

export const DEFAULT_ALGORITHM_CODE = BFS;
