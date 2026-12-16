"use strict";

const STORAGE_KEY = "opportunity-tracker.items.v1";
const statuses = ["Saved", "Applied", "Interviewing", "Offer", "Rejected"];
const list = document.querySelector("#opportunity-list");
const emptyState = document.querySelector("#empty-state");
const dialog = document.querySelector("#opportunity-dialog");
const form = document.querySelector("#opportunity-form");
const notice = document.querySelector("#notice");
let opportunities = loadOpportunities();
let activeType = "All";
let activeStatus = "All";
let searchTerm = "";

function showNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

function isValidOpportunity(item) {
  return item && typeof item === "object" &&
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    (item.type === "Job" || item.type === "Scholarship") &&
    statuses.includes(item.status) &&
    typeof item.organization === "string" &&
    typeof item.deadline === "string" &&
    typeof item.url === "string" &&
    typeof item.notes === "string" &&
    typeof item.createdAt === "string";
}

function loadOpportunities() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored) || !stored.every(isValidOpportunity)) {
      showNotice("Saved data could not be read because it has an unexpected format. You can import a backup to restore it.");
      return [];
    }
    return stored;
  } catch {
    showNotice("Saved data could not be read. You can import a backup to restore it.");
    return [];
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(opportunities));
    notice.hidden = true;
    return true;
  } catch {
    showNotice("Your browser could not save this change. Try freeing device storage or exporting your data.");
    return false;
  }
}

function safeWebUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function createId() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dateOnlyDiff(dateString) {
  if (!dateString) return null;
  const date = new Date(`${dateString}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((date.getTime() - todayUtc) / 86400000);
}

function formatDeadline(dateString) {
  if (!dateString) return "No deadline";
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Invalid deadline";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function makeTag(text, className) {
  const tag = document.createElement("span");
  tag.className = className;
  tag.textContent = text;
  return tag;
}

function makeIconButton(label, symbol, className, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `icon-button ${className || ""}`.trim();
  button.setAttribute("aria-label", label);
  button.textContent = symbol;
  button.addEventListener("click", handler);
  return button;
}

function makeCard(item) {
  const card = document.createElement("article");
  card.className = "opportunity-card";
  const main = document.createElement("div");
  main.className = "card-main";
  const titleRow = document.createElement("div");
  titleRow.className = "card-title-row";
  const safeUrl = safeWebUrl(item.url);
  const title = document.createElement(safeUrl ? "a" : "span");
  title.className = safeUrl ? "card-title card-title-link" : "card-title";
  title.textContent = item.title;
  if (safeUrl) {
    title.href = safeUrl;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
  }
  titleRow.append(title, makeTag(item.type, "type-tag"), makeTag(item.status, `status-tag status-${item.status.toLowerCase()}`));
  main.append(titleRow);

  const meta = document.createElement("div");
  meta.className = "card-meta";
  if (item.organization) {
    const org = document.createElement("span");
    org.textContent = `⌂ ${item.organization}`;
    meta.append(org);
  }
  const deadline = document.createElement("span");
  const diff = dateOnlyDiff(item.deadline);
  deadline.textContent = `◷ ${formatDeadline(item.deadline)}`;
  if (diff !== null && diff < 0 && item.status !== "Offer" && item.status !== "Rejected") {
    deadline.classList.add("deadline-past");
    deadline.textContent += " · past due";
  } else if (diff !== null && diff <= 7 && item.status !== "Offer" && item.status !== "Rejected") {
    deadline.classList.add("deadline-soon");
    deadline.textContent += diff === 0 ? " · today" : ` · ${diff} day${diff === 1 ? "" : "s"} left`;
  }
  meta.append(deadline);
  main.append(meta);

  if (item.notes) {
    const notes = document.createElement("p");
    notes.className = "notes-preview";
    notes.textContent = item.notes;
    main.append(notes);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";
  actions.append(
    makeIconButton(`Edit ${item.title}`, "✎", "", () => openDialog(item)),
    makeIconButton(`Delete ${item.title}`, "⌫", "delete-button", () => deleteOpportunity(item.id))
  );
  card.append(main, actions);
  return card;
}

function getVisibleItems() {
  return opportunities.filter(item => {
    const matchesType = activeType === "All" || item.type === activeType;
    const matchesStatus = activeStatus === "All" || item.status === activeStatus;
    const searchable = `${item.title} ${item.organization} ${item.notes}`.toLowerCase();
    return matchesType && matchesStatus && searchable.includes(searchTerm);
  }).sort((a, b) => {
    if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
    if (a.deadline) return -1;
    if (b.deadline) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function render() {
  const visible = getVisibleItems();
  list.replaceChildren(...visible.map(makeCard));
  emptyState.hidden = visible.length > 0;
  document.querySelector("#item-count").textContent = String(opportunities.length);
  document.querySelector("#stat-progress").textContent = String(opportunities.filter(item => ["Saved", "Applied", "Interviewing"].includes(item.status)).length);
  document.querySelector("#stat-due").textContent = String(opportunities.filter(item => {
    const days = dateOnlyDiff(item.deadline);
    return days !== null && days >= 0 && days <= 7 && item.status !== "Offer" && item.status !== "Rejected";
  }).length);
  document.querySelector("#stat-offers").textContent = String(opportunities.filter(item => item.status === "Offer").length);

  const hasFilters = activeType !== "All" || activeStatus !== "All" || searchTerm !== "";
  document.querySelector("#empty-title").textContent = hasFilters ? "No matching opportunities." : "Your next opportunity belongs here.";
  document.querySelector("#empty-copy").textContent = hasFilters
    ? "Try changing your search or filters to see more results."
    : "Add a job or scholarship to keep its details and deadline close at hand.";
  document.querySelector("#empty-add-button").hidden = hasFilters;
}

function openDialog(item) {
  form.reset();
  document.querySelector("#edit-id").value = item ? item.id : "";
  document.querySelector("#dialog-title").textContent = item ? "Edit opportunity" : "Add opportunity";
  document.querySelector("#title").value = item?.title || "";
  document.querySelector("#type").value = item?.type || "Job";
  document.querySelector("#status").value = item?.status || "Saved";
  document.querySelector("#organization").value = item?.organization || "";
  document.querySelector("#deadline").value = item?.deadline || "";
  document.querySelector("#url").value = item?.url || "";
  document.querySelector("#notes").value = item?.notes || "";
  dialog.showModal();
  document.querySelector("#title").focus();
}

function deleteOpportunity(id) {
  const item = opportunities.find(entry => entry.id === id);
  if (!item || !window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
  const previous = opportunities;
  opportunities = opportunities.filter(entry => entry.id !== id);
  if (!persist()) opportunities = previous;
  render();
}

function normalizeImportedItem(item, index) {
  if (!item || typeof item !== "object") throw new Error(`Item ${index + 1} is not an object.`);
  const title = typeof item.title === "string" ? item.title.trim().slice(0, 120) : "";
  if (!title) throw new Error(`Item ${index + 1} is missing a name.`);
  const type = item.type === "Scholarship" ? "Scholarship" : item.type === "Job" ? "Job" : "";
  if (!type) throw new Error(`Item ${index + 1} has an invalid type.`);
  const status = statuses.includes(item.status) ? item.status : "";
  if (!status) throw new Error(`Item ${index + 1} has an invalid status.`);
  const url = typeof item.url === "string" ? item.url.trim().slice(0, 2048) : "";
  if (url && !safeWebUrl(url)) throw new Error(`Item ${index + 1} has a link that is not HTTP or HTTPS.`);
  return {
    id: typeof item.id === "string" && item.id ? item.id : createId(),
    title,
    type,
    status,
    organization: typeof item.organization === "string" ? item.organization.slice(0, 120) : "",
    deadline: isDateOnly(item.deadline) ? item.deadline : "",
    url,
    notes: typeof item.notes === "string" ? item.notes.slice(0, 2000) : "",
    createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString()
  };
}

document.querySelector("#add-button").addEventListener("click", () => openDialog());
document.querySelector("#empty-add-button").addEventListener("click", () => openDialog());
document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
document.querySelector("#cancel-dialog").addEventListener("click", () => dialog.close());
document.querySelector("#search-input").addEventListener("input", event => {
  searchTerm = event.target.value.trim().toLowerCase();
  render();
});
document.querySelector("#status-filter").addEventListener("change", event => {
  activeStatus = event.target.value;
  render();
});
document.querySelectorAll(".filter-chip").forEach(button => {
  button.addEventListener("click", () => {
    activeType = button.dataset.filter;
    document.querySelectorAll(".filter-chip").forEach(chip => chip.classList.toggle("is-active", chip === button));
    render();
  });
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const id = document.querySelector("#edit-id").value;
  const existing = opportunities.find(item => item.id === id);
  const item = {
    id: existing?.id || createId(),
    title: document.querySelector("#title").value.trim(),
    type: document.querySelector("#type").value,
    status: document.querySelector("#status").value,
    organization: document.querySelector("#organization").value.trim(),
    deadline: document.querySelector("#deadline").value,
    url: document.querySelector("#url").value.trim(),
    notes: document.querySelector("#notes").value.trim(),
    createdAt: existing?.createdAt || new Date().toISOString()
  };
  if (!statuses.includes(item.status) || !["Job", "Scholarship"].includes(item.type)) {
    showNotice("Please choose a valid opportunity type and status.");
    return;
  }
  if (item.url && !safeWebUrl(item.url)) {
    showNotice("Please use a link beginning with http:// or https://.");
    return;
  }
  const previous = opportunities;
  opportunities = existing
    ? opportunities.map(entry => entry.id === id ? item : entry)
    : [item, ...opportunities];
  if (!persist()) {
    opportunities = previous;
    return;
  }
  dialog.close();
  render();
});

document.querySelector("#export-button").addEventListener("click", () => {
  const data = new Blob([JSON.stringify(opportunities, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `opportunity-tracker-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.querySelector("#import-button").addEventListener("click", () => document.querySelector("#import-file").click());
document.querySelector("#import-file").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error("The backup must contain a JSON array.");
    const imported = parsed.map(normalizeImportedItem);
    if (opportunities.length && !window.confirm(`Replace your ${opportunities.length} saved opportunities with ${imported.length} imported items?`)) return;
    const previous = opportunities;
    opportunities = imported;
    if (!persist()) opportunities = previous;
    render();
  } catch (error) {
    showNotice(`Import failed: ${error.message}`);
  }
});

render();
