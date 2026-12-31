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
      ${hidden ? "" : list.map((i) => renderRow(i, today)).join("")}`;
  }).join("");

  document.getElementById("toggle-done")?.addEventListener("click", () => {
    showDone = !showDone;
    renderTable(items, today);
  });
}

async function main() {
  const res = await fetch("data/work-items.json");
  const { today, items } = await res.json();

  const clients = [...new Set(items.map((i) => i.client))];
  document.getElementById("subtitle").textContent = `${items.length} items across ${clients.length} clients`;
  document.getElementById("client-links").innerHTML = clients
    .map((c) => `<a class="nav-link" href="#">${escapeHtml(c)}</a>`)
    .join("");
  renderTable(items, today);
}

main();