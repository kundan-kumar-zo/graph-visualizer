# Graph Visualizer

An interactive graph visualizer + algorithm stepper built with Next.js 15, React 19, TypeScript, Tailwind, and `d3-force`. Paste an edge list to see a force-directed graph, then paste (or pick) a JavaScript algorithm and step through it visually — one frame per `trace.commit()`.

**Live demo:** *(add your Vercel URL after first deploy)*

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

## Deployment

The project supports two deploy modes via environment variables:

| Mode | When to use | Env vars |
|---|---|---|
| **Default** (full Next.js) | Vercel, Cloudflare Pages, Netlify, local dev | *(none)* |
| **Static export** | GitHub Pages, S3, any static host | `STATIC_EXPORT=true`, `NEXT_PUBLIC_BASE_PATH=/<repo>` |

The config in `next.config.ts` picks the mode automatically based on `STATIC_EXPORT`.

### Deploy to Vercel (recommended — supports private repos on free tier)

1. Go to https://vercel.com/signup and sign in with GitHub.
2. **Add New → Project**, import this repo, click **Deploy**.
3. That's it. Vercel auto-detects Next.js and gives you a `<project>.vercel.app` URL. Every subsequent `git push` deploys automatically.

No environment variables required. The `next.config.ts` gracefully skips the static-export path when `STATIC_EXPORT` isn't set.

### Deploy to GitHub Pages (public repos only on the free plan)

The repo ships with `.github/workflows/deploy.yml`. On push to `main` it runs `next build` with `STATIC_EXPORT=true` and publishes `out/` via GitHub Pages.

**One-time setup:**

1. Make sure the repo is **public** (Pages doesn't work on private repos unless you have GitHub Pro).
2. **Settings → Pages → Build and deployment → Source** → pick **GitHub Actions**.
3. Push to `main` (or **Actions → Deploy to GitHub Pages → Run workflow**).
4. When the workflow finishes, the URL appears under Settings → Pages: `https://<user>.github.io/<repo>/`.

**If you rename the repo**, update `NEXT_PUBLIC_BASE_PATH` in `.github/workflows/deploy.yml` to match — otherwise all asset URLs 404.

### Deploy to Cloudflare Pages / Netlify

Same flow as Vercel — sign in with GitHub, connect the repo, deploy. No env vars needed; both handle a normal Next.js build out of the box.
