"use strict";

const healthView = (() => {
  const RANGE_KEY = "spacebox.dashboard.healthRange";
  let range = "1h";

  try {
    const saved = localStorage.getItem(RANGE_KEY);
    if (saved === "1h" || saved === "6h" || saved === "24h") range = saved;
  } catch { }

  function markRange() {
    $$("#health-range button").forEach(button => button.classList.toggle("active", button.dataset.range === range));
  }

  $$("#health-range button").forEach(button => button.addEventListener("click", () => {
    range = button.dataset.range;
    try { localStorage.setItem(RANGE_KEY, range); } catch { }
    markRange();
    refresh();
  }));

  function clock(time) {
    const date = new Date(time);
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }

  function niceMax(value) {
    if (value <= 0) return 1;
    const power = Math.pow(10, Math.floor(Math.log10(value)));
    for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= value) return step * power;
    return 10 * power;
  }

  function label(value) {
    if (value >= 100) return String(Math.round(value));
    if (value >= 10) return value.toFixed(0);
    return String(Math.round(value * 10) / 10);
  }

  function drawLines(canvas, times, series, fixedMax) {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const g = canvas.getContext("2d");
    g.scale(ratio, ratio);
    g.clearRect(0, 0, width, height);

    const top = 8, bottom = height - 24, left = 40;
    let peak = 0;
    for (const s of series) for (const v of s.values) if (v > peak) peak = v;
    const max = fixedMax || niceMax(peak * 1.1);

    g.strokeStyle = "#ffffff12";
    g.fillStyle = "#828791";
    g.font = "11px system-ui";
    g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = Math.round(top + (bottom - top) * i / 4) + 0.5;
      g.beginPath(); g.moveTo(left, y); g.lineTo(width, y); g.stroke();
      g.fillText(label(max * (1 - i / 4)), 0, y + 4);
    }
    if (times.length < 2) {
      g.fillText("Collecting data, a point every 20 seconds", left + 8, (top + bottom) / 2);
      return;
    }

    const first = times[0], last = times[times.length - 1];
    const span = Math.max(1, last - first);
    const x = t => left + (width - left - 4) * (t - first) / span;
    const y = v => top + (bottom - top) * (1 - Math.min(v, max) / max);

    g.textAlign = "center";
    const ticks = Math.max(2, Math.min(6, Math.floor(width / 90)));
    for (let i = 0; i <= ticks; i++) {
      const t = first + span * i / ticks;
      g.fillText(clock(t), Math.min(width - 16, Math.max(left + 16, x(t))), height - 6);
    }
    g.textAlign = "left";

    series.forEach((s, index) => {
      if (index === 0) {
        const gradient = g.createLinearGradient(0, top, 0, bottom);
        gradient.addColorStop(0, s.color + "44");
        gradient.addColorStop(1, s.color + "00");
        g.beginPath();
        s.values.forEach((v, i) => i === 0 ? g.moveTo(x(times[i]), y(v)) : g.lineTo(x(times[i]), y(v)));
        g.lineTo(x(last), bottom);
        g.lineTo(x(first), bottom);
        g.closePath();
        g.fillStyle = gradient;
        g.fill();
      }
      g.beginPath();
      s.values.forEach((v, i) => i === 0 ? g.moveTo(x(times[i]), y(v)) : g.lineTo(x(times[i]), y(v)));
      g.strokeStyle = s.color;
      g.lineWidth = index === 0 ? 2 : 1.5;
      g.stroke();
    });
  }

  function legend(id, series) {
    $(id).replaceChildren(...series.map(s => {
      const swatch = el("i");
      swatch.style.background = s.color;
      return el("span", { class: "legend-item" }, swatch, s.label);
    }));
  }

  function chart(canvasId, legendId, times, series, fixedMax) {
    legend(legendId, series);
    drawLines($(canvasId), times, series, fixedMax);
  }

  async function refresh() {
    const data = await run(() => api(`/health?range=${range}`));
    if (!data) return;
    const samples = data.samples || [];
    const times = samples.map(s => s.time);
    const pick = key => samples.map(s => s[key]);
    chart("#chart-health-tick", "#legend-health-tick", times, [
      { label: "average", color: "#ff9b3d", values: pick("tickAvgMs") },
      { label: "slowest", color: "#ff6b5a", values: pick("tickMaxMs") }]);
    chart("#chart-health-ram", "#legend-health-ram", times, [
      { label: "process", color: "#6ed2e6", values: pick("ramMb") },
      { label: ".NET heap", color: "#b48cff", values: pick("heapMb") }]);
    chart("#chart-health-players", "#legend-health-players", times, [
      { label: "online", color: "#6edc6e", values: pick("players") }], Math.max(4, ...pick("players")));
    chart("#chart-health-world", "#legend-health-world", times, [
      { label: "entities", color: "#ffc428", values: pick("entities") },
      { label: "sectors", color: "#c8ccd4", values: pick("sectors") }]);
    chart("#chart-health-net", "#legend-health-net", times, [
      { label: "in", color: "#6ed2e6", values: pick("netInKBps") },
      { label: "out", color: "#ffc428", values: pick("netOutKBps") }]);
  }

  markRange();
  return { refresh };
})();
