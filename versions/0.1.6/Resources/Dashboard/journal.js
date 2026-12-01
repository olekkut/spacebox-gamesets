"use strict";

function formatTime(ms) {
  const d = new Date(ms);
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function playerLink(name) {
  return el("a", { href: "#", class: "journal-player", text: name, onclick: event => { event.preventDefault(); event.stopPropagation(); openPlayer(name); } });
}

function journalQuery(form, before) {
  const params = new URLSearchParams();
  for (const name of ["player", "type", "q", "action"]) {
    const value = form.elements[name]?.value.trim();
    if (value) params.set(name, value);
  }
  for (const name of ["from", "to"]) {
    const value = form.elements[name]?.value;
    const time = value ? new Date(value).getTime() : NaN;
    if (Number.isFinite(time)) params.set(name, String(name === "to" ? time + 59999 : time));
  }
  if (before) params.set("before", String(before));
  return params.toString();
}

function clearForm(form) {
  for (const input of form.elements) {
    if (input.name) input.value = "";
  }
}

function createJournal(options) {
  const { form, table, pager, path, field, header, row, empty } = options;
  const cursors = [0];
  let next = null;
  let latest = 0;
  let pending = 0;

  async function load() {
    const id = ++latest;
    pending++;
    try {
      const data = await run(() => api(`${path}?${journalQuery(form, cursors[cursors.length - 1])}`));
      if (!data || id !== latest) return;
      next = data.next;
      const items = data[field] || [];
      table.replaceChildren(
        el("tr", {}, ...header.map(title => el("th", { text: title }))),
        ...(items.length ? items.map(row) : [el("tr", {}, el("td", { class: "empty", colspan: String(header.length), text: empty }))]));
      renderPager();
      options.loaded?.(data);
    } finally {
      pending--;
    }
  }

  function go(change) {
    change();
    load();
  }

  function renderPager() {
    const first = cursors.length === 1;
    pager.replaceChildren(...[
      first ? null : el("button", { class: "btn small", type: "button", text: "Newest", onclick: () => go(() => { cursors.length = 1; }) }),
      first ? null : el("button", { class: "btn small", type: "button", text: "Newer", onclick: () => go(() => cursors.pop()) }),
      el("span", { class: "dim", text: `Page ${cursors.length}` }),
      next ? el("button", { class: "btn small", type: "button", text: "Older", onclick: () => go(() => cursors.push(next)) }) : null
    ].filter(Boolean));
  }

  form.addEventListener("submit", event => { event.preventDefault(); go(() => { cursors.length = 1; }); });
  form.addEventListener("reset", event => { event.preventDefault(); clearForm(form); go(() => { cursors.length = 1; }); });

  return {
    load,
    refresh: () => { if (!pending) load(); },
    reset: () => go(() => { cursors.length = 1; }),
    onFirstPage: () => cursors.length === 1
  };
}
