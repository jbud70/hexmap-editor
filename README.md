# Hexforge

Double-click **index.html** in a current desktop browser. The editor runs offline. Keep the JavaScript and CSS files next to the HTML file. No server, package installation, or build step is needed.

The first session opens **Alder Vale**, a 21 × 15 example. Choose **New** for an empty grid or clear terrain, from 2 × 2 to 80 × 80 hexes. Click the map name to rename it or reload the example.

## Editing

- Select a tile and click or drag to paint. The brush replaces the base tile and preserves overlays and labels.
- Select **Overlays** to add roads, rail, trails, rivers, streams, forests, and ridges independently of the base. Click to stamp a single piece. Drag through adjacent hexes to choose bends and rotations automatically. Hold Shift while dragging to repeat a specific piece.
- Each hex can hold one overlay per feature type. A new piece of the same type replaces the earlier one. Use the supplied bridge or junction base tile for those special crossings. Only forests and ridges have end caps in this set. Other routes continue to the opposite edge of their first and last hexes.
- Right-click to remove a label, then the top overlay, then the base, one layer per click. The eraser also works while dragging.
- The fill tool paints the connected region sharing a base tile ID, regardless of rotation. The eyedropper samples the uppermost artwork including its rotation.
- Click a hex with the label tool to add or edit text. Clear the text to remove it.
- Use the menu beside **Grid** to show coordinates, labels, or the compass. Coordinates start at 0 in the upper left. Odd columns sit half a hex lower.

| Action | Shortcut |
| --- | --- |
| Brush, eraser, fill, eyedropper | B, E, F, I |
| Rotate the brush clockwise or counterclockwise | R or Shift+R |
| Rotate placed artwork in 60° steps | T then click, Shift+click to reverse |
| Label | L |
| Pan | H or hold Space and drag, or middle-drag |
| Zoom | Wheel or + and − |
| Fit the entire map, reset zoom | 1, 0 |
| Toggle grid, toggle library | G, [ |
| Search the current library tab | / |
| Undo, redo | Ctrl+Z, Ctrl+Y |
| Open, save | Ctrl+O, Ctrl+S |
| Show shortcuts | ? |

## Files

The browser keeps one local autosave when local storage is available. **Save** downloads an editable JSON file. Save a copy before replacing a map or moving the editor to another location or browser. **Open** loads a saved JSON file. **Export** downloads a PNG of the full map at the chosen resolution with optional grid and labels. Empty hexes are transparent.

The JSON contains the map name, dimensions and row-major cells. Each cell has a base tile or null, an array of overlays, and a label. Each artwork entry has an asset ID and a clockwise rotation from 0 to 5 in 60° steps.

## Development

The supplied artwork is unchanged in `assets/`. Run `node pack.cjs` from this directory after changing SVGs or edge metadata. This regenerates `art.js`, which embeds the artwork so local-file PNG export works offline. If adding new tiles, also update the library groups in `editor.js`. Run `node test.cjs` to check map loading, hex geometry, the overlay orientations, and the example map's edge connections.

