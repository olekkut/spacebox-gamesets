"use strict";

const auditView = (() => {
  const RESULTS = { ok: "Succeeded", error: "Failed", denied: "Not allowed" };
  const form = $("#audit-filter");
  let optionsLoaded = false;

  const journal = createJournal({
    form,
    table: $("#audit-table"),
    pager: $("#audit-pager"),
    path: "/audit",
    field: "entries",
    header: ["Time", "Account", "Action", "Details", "Result", "Address"],
    empty: "No entries",
    row,
    loaded: fillOptions
  });

  function row(entry) {
    return el("tr", {},
      el("td", { class: "faint", text: formatTime(entry.time) }),
      el("td", { "data-label": "Account" }, entry.user || "—", entry.role ? el("span", { class: "tag", text: entry.role }) : null),
      el("td", { "data-label": "Action", text: entry.action }),
      el("td", { "data-label": "Details", class: "journal-text", text: entry.summary || "" }),
      el("td", { "data-label": "Result" }, el("span", { class: entry.ok ? "tag" : "tag red", text: entry.ok ? "ok" : `error ${entry.status}` })),
      el("td", { "data-label": "Address", class: "faint", text: entry.address || "" }));
  }

  function fillOptions(data) {
    if (optionsLoaded) return;
    optionsLoaded = true;
    form.elements.type.append(...(data.results || []).map(result => el("option", { value: result, text: RESULTS[result] || result })));
    form.elements.action.append(...(data.actions || []).map(action => el("option", { value: action, text: action })));
  }

  return { show: () => journal.reset() };
})();
