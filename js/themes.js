// =============================================================================
// PseudoIDE themes
// -----------------------------------------------------------------------------
// Each theme colours the whole IDE (panels, buttons, console) and the code
// editor's syntax highlighting. app.js turns these palettes into CSS variables
// and a matching Monaco editor theme.
//   ui:     page and panel colours
//   syntax: keyword, io (INPUT/OUTPUT), op (AND/OR/NOT, MOD, DIV), ty (types),
//           fn (built-ins), num, str, com (comments), as (←), id, delim
// =============================================================================
(function () {
  const THEMES = [
    {
      id: "midnight", name: "Midnight", mode: "dark", tag: "The classic",
      ui: { bg: "#07090e", panel: "#0d1118", panel2: "#10151e", head: "#0f141c", line: "#1b2230", line2: "#263044",
        text: "#e7eaf2", text2: "#aab2c5", muted: "#6b7489", accent: "#8b7bff", accent2: "#22d3ee", onAccent: "#ffffff",
        ok: "#34d399", err: "#ff6b81", warn: "#fbbf24", consoleIn: "#7dd3fc", lineHi: "#151b26", sel: "#3b3f7a88" },
      syntax: { kw: "#c792ea", io: "#82aaff", op: "#89ddff", ty: "#ffcb6b", fn: "#82aaff", num: "#f78c6c", str: "#c3e88d", com: "#5f6b82", as: "#ff5c8a", id: "#e7eaf2", delim: "#8b93a7" },
    },
    {
      id: "daylight", name: "Daylight", mode: "light", tag: "Clean and bright",
      ui: { bg: "#eef0f6", panel: "#ffffff", panel2: "#fbfbfe", head: "#f7f8fc", line: "#e3e6ef", line2: "#d4d9e6",
        text: "#171a24", text2: "#4a5268", muted: "#8a92a6", accent: "#6d5cf6", accent2: "#0891b2", onAccent: "#ffffff",
        ok: "#059669", err: "#e11d48", warn: "#b45309", consoleIn: "#0369a1", lineHi: "#f4f5fb", sel: "#6d5cf633" },
      syntax: { kw: "#7c3aed", io: "#2563eb", op: "#0e7490", ty: "#b45309", fn: "#2563eb", num: "#c2410c", str: "#15803d", com: "#94a3b8", as: "#db2777", id: "#171a24", delim: "#64748b" },
    },
    {
      id: "emerald", name: "Emerald Board", mode: "dark", tag: "Deep green and cream",
      ui: { bg: "#0b130e", panel: "#101b14", panel2: "#132219", head: "#122018", line: "#1d3226", line2: "#2a4535",
        text: "#eef3e4", text2: "#b5c4a8", muted: "#6f8a74", accent: "#7fc96b", accent2: "#e8d9a8", onAccent: "#0b130e",
        ok: "#7fc96b", err: "#f07f6a", warn: "#f2c14e", consoleIn: "#c8e6a0", lineHi: "#17271d", sel: "#4f8a4566" },
      syntax: { kw: "#9fd98a", io: "#e8d9a8", op: "#8fc7b0", ty: "#f2c14e", fn: "#e8d9a8", num: "#f0a46a", str: "#d6e8a0", com: "#5c7a63", as: "#ff8f70", id: "#eef3e4", delim: "#8ea592" },
    },
    {
      id: "walnut", name: "Walnut", mode: "dark", tag: "Warm wood tones",
      ui: { bg: "#120c08", panel: "#1b130d", panel2: "#211810", head: "#1f160f", line: "#33251a", line2: "#463426",
        text: "#f4e8d8", text2: "#cdb89e", muted: "#8f7760", accent: "#e0a15a", accent2: "#c9785b", onAccent: "#1b130d",
        ok: "#a9c46c", err: "#e9725f", warn: "#f0c05a", consoleIn: "#f1c98f", lineHi: "#261b13", sel: "#8a5a3066" },
      syntax: { kw: "#f0a868", io: "#e8c98a", op: "#d9a27a", ty: "#f6d28b", fn: "#e8c98a", num: "#ef8f6a", str: "#b8cf7e", com: "#7d6650", as: "#ff7b5c", id: "#f4e8d8", delim: "#a89078" },
    },
    {
      id: "ocean", name: "Ocean Depths", mode: "dark", tag: "Navy and sea glass",
      ui: { bg: "#050d18", panel: "#0a1628", panel2: "#0d1b31", head: "#0c192d", line: "#16294a", line2: "#22385f",
        text: "#e2f0ff", text2: "#9fb8d6", muted: "#5d7697", accent: "#38bdf8", accent2: "#2dd4bf", onAccent: "#04121f",
        ok: "#2dd4bf", err: "#fb7185", warn: "#fcd34d", consoleIn: "#7dd3fc", lineHi: "#0f1f38", sel: "#1e4a7a88" },
      syntax: { kw: "#7cc4ff", io: "#5eead4", op: "#93c5fd", ty: "#fde68a", fn: "#5eead4", num: "#fca5a5", str: "#a7f3d0", com: "#4b6585", as: "#f472b6", id: "#e2f0ff", delim: "#7f97b6" },
    },
    {
      id: "neon", name: "Neon Arcade", mode: "dark", tag: "Retro glow",
      ui: { bg: "#0c0614", panel: "#130a20", panel2: "#180d28", head: "#160c25", line: "#2a1742", line2: "#3b2160",
        text: "#f7ecff", text2: "#c9b3e6", muted: "#8467a8", accent: "#ff4fd8", accent2: "#3df5ff", onAccent: "#12051c",
        ok: "#5dffb0", err: "#ff5577", warn: "#ffe14d", consoleIn: "#3df5ff", lineHi: "#1c1030", sel: "#7a2a9a77" },
      syntax: { kw: "#ff79e1", io: "#3df5ff", op: "#9d8cff", ty: "#ffe14d", fn: "#3df5ff", num: "#ff9e5e", str: "#5dffb0", com: "#6b5590", as: "#ff4f7b", id: "#f7ecff", delim: "#a891c8" },
    },
    {
      id: "glacier", name: "Glacier", mode: "dark", tag: "Cool slate and ice",
      ui: { bg: "#1b2029", panel: "#232a35", panel2: "#28303c", head: "#262d39", line: "#333c4b", line2: "#424c5e",
        text: "#e6ecf3", text2: "#b6c1cf", muted: "#7d899b", accent: "#8ab8e6", accent2: "#9ed3cf", onAccent: "#1b2029",
        ok: "#a6d18b", err: "#e0838a", warn: "#ead08a", consoleIn: "#9ed3cf", lineHi: "#2a3240", sel: "#4a5f7a88" },
      syntax: { kw: "#97b7e8", io: "#8fcfd0", op: "#a3c4e0", ty: "#e9cf8f", fn: "#8fcfd0", num: "#cfa0c6", str: "#b0d39a", com: "#66748a", as: "#e8909a", id: "#e6ecf3", delim: "#93a0b3" },
    },
    {
      id: "ember", name: "Ember", mode: "dark", tag: "Charcoal and fire",
      ui: { bg: "#0d0d0f", panel: "#151517", panel2: "#1a1a1d", head: "#18181b", line: "#27272b", line2: "#36363c",
        text: "#f2f0ed", text2: "#bdb8b1", muted: "#7b766f", accent: "#ff7a2f", accent2: "#ffc23d", onAccent: "#140a03",
        ok: "#8bd17c", err: "#ff5a5a", warn: "#ffc23d", consoleIn: "#ffb37a", lineHi: "#1d1d21", sel: "#7a3a1a77" },
      syntax: { kw: "#ff8f4a", io: "#ffc23d", op: "#f5a97f", ty: "#ffd479", fn: "#ffc23d", num: "#ff6f6f", str: "#a9d98b", com: "#6b6660", as: "#ff4d6d", id: "#f2f0ed", delim: "#a29d96" },
    },
    {
      id: "sakura", name: "Sakura", mode: "light", tag: "Soft blossom pink",
      ui: { bg: "#fbf1f4", panel: "#fffafb", panel2: "#fff5f8", head: "#fdf0f4", line: "#f2dbe3", line2: "#e8c6d3",
        text: "#2d1a24", text2: "#6b4a5a", muted: "#a68595", accent: "#d6457f", accent2: "#8b5cf6", onAccent: "#ffffff",
        ok: "#2f9e6b", err: "#d7263d", warn: "#b7791f", consoleIn: "#9d3a6a", lineHi: "#fcedf2", sel: "#d6457f2e" },
      syntax: { kw: "#c2185b", io: "#7c3aed", op: "#a8457a", ty: "#b7791f", fn: "#7c3aed", num: "#d9480f", str: "#2f855a", com: "#b8a0ab", as: "#e11d74", id: "#2d1a24", delim: "#8a6b79" },
    },
    {
      id: "parchment", name: "Parchment", mode: "light", tag: "Warm paper, easy on the eyes",
      ui: { bg: "#efe6d4", panel: "#fbf6ea", panel2: "#f7f0e0", head: "#f4ecda", line: "#e3d6bb", line2: "#d5c4a1",
        text: "#2e2618", text2: "#5f5139", muted: "#9a8a6b", accent: "#8a5a2b", accent2: "#3f7d6e", onAccent: "#fffaf0",
        ok: "#4d7c32", err: "#b3372b", warn: "#a86b12", consoleIn: "#6b4a1f", lineHi: "#f3ead6", sel: "#8a5a2b2e" },
      syntax: { kw: "#8b3f1e", io: "#2f6e7a", op: "#6b5a3a", ty: "#9a6b10", fn: "#2f6e7a", num: "#b3541e", str: "#4d7c32", com: "#a99979", as: "#b3372b", id: "#2e2618", delim: "#7d6d50" },
    },
    {
      id: "mint", name: "Mint", mode: "light", tag: "Fresh green on white",
      ui: { bg: "#eaf5f0", panel: "#ffffff", panel2: "#f7fcfa", head: "#f3faf7", line: "#d8ebe2", line2: "#c3dfd2",
        text: "#13261e", text2: "#3f5a4e", muted: "#7f998d", accent: "#0f9d74", accent2: "#2563eb", onAccent: "#ffffff",
        ok: "#0f9d74", err: "#dc2626", warn: "#b45309", consoleIn: "#0b6e52", lineHi: "#f0f8f4", sel: "#0f9d742e" },
      syntax: { kw: "#0b7a5a", io: "#2563eb", op: "#0e7490", ty: "#a16207", fn: "#2563eb", num: "#c2410c", str: "#15803d", com: "#9ab3a8", as: "#db2777", id: "#13261e", delim: "#5f7a6e" },
    },
    {
      id: "contrast", name: "High Contrast", mode: "dark", tag: "Maximum readability",
      ui: { bg: "#000000", panel: "#000000", panel2: "#0a0a0a", head: "#050505", line: "#5c5c5c", line2: "#8a8a8a",
        text: "#ffffff", text2: "#e6e6e6", muted: "#b3b3b3", accent: "#ffd400", accent2: "#00e5ff", onAccent: "#000000",
        ok: "#3dff7a", err: "#ff4d4d", warn: "#ffd400", consoleIn: "#00e5ff", lineHi: "#1a1a1a", sel: "#ffd40055" },
      syntax: { kw: "#ffd400", io: "#00e5ff", op: "#ffffff", ty: "#ff9df5", fn: "#00e5ff", num: "#ffab40", str: "#3dff7a", com: "#a6a6a6", as: "#ff4d4d", id: "#ffffff", delim: "#d9d9d9" },
    },
  ];
  // A second dark stone theme, inspired by marble boards.
  THEMES.splice(2, 0, {
    id: "marble", name: "Marble", mode: "dark", tag: "Veined grey stone",
    ui: { bg: "#1d1d1f", panel: "#2a2a2d", panel2: "#303034", head: "#2e2e31", line: "#3d3d42", line2: "#505057",
      text: "#f1f0ee", text2: "#c9c7c3", muted: "#8e8b86", accent: "#d9d4ca", accent2: "#9aa3ad", onAccent: "#1d1d1f",
      ok: "#9fd3a0", err: "#f08a8a", warn: "#e8c77a", consoleIn: "#e3dccf", lineHi: "#333337", sel: "#77706688" },
    syntax: { kw: "#e8e2d6", io: "#b9c6d3", op: "#c8bfb0", ty: "#e3c98f", fn: "#b9c6d3", num: "#e0a68a", str: "#b5d1a8", com: "#7d7a75", as: "#f2a6a0", id: "#f1f0ee", delim: "#a29f9a" },
  });

  // Rare themes: locked until a badge is earned (see the badges in app.js).
  THEMES.push(
    {
      id: "aurora", name: "Aurora", mode: "dark", tag: "Northern lights", rare: true, unlock: "allgreen",
      ui: { bg: "#050a14", panel: "#0a1222", panel2: "#0d172b", head: "#0c1527", line: "#16233b", line2: "#22345a",
        text: "#e8f4ff", text2: "#a9c3dc", muted: "#61799a", accent: "#4ef0b5", accent2: "#b07cff", onAccent: "#04130e",
        ok: "#4ef0b5", err: "#ff7a9c", warn: "#ffd36e", consoleIn: "#8fe3ff", lineHi: "#101c33", sel: "#4ef0b544" },
      syntax: { kw: "#b07cff", io: "#4ef0b5", op: "#8fe3ff", ty: "#ffd36e", fn: "#6fd3ff", num: "#ff9e7a", str: "#9cf59c", com: "#566c8c", as: "#ff7ac8", id: "#e8f4ff", delim: "#8094b4" },
    },
    {
      id: "terminal", name: "Retro Terminal", mode: "dark", tag: "Green phosphor screen", rare: true, unlock: "tracer",
      ui: { bg: "#020802", panel: "#041004", panel2: "#061606", head: "#051305", line: "#0d2a0d", line2: "#174017",
        text: "#9dff9d", text2: "#6fd36f", muted: "#3f8a3f", accent: "#39ff6a", accent2: "#c8ff3d", onAccent: "#021002",
        ok: "#39ff6a", err: "#ff5f4f", warn: "#ffd23f", consoleIn: "#c8ff3d", lineHi: "#082008", sel: "#39ff6a33" },
      syntax: { kw: "#39ff6a", io: "#c8ff3d", op: "#7dffb0", ty: "#e6ff7a", fn: "#c8ff3d", num: "#b8ffb8", str: "#e9ffe9", com: "#2f6f2f", as: "#ffe14f", id: "#9dff9d", delim: "#5fbf5f" },
    },
    {
      id: "gold", name: "Royal Gold", mode: "dark", tag: "For top exam scores", rare: true, unlock: "distinction",
      ui: { bg: "#0a0b14", panel: "#11131f", panel2: "#151827", head: "#131624", line: "#232741", line2: "#33395c",
        text: "#f6efdc", text2: "#cbbf9f", muted: "#857a5e", accent: "#e9c25b", accent2: "#c48a2c", onAccent: "#1a1306",
        ok: "#a8d672", err: "#f07b6b", warn: "#f5c451", consoleIn: "#f2d88b", lineHi: "#171a2b", sel: "#e9c25b33" },
      syntax: { kw: "#e9c25b", io: "#9fb7ff", op: "#e3a857", ty: "#f2d88b", fn: "#9fb7ff", num: "#f09a6b", str: "#c7dc8f", com: "#6c6a7a", as: "#ff9e7a", id: "#f6efdc", delim: "#a99d80" },
    },
  );

  // Textures are drawn in code (SVG noise filters and patterns), one layer list
  // for the page background and one for the panels.
  //   noise: type (fractalNoise | turbulence), f (frequency x, y), o (octaves),
  //          s (seed), c (colour), a ([slope, offset]: alpha = slope * noise + offset)
  //   grid / lines / dots: simple repeating patterns
  const TEXTURES = {
    midnight: {
      page: [{ t: "noise", type: "turbulence", f: [0.9, 0.9], o: 1, s: 3, c: "#ffffff", a: [14, -11.2], w: 420, h: 420 },
             { t: "noise", type: "fractalNoise", f: [0.8, 0.8], o: 2, s: 1, c: "#ffffff", a: [0.09, -0.02] }],
      panel: [{ t: "noise", type: "fractalNoise", f: [0.85, 0.85], o: 2, s: 5, c: "#ffffff", a: [0.07, -0.015] }],
    },
    emerald: {
      page: [{ t: "noise", type: "fractalNoise", f: [0.008, 0.008], o: 3, s: 7, c: "#000000", a: [0.9, -0.25], w: 600, h: 600 },
             { t: "noise", type: "turbulence", f: [0.005, 0.012], o: 4, s: 11, c: "#d6ecc4", a: [-4.2, 0.62], w: 600, h: 600 }],
      panel: [{ t: "noise", type: "turbulence", f: [0.004, 0.01], o: 4, s: 21, c: "#d6ecc4", a: [-3.6, 0.3], w: 700, h: 700 },
              { t: "noise", type: "fractalNoise", f: [0.012, 0.012], o: 3, s: 9, c: "#000000", a: [0.6, -0.2], w: 700, h: 700 }],
    },
    marble: {
      page: [{ t: "noise", type: "fractalNoise", f: [0.007, 0.007], o: 4, s: 2, c: "#000000", a: [1.1, -0.3], w: 640, h: 640 },
             { t: "noise", type: "turbulence", f: [0.004, 0.009], o: 5, s: 4, c: "#f4f1ea", a: [-4.6, 0.75], w: 640, h: 640 },
             { t: "noise", type: "fractalNoise", f: [0.6, 0.6], o: 2, s: 8, c: "#ffffff", a: [0.12, -0.03] }],
      panel: [{ t: "noise", type: "turbulence", f: [0.003, 0.008], o: 5, s: 14, c: "#f4f1ea", a: [-4, 0.34], w: 760, h: 760 },
              { t: "noise", type: "fractalNoise", f: [0.009, 0.009], o: 4, s: 6, c: "#000000", a: [0.8, -0.24], w: 760, h: 760 }],
    },
    walnut: {
      page: [{ t: "noise", type: "fractalNoise", f: [0.004, 0.1], o: 3, s: 5, c: "#000000", a: [1.4, -0.5], w: 600, h: 300 },
             { t: "noise", type: "turbulence", f: [0.003, 0.07], o: 3, s: 9, c: "#e0a15a", a: [-2.6, 0.32], w: 600, h: 300 }],
      panel: [{ t: "noise", type: "fractalNoise", f: [0.003, 0.08], o: 3, s: 12, c: "#000000", a: [1, -0.38], w: 700, h: 300 },
              { t: "noise", type: "turbulence", f: [0.002, 0.06], o: 3, s: 17, c: "#e0a15a", a: [-2, 0.14], w: 700, h: 300 }],
    },
    ocean: {
      page: [{ t: "noise", type: "turbulence", f: [0.011, 0.016], o: 2, s: 4, c: "#5ec8ff", a: [-3.2, 0.42], w: 500, h: 500 }],
      panel: [{ t: "noise", type: "turbulence", f: [0.009, 0.013], o: 2, s: 8, c: "#5ec8ff", a: [-3, 0.16], w: 560, h: 560 }],
    },
    neon: {
      page: [{ t: "grid", c: "#ff4fd8", size: 34, op: 0.09 }, { t: "lines", c: "#3df5ff", gap: 4, op: 0.035 }],
      panel: [{ t: "lines", c: "#ffffff", gap: 3, op: 0.025 }],
    },
    glacier: {
      page: [{ t: "noise", type: "fractalNoise", f: [0.035, 0.035], o: 5, s: 3, c: "#ffffff", a: [0.55, -0.2] },
             { t: "noise", type: "turbulence", f: [0.02, 0.05], o: 3, s: 6, c: "#cfe6ff", a: [-2.4, 0.2] }],
      panel: [{ t: "noise", type: "fractalNoise", f: [0.04, 0.04], o: 4, s: 9, c: "#ffffff", a: [0.32, -0.12] }],
    },
    ember: {
      page: [{ t: "noise", type: "fractalNoise", f: [0.015, 0.015], o: 4, s: 2, c: "#000000", a: [1, -0.32] },
             { t: "noise", type: "turbulence", f: [0.5, 0.5], o: 1, s: 7, c: "#ff7a2f", a: [16, -12.6], w: 380, h: 380 }],
      panel: [{ t: "noise", type: "fractalNoise", f: [0.6, 0.6], o: 3, s: 4, c: "#ffffff", a: [0.08, -0.02] }],
    },
    daylight: {
      page: [{ t: "dots", c: "#1e2a55", size: 22, op: 0.07 }],
      panel: null,
    },
    sakura: {
      page: [{ t: "noise", type: "turbulence", f: [0.012, 0.18], o: 2, s: 5, c: "#d6457f", a: [-3, 0.22] },
             { t: "noise", type: "fractalNoise", f: [0.5, 0.5], o: 2, s: 3, c: "#a0405f", a: [0.1, -0.03] }],
      panel: [{ t: "noise", type: "turbulence", f: [0.01, 0.16], o: 2, s: 8, c: "#d6457f", a: [-2.6, 0.09] }],
    },
    parchment: {
      page: [{ t: "noise", type: "fractalNoise", f: [0.006, 0.006], o: 3, s: 2, c: "#7a4a1a", a: [0.7, -0.22], w: 600, h: 600 },
             { t: "noise", type: "fractalNoise", f: [0.06, 0.06], o: 5, s: 6, c: "#6b4a1f", a: [0.5, -0.17] }],
      panel: [{ t: "noise", type: "fractalNoise", f: [0.05, 0.05], o: 5, s: 9, c: "#6b4a1f", a: [0.34, -0.12] },
              { t: "noise", type: "fractalNoise", f: [0.008, 0.008], o: 3, s: 4, c: "#7a4a1a", a: [0.4, -0.15], w: 600, h: 600 }],
    },
    mint: {
      page: [{ t: "linen", c: "#0f9d74", gap: 5, op: 0.06 }],
      panel: [{ t: "linen", c: "#0f9d74", gap: 5, op: 0.025 }],
    },
    contrast: null,
    aurora: {
      page: [{ t: "noise", type: "turbulence", f: [0.0025, 0.012], o: 3, s: 12, c: "#4ef0b5", a: [-3.4, 0.5], w: 900, h: 600 },
             { t: "noise", type: "turbulence", f: [0.003, 0.01], o: 3, s: 31, c: "#b07cff", a: [-3.4, 0.42], w: 900, h: 600 },
             { t: "dots", c: "#ffffff", size: 47, op: 0.25 }],
      panel: [{ t: "noise", type: "turbulence", f: [0.002, 0.01], o: 3, s: 17, c: "#4ef0b5", a: [-3, 0.12], w: 900, h: 600 }],
    },
    terminal: {
      page: [{ t: "lines", c: "#39ff6a", gap: 3, op: 0.06 }, { t: "noise", type: "fractalNoise", f: [0.9, 0.9], o: 1, s: 4, c: "#39ff6a", a: [0.12, -0.04] }],
      panel: [{ t: "lines", c: "#39ff6a", gap: 3, op: 0.045 }],
    },
    gold: {
      page: [{ t: "noise", type: "fractalNoise", f: [0.005, 0.005], o: 3, s: 9, c: "#000000", a: [0.9, -0.25], w: 700, h: 700 },
             { t: "noise", type: "turbulence", f: [0.4, 0.4], o: 1, s: 5, c: "#e9c25b", a: [14, -12.2], w: 420, h: 420 }],
      panel: [{ t: "noise", type: "turbulence", f: [0.5, 0.5], o: 1, s: 8, c: "#e9c25b", a: [12, -10.8], w: 420, h: 420 }],
    },
  };
  THEMES.forEach((t) => { t.texture = TEXTURES[t.id] || null; });

  window.PSEUDO_THEMES = THEMES;
})();
