// Renders the "All work" page, grouped by what needs action first.

const STATUS_LABELS = {
  todo: "To do",
  in_progress: "In progress",
  client_review: "Client review",
  blocked: "Blocked",
  done: "Done",
};

const PRIORITY_ORDER = { urgent: 0, high: 1, normal: 2, low: 3 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDue(iso) {
  const [, month, day] = iso.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Every job belongs to exactly one group.
function groupOf(item, today) {
  if (item.status === "done") return "done";
  if (item.status === "client_review") return "client";
  if (item.status === "blocked" || item.due <= today) return "attention";
  return "upcoming";
}

const GROUPS = [
  { key: "attention", title: "Needs our attention" },
  { key: "client", title: "Waiting on client" },
  { key: "upcoming", title: "Coming up" },
  { key: "done", title: "Done" },
];

function renderRow(item, today) {
  const done = item.status === "done";
  const overdue = !done && item.due < today;
  return `
    <tr class="${done ? "is-done" : ""}">
      <td class="id">${escapeHtml(item.id)}</td>
      <td class="title">${escapeHtml(item.title)}</td>
      <td class="client">${escapeHtml(item.client)}</td>
      <td class="brand-cell">${escapeHtml(item.brand)}</td>
      <td class="type">${escapeHtml(item.type)}</td>
      <td><span class="status ${item.status}">${STATUS_LABELS[item.status]}</span></td>
      <td><span class="priority ${item.priority}">${escapeHtml(item.priority)}</span></td>
      <td class="owners">${item.owners.map(escapeHtml).join(" · ")}</td>
      <td class="due ${overdue ? "is-overdue" : ""}">${formatDue(item.due)}</td>
    </tr>`;
}

let showDone = false;
const expanded = new Set();
const LIMIT = 15; // Rows shown per group before "Show all".
let names = {}; // Initials to first name.

// ?state=empty or ?state=overloaded previews the other states.
const STATE = new URLSearchParams(location.search).get("state") || "normal";

function applyState(items) {
  if (STATE === "empty") return [];
  if (STATE === "overloaded") {
    return [0, 1, 2, 3, 4].flatMap((n) => items.map((i) => ({ ...i, id: n ? `${i.id}-${n + 1}` : i.id })));
  }
  return items;
}
const filters = { quick: "", client: "", owner: "" };

const isOpen = (i) => i.status !== "done";
const QUICK = [
  { key: "late", label: "Late", test: (i, today) => isOpen(i) && i.due < today },
  { key: "today", label: "Due today", test: (i, today) => isOpen(i) && i.due === today },
  { key: "blocked", label: "Blocked", test: (i) => i.status === "blocked" },
  { key: "review", label: "Waiting on client", test: (i) => i.status === "client_review" },
];

function renderPage(items, today) {
  // Summary counts follow the client and person filters.
  const scoped = items.filter((i) =>
    (!filters.client || i.client === filters.client) &&
    (!filters.owner || i.owners.includes(filters.owner)));
  const quick = QUICK.find((q) => q.key === filters.quick);
  const visible = quick ? scoped.filter((i) => quick.test(i, today)) : scoped;

  document.getElementById("summary").innerHTML = QUICK.map((q) => `
    <button type="button" class="card ${q.key}" data-filter="quick" data-value="${q.key}" aria-pressed="${filters.quick === q.key}">
      <strong>${scoped.filter((i) => q.test(i, today)).length}</strong>${q.label}
    </button>`).join("");

  // Open jobs per person, busiest first.
  const load = {};
  items.filter(isOpen)
    .filter((i) => !filters.client || i.client === filters.client)
    .forEach((i) => i.owners.forEach((o) => (load[o] = (load[o] || 0) + 1)));
  document.getElementById("people").innerHTML = "<span>Open jobs per person:</span>" + Object.entries(load)
    .sort((a, b) => b[1] - a[1])
    .map(([o, n]) => `<button type="button" class="chip" data-filter="owner" data-value="${escapeHtml(o)}" aria-pressed="${filters.owner === o}">${escapeHtml(names[o] || o)} ${n}</button>`)
    .join("");

  renderTable(visible, today);
}

function renderTable(items, today) {
  const sorted = [...items].sort(
    (a, b) => a.due.localeCompare(b.due) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  );

  document.getElementById("rows").innerHTML = GROUPS.map((group) => {
    const list = sorted.filter((i) => groupOf(i, today) === group.key);
    if (!list.length) return "";
    const hidden = group.key === "done" && !showDone;
    const toggle = group.key === "done"
      ? `<button type="button" id="toggle-done">${showDone ? "Hide" : "Show"}</button>`
      : "";
    return `
      <tr class="group ${group.key}"><th colspan="9">${group.title} (${list.length}) ${toggle}</th></tr>
      ${hidden ? "" : (expanded.has(group.key) ? list : list.slice(0, LIMIT)).map((i) => renderRow(i, today)).join("")}
      ${hidden || list.length <= LIMIT ? "" : `<tr class="group"><td colspan="9"><button type="button" class="more" data-more="${group.key}">${expanded.has(group.key) ? "Show fewer" : `Show all ${list.length}`}</button></td></tr>`}`;
  }).join("") || `<tr><td colspan="9">No jobs match these filters.</td></tr>`;

  document.querySelectorAll("[data-more]").forEach((button) =>
    button.addEventListener("click", () => {
      const key = button.dataset.more;
      expanded.has(key) ? expanded.delete(key) : expanded.add(key);
      renderTable(items, today);
    }));

  document.getElementById("toggle-done")?.addEventListener("click", () => {
    showDone = !showDone;
    renderTable(items, today);
  });
}

async function main() {
  const res = await fetch("data/work-items.json");
  const data = await res.json();
  const { today } = data;
  const items = applyState(data.items);
  const { people } = await (await fetch("data/people-and-clients.json")).json();
  names = Object.fromEntries(people.map((p) => [p.initials, p.name.split(" ")[0]]));

  // Links to preview the three states.
  document.querySelector(".page-head").insertAdjacentHTML("beforeend",
    `<p class="states">Preview: ${["normal", "empty", "overloaded"]
      .map((s) => `<a href="?state=${s}" ${s === STATE ? 'aria-current="page"' : ""}>${s}</a>`)
      .join(" ")}</p>`);

  const clients = [...new Set(items.map((i) => i.client))];
  document.getElementById("subtitle").textContent = `${items.length} items across ${clients.length} clients`;
  document.getElementById("client-links").innerHTML = clients
    .map((c) => `<a class="nav-link" href="#">${escapeHtml(c)}</a>`)
    .join("");
  const select = document.getElementById("client-filter");
  select.innerHTML = `<option value="">All clients</option>` +
    clients.map((c) => `<option>${escapeHtml(c)}</option>`).join("");
  select.addEventListener("change", () => {
    filters.client = select.value;
    renderPage(items, today);
  });

  // One listener for every count card and person button. Click again to clear.
  document.querySelector(".main").addEventListener("click", (e) => {
    const button = e.target.closest("[data-filter]");
    if (!button) return;
    const { filter, value } = button.dataset;
    filters[filter] = filters[filter] === value ? "" : value;
    renderPage(items, today);
  });

  if (!items.length) {
    document.getElementById("summary").remove();
    document.querySelector(".toolbar").remove();
    document.querySelector(".work-table").outerHTML =
      `<div class="empty"><h2>No work yet</h2><p>Jobs will appear here once they are added to the tracker.</p></div>`;
    return;
  }

  renderPage(items, today);
}

main();
