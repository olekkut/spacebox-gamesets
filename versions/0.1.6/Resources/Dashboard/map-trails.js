"use strict";

const mapTrails = (() => {
  const STORAGE_KEY = "spacebox.dashboard.mapTrailsAll";
  const REFRESH_MS = 5000;
  const WINDOW_SECONDS = 3600;
  const JUMP_METERS = 1500;
  const COLOR = "110,220,110";
  const VALUES_PER_POINT = 4;

  let showAll = false;
  let trails = null;
  let lastFetch = 0;

  try { showAll = localStorage.getItem(STORAGE_KEY) === "1"; } catch { }

  const filters = document.querySelector(".map-filters");
  if (filters) {
    const input = el("input", { type: "checkbox" });
    input.checked = showAll;
    input.addEventListener("change", () => {
      showAll = input.checked;
      try { localStorage.setItem(STORAGE_KEY, showAll ? "1" : "0"); } catch { }
      spaceMap.invalidate();
    });
    filters.append(el("label", { title: "Show where every player flew in the last hour (hover, select or focus a player to see one trail)" }, input, " All trails"));
  }
  document.querySelector(".map-legend")?.append(el("span", {}, el("i", { class: "trail-line" }), "player trail, last hour (hover, select or focus a player)"));

  function query() {
    if (performance.now() - lastFetch < REFRESH_MS) return "";
    lastFetch = performance.now();
    return "&trails=1";
  }

  function apply(snapshot) {
    if (!snapshot.trails) return;
    trails = { center: snapshot.center.slice(), list: snapshot.trails };
  }

  function shownNames() {
    const view = spaceMap.current();
    const names = new Set();
    if (view.focus) names.add(view.focus);
    for (const item of [view.hover, view.selected]) if (item && item.type === "player") names.add(item.name);
    return names;
  }

  function draw(ctx, project) {
    const view = spaceMap.current();
    if (!trails || !view.origin) return;
    const names = shownNames();
    if (!showAll && names.size === 0) return;

    const offset = [trails.center[0] - view.origin[0], trails.center[1] - view.origin[1], trails.center[2] - view.origin[2]];
    for (const trail of trails.list) {
      const highlighted = names.has(trail.name);
      if (!showAll && !highlighted) continue;
      drawTrail(ctx, project, trail.points, offset, highlighted ? 2 : 1.2, highlighted ? 1 : 0.55);
    }
  }

  function drawTrail(ctx, project, points, offset, width, strength) {
    ctx.lineWidth = width;
    let previous = null, previousWorld = null;
    for (let i = 0; i < points.length; i += VALUES_PER_POINT) {
      const world = [points[i] + offset[0], points[i + 1] + offset[1], points[i + 2] + offset[2]];
      const screen = project(world);
      const age = points[i + 3];
      if (screen && previous && previousWorld && distance(world, previousWorld) < JUMP_METERS) {
        const alpha = strength * (0.12 + 0.88 * Math.max(0, 1 - age / WINDOW_SECONDS));
        ctx.strokeStyle = `rgba(${COLOR},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(previous.x, previous.y);
        ctx.lineTo(screen.x, screen.y);
        ctx.stroke();
      }
      previous = screen;
      previousWorld = world;
    }
  }

  function distance(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }

  spaceMap.extend({ query, apply, draw });

  return { reset: () => { trails = null; lastFetch = 0; } };
})();
