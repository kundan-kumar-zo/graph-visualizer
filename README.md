# Graph Visualizer

An interactive graph visualizer + algorithm stepper built with Next.js 15, React 19, TypeScript, Tailwind, and `d3-force`. Paste an edge list to see a force-directed graph, then paste (or pick) a JavaScript algorithm and step through it visually — one frame per `trace.commit()`.

**Live demo:** https://\<your-username\>.github.io/graph-visualizer/ *(update after first deploy)*

## Input formats

Both are accepted; the app auto-detects which one you used:

- **Weighted:** `[[start, end, weight], ...]`
  ```
  [[1,2,2],[1,3,4],[3,4,7]]
  ```
- **Unweighted:** `[[start, end], ...]`
  ```
  [[1,2],[1,3],[2,4]]
  ```

String node labels also work: `[["A","B",3],["B","C",5]]`.

## Graph features

- Force-directed layout; edge length scales with weight when weighted.
- Weight labels on weighted edges only.
- **Directed** toggle adds arrowheads.
- Parallel edges auto-curve; self-loops render as a loop.
- Drag nodes to reposition. Scroll to zoom. Drag empty space to pan.

## Algorithm stepper

Switch to the **Algorithm** tab and paste code that operates on the graph. Every call to `trace.commit()` becomes one "step" in the playback timeline.

- Playback bar has Restart, Step Prev/Next, Play/Pause, Jump-to-End, a scrubber, and a speed slider (0.5×–20×).
- Current node pulses; visited nodes/edges are recoloured cumulatively; "considered" edges flash yellow for a single step.
- Per-node annotations (from `trace.label`) render next to each node — great for BFS depth, Dijkstra distances, component ids, etc.
- Free-form variables (`trace.setVar`) show as chips in the playback bar.
- Cmd/Ctrl + Enter runs the code.

### Algorithm API

Your code has access to two globals: `graph` and `trace`.

```js
// graph
graph.nodes            // string[]
graph.edges            // {source, target, weight}[]
graph.weighted         // boolean
graph.directed         // boolean
graph.adj(id)          // Array<{node, weight}>  (outgoing; both ways if undirected)
graph.hasEdge(a, b)    // boolean
graph.weight(a, b)     // number (Infinity if no edge; 1 if unweighted)

// trace (state-machine style)
trace.enter(id)              // set current node (pulsing)
trace.exit()                 // clear current node
trace.visit(id)              // mark node visited (persistent)
trace.unvisit(id)
trace.markEdge(a, b)         // persistent edge highlight
trace.considerEdge(a, b)     // transient (yellow); cleared after commit
trace.label(id, value)       // annotation drawn near the node
trace.clearLabel(id)
trace.setVar(name, value)    // shown as a chip in the playback bar
trace.clearVar(name)
trace.log(message)           // narrative for the next commit
trace.commit(message?)       // snapshot current state as a frame
```

Cap: **5000 frames** per run.

### Built-in presets

- **BFS** — labels each node with its BFS depth from `graph.nodes[0]`.
- **DFS** — recursive; labels each node with its discovery order.
- **Dijkstra** — labels each node with its shortest distance from `graph.nodes[0]` (needs a weighted graph).
- **Components** — BFS from every unvisited node; labels each node with its component id.

Click a preset to load its code into the editor, then hit **Run ▶**.

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Project layout

```
src/
  app/
    layout.tsx           # Root layout + global styles
    page.tsx             # Home page (mounts GraphVisualizer)
    globals.css
  components/
    GraphVisualizer.tsx  # Tabs, input, options, layout
    GraphCanvas.tsx      # d3-force + SVG; frame-aware styling
    AlgorithmPanel.tsx   # Code editor + presets + API cheat sheet
    PlaybackControls.tsx # Play/pause/step/speed + state chips
  lib/
    parseGraph.ts        # Forgiving edge-list parser
    algorithm.ts         # runAlgorithm + trace/graph helpers
    algorithmExamples.ts # Built-in BFS/DFS/Dijkstra/Components code
```

## Notes on safety

The algorithm runs on the main thread via `new Function`. That's fine for a local dev tool — you're running your own code — but it means an infinite loop that never calls `trace.commit()` can hang the tab. Loops that do commit are protected by the 5000-frame cap.

## Deploying to GitHub Pages

The repo ships with a workflow at `.github/workflows/deploy.yml` that builds a static export and publishes it to GitHub Pages on every push to `main`.

**One-time setup** after pushing to GitHub:

1. Go to **Settings → Pages** on the repo.
2. Under **Build and deployment → Source**, pick **GitHub Actions** (not "Deploy from a branch").
3. Push to `main` (or click **Actions → Deploy to GitHub Pages → Run workflow**).
4. When the workflow finishes, the URL will appear in the action's summary and under **Settings → Pages**. It'll look like `https://<user>.github.io/graph-visualizer/`.

**If you rename the repo**, update `NEXT_PUBLIC_BASE_PATH` in `.github/workflows/deploy.yml` to match — otherwise assets 404. The env var must equal `/<repo-name>`.

The workflow does:
- `npm ci` → `next build` with `output: 'export'` → uploads `out/` as a Pages artifact → `actions/deploy-pages` publishes it.

### Deploying elsewhere

The same static export works on Cloudflare Pages, Netlify, S3, or any static host. For Vercel, you can remove `output: 'export'` from `next.config.ts` to get full Next.js features; Vercel auto-detects and configures the rest.
