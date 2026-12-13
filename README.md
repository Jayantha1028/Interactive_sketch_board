# SketchSheet Pro

**Private, local-first vector-stroke drawing studio for professional artists** — designed for canvas-like fluency, effortless non-destructive corrections, and strict Intellectual Property (IP) protection without cloud uploads or AI telemetry.

Built with **Expo (SDK 58)**, **React Native**, **Expo Router**, **React Native SVG**, and **WebCrypto / Expo Crypto**.

---

## 🔒 IP Protection & Zero-Cloud Architecture

- **100% Air-Gapped Execution**: Zero external network requests, zero AI APIs, zero analytics or cloud sync. Every brush stroke, reference overlay, vault entry, and export stays strictly on your device.
- **AES-256-GCM Encrypted Local Vault + Auto-Lock**: Optional passphrase lock derives a 256-bit key locally via PBKDF2-SHA256 (`50,000` iterations + random 128-bit salt) and encrypts artworks and previews at rest, with configurable inactivity auto-lock (`Off`, `5m`, `15m`, `30m`) and instant lock (`Cmd/Ctrl+Shift+L`).
- **SHA-256 Proof-of-Creation Ledger**: Deterministic canonical geometry hashing builds an immutable local hash chain (`genesisHash` → checkpoint chain) exportable as a `.provenance.json` certificate and verifiable offline.
- **Anti-Scraper & Clean Local Exports**:
  - **Clean PNG (`1x`/`2x`/`3x`)**: Optional transparent background, stripped EXIF/metadata, optional **Anti-Scraper Pixel Micro-Shield** (deterministic seeded RGB micro-perturbation), and optional **Client-Proof Diagonal Watermark**.
  - **Vector SVG**: Layer-grouped W3C SVG (metadata stripped by default).
  - **Encrypted `.sketchvault`**: Passphrase-protected standalone project archives.

---

## ✏️ Canvas & "Easily Correctable" Studio Tools

- **Expressive & Technical Brushes**:
  - **Brush**: Variable-width calligraphy/ink outline supporting hardware stylus pressure (`pointerType === 'pen'`) or velocity modulation + toggleable end tapering.
  - **Pen / Graphite Pencil / Marker**: Smooth Bezier paths with dual-pass textured graphite **Pencil**, configurable **StreamLine Smoothing** (`0–100%`), live brush diameter reticle, and **Auto-Snap Shapes**.
  - **Shape & Bucket Fill (`L` / `G`)**: Line, Rectangle, and Ellipse primitives (`Shift` constrains; toggle `Fill`) plus **Vector Bucket Fill** for any closed shape or loop.
- **Precision Correction Suite**:
  - **Split-Segment Vector Eraser**: Slices away only the touched portion of any vector stroke while preserving the remaining segments as fully editable vectors (or toggle **Whole Stroke**).
  - **Box & Freehand Lasso Selection (`V`)**: Tap strokes, drag a selection box, or circle clusters with **Lasso** to **Move**, **Scale**, **Rotate**, **Flip H/V**, **Recolor**, **Fill/Unfill**, **Resize Width**, **Duplicate**, **Close Loops**, or **Move Layers**.
  - **One-Tap Geometry Cleanup**: Floating Selection Bar with **Smooth**, **Straighten**, and **Snap Shape**.
  - **Node Warp Editing (`A`)**: Select any stroke and drag spline anchor handles with configurable influence radius (**Pinpoint** / **Balanced** / **Wide**) to bend curves without redrawing.
  - **Labeled History Timeline & Touch Gestures**: Up to 120 labeled Undo/Redo steps (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`, `2-Finger Tap` Undo, `3-Finger Tap` Redo) with 1-tap rollback to any edit step.
- **Artist Ergonomics, Templates & Copy/Paste**:
  - **8 Parametric Drawing Templates**: `1-Point Perspective`, `2-Point Architecture`, `Loomis Head Guide`, `Figure 8-Head Pose`, `Storyboard 6-Panel`, `Comic Page Layout`, `Mobile UI Wireframe`, and `Isometric 30° Cube` — insertable as a locked trace guide layer, editable vector strokes, or a fresh starter sheet.
  - **Copy, Cut & Paste Options**: `Copy` (`Cmd/Ctrl+C`), `Cut` (`Cmd/Ctrl+X`), `Paste` (`Cmd/Ctrl+V` + 1-tap `Paste (N)` chip in Quick HUD), `Paste in Place` (`Cmd/Ctrl+Shift+V`), and `Duplicate` (`Cmd/Ctrl+D`) across layers and projects.
  - **Quick Studio HUD**: Fast steppers for active tool size/opacity, tool sub-modes, **Flip View** (horizontal mirror check without mutating strokes), `Fit`, and `History`.
  - **Local Reference Image Overlay**: Load any local photo as a tracing/reference overlay (`Guides` panel) with opacity & flip controls — strictly never included in exports.
  - **Surfaces, Grids & Symmetry**: Obsidian Studio, Archival Bristol, Warm Cotton, and Draft Blueprint; Dot, Square, Draft, and Rule-of-Thirds grids; Snap-to-Grid; and live **Vertical / Horizontal / 4-Way Symmetry Mirrors**.

---

## 🚀 Commands

```bash
# Start Expo dev server (Web / iOS / Android)
npm start
npm run web
npm run ios
npm run android

# Verify TypeScript, ESLint, and unit tests
npm run typecheck
npm run lint
npm test
```

## 📁 Project Structure

```text
src/
├── app/
│   ├── _layout.tsx        # Root Expo Router stack & StudioProvider
│   ├── index.tsx          # Main drawing studio workspace & shortcuts
│   ├── vault.tsx          # Local AES-256-GCM project vault, auto-lock & presets
│   └── provenance.tsx     # IP proof-of-creation ledger, verifier & shielded exports
├── components/
│   ├── StudioCanvas.tsx   # Interactive multi-layer vector canvas, lasso & transform handles
│   ├── QuickStudioHud.tsx # Contextual tool sub-bar, Flip View, Fit & History button
│   ├── HistoryPopover.tsx # Labeled edit history timeline with 1-tap rollback
│   ├── TemplatesModal.tsx # Parametric drawing templates picker & previews
│   ├── ShortcutsModal.tsx # Keyboard shortcuts & touch gestures guide
│   ├── TopBar.tsx         # Responsive header, Undo/Redo, zoom & route actions
│   ├── ToolRail.tsx       # Drawing, Fill & correction tool rail
│   ├── ToolPropertiesPanel.tsx
│   ├── SelectionBar.tsx   # Contextual floating correction bar
│   ├── LayersPanel.tsx
│   ├── HsvColorPicker.tsx
│   ├── StudioSlider.tsx
│   └── VaultLockGate.tsx
├── constants/
│   └── studioTheme.ts
├── context/
│   └── StudioContext.tsx
├── data/
│   └── artistTemplates.ts # 8 parametric local vector artist templates
├── engine/
│   ├── geometry.ts        # Smoothing, shape snap, lasso, node warp, hit-testing & stroke splitting
│   ├── brushPath.ts       # Variable-width brush outlines, graphite pencil & fill render data
│   ├── antiScrape.ts      # Deterministic RGB micro-perturbation export shield
│   ├── colorUtils.ts
│   └── svgExport.ts
├── services/
│   ├── cryptoEngine.ts    # AES-256-GCM, PBKDF2-SHA256 & SHA-256 (WebCrypto/ExpoCrypto + fallback)
│   ├── provenanceService.ts
│   ├── vaultStorage.ts
│   └── exportService.ts
└── types/
    └── studio.ts
```

## 📄 License

MIT License.
