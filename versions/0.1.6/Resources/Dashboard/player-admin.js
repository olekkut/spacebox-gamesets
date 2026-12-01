"use strict";

const playerAdmin = (() => {
  const form = $("#player-note-form");
  let current = null;

  async function load(name) {
    current = name;
    if (!name) return;
    const data = await run(() => api(`/players/admin?name=${encodeURIComponent(name)}`));
    if (!data || current !== name) return;
    renderNotes(data.notes);
    renderAddresses(data.addresses, data.shared);
    renderHistory(data.history);
  }

  function empty(colspan, text) {
    return el("tr", {}, el("td", { class: "empty", colspan: String(colspan), text }));
  }

  function renderNotes(notes) {
    $("#player-notes-count").textContent = notes.length;
    $("#player-notes").replaceChildren(...(notes.length
      ? notes.map(note => el("li", {},
        el("div", { class: "note-head" },
          el("span", { class: "faint", text: `${note.author || "?"} · ${formatTime(note.time)}` }),
          el("button", { class: "btn small ghost", type: "button", "data-perm": "notes", text: "Delete", onclick: () => removeNote(note.id) })),
        el("div", { class: "note-text", text: note.text })))
      : [el("li", { class: "empty", text: "No notes" })]));
  }

  function renderAddresses(addresses, shared) {
    $("#player-addresses").replaceChildren(...(addresses.length
      ? addresses.map(a => el("tr", {},
        el("td", { text: a.address }),
        el("td", { "data-label": "Last seen", class: "faint", text: formatTime(a.lastSeen) }),
        el("td", { "data-label": "Joins", class: "faint", text: String(a.joins) })))
      : [empty(3, "No joins recorded yet")]));
    $("#player-shared").replaceChildren(...(shared.length
      ? shared.map(s => el("tr", { class: "clickable", onclick: () => openPlayer(s.name) },
        el("td", { text: s.name }),
        el("td", { "data-label": "Address", class: "faint", text: s.address }),
        el("td", { "data-label": "Last seen", class: "faint", text: formatTime(s.lastSeen) })))
      : [empty(3, "No other accounts")]));
  }

  function renderHistory(events) {
    $("#player-history").replaceChildren(...(events.length ? events.map(historyView.row) : [empty(5, "No events")]));
  }

  async function removeNote(id) {
    const name = current;
    if (!name || !(await confirmAction("Delete this note?"))) return;
    if (await run(() => api("/players/notes/delete", { name, id }), "Note deleted")) load(name);
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const name = current;
    const text = form.elements.text.value.trim();
    if (!name || !text) return;
    if (await run(() => api("/players/notes/add", { name, text }), "Note added")) {
      form.reset();
      load(name);
    }
  });

  $("#player-history-all").addEventListener("click", () => current && historyView.forPlayer(current));

  return { load };
})();
