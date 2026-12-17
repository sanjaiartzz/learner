// App shell, state and routing for the RHCSA Cloud Lab & Bootcamp Studio.
import { icon } from "./lib/icons.js";
import { restoreQueue, starterQueue, generatePack, defaultParams } from "./lib/taskEngine.js";
import { renderBootcamp } from "./views/bootcamp.js";
import { renderNotes } from "./views/notes.js";
import { renderGenerator } from "./views/generator.js";
import { renderLibrary } from "./views/library.js";

const QUEUE_KEY = "rhcsa.studio.queue.v1";

const state = {
  route: "bootcamp",
  bootcamp: {
    day: 1,
    flowStep: 0,
    quizAnswers: {},
  },
  notes: {
    query: "",
    chapter: 1,
  },
  gen: {
    filterDay: 0,
    params: {},
    selected: {},
    queue: loadQueue(),
    activeTab: "student",
    scripts: { student: "", setup: "", verify: "" },
    random: { days: [], chapters: [], count: 5, randomize: true },
    custom: { title: "", chapter: "", instructions: "", setupCommands: "", checkCommand: "" },
    saveForm: { name: "", description: "" },
    message: { kind: "", text: "" },
  },
  library: {
    loaded: false,
    loading: false,
    error: "",
    packs: [],
    customTasks: [],
    message: { kind: "", text: "" },
    modal: null,
    editingPack: null,
    editingCustom: null,
    creatingCustom: false,
    confirmDelete: null,
  },
};

function loadQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return starterQueue();
    const restored = restoreQueue(JSON.parse(raw));
    return restored.length ? restored : starterQueue();
  } catch {
    return starterQueue();
  }
}

function persistQueue() {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(state.gen.queue));
  } catch {
    /* storage can be unavailable; the queue still lives in memory */
  }
}

const ROUTES = [
  { key: "bootcamp", label: "Bootcamp", icon: "calendar", title: "Bootcamp flow & schedule" },
  { key: "notes", label: "Study Notes", icon: "book", title: "Study notes" },
  { key: "generator", label: "Lab Generator", icon: "wand", title: "Cloud lab generator" },
  { key: "library", label: "Saved Library", icon: "archive", title: "Saved packs & custom tasks" },
];

const ctx = {
  state,
  persistQueue,
  refreshScripts() {
    state.gen.scripts = generatePack(state.gen.queue);
    persistQueue();
  },
  navigate(route) {
    if (location.hash !== `#/${route}`) {
      location.hash = `#/${route}`;
    } else {
      renderRoute();
    }
  },
  openChapter(number) {
    const n = Number(number);
    if (Number.isInteger(n) && n >= 1 && n <= 23) {
      state.notes.chapter = n;
      state.notes.query = "";
    }
    ctx.navigate("notes");
  },
  openGenerator() {
    ctx.navigate("generator");
  },
  ensureParams(task) {
    if (!state.gen.params[task.id]) {
      state.gen.params[task.id] = defaultParams(task);
    }
    return state.gen.params[task.id];
  },
  addQueueItems(items, message) {
    state.gen.queue.push(...items);
    ctx.refreshScripts();
    if (message) state.gen.message = { kind: "ok", text: message };
  },
};

function parseRoute() {
  const hash = (location.hash || "").replace(/^#\/?/, "").split("?")[0];
  return ROUTES.some((r) => r.key === hash) ? hash : "bootcamp";
}

function buildShell() {
  const app = document.getElementById("app");
  app.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="#/bootcamp" aria-label="RHCSA Cloud Lab and Bootcamp Studio home">
          <span class="brand-mark" aria-hidden="true">&gt;_</span>
          <span class="brand-text">
            <strong>RHCSA Cloud Lab &amp; Bootcamp Studio</strong>
            <span>EX200 · RHEL 10 · 5-day bootcamp</span>
          </span>
        </a>
        <nav class="nav" aria-label="Main views">
          ${ROUTES.map(
            (r) =>
              `<a class="nav-link" data-route="${r.key}" href="#/${r.key}" title="${r.title}">${icon(r.icon, 17)}<span>${r.label}</span></a>`
          ).join("")}
        </nav>
      </div>
    </header>
    <div class="shell" id="view-root" tabindex="-1" aria-live="polite"></div>
    <footer class="site-footer">
      RHCSA Cloud Lab &amp; Bootcamp Studio · Red Hat Enterprise Linux 10 (Coughlan) · EX200 practice studio. Lab scripts are for your own lab VMs only.
    </footer>
  `;
}

function renderRoute() {
  const route = parseRoute();
  state.route = route;
  document.querySelectorAll(".nav-link").forEach((link) => {
    const active = link.getAttribute("data-route") === route;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  const root = document.getElementById("view-root");
  if (!root) return;
  window.scrollTo({ top: 0, behavior: "auto" });
  root.dataset.codeActionsBound = "";
  try {
    if (route === "bootcamp") renderBootcamp(root, ctx);
    else if (route === "notes") renderNotes(root, ctx);
    else if (route === "generator") renderGenerator(root, ctx);
    else renderLibrary(root, ctx);
  } catch (error) {
    console.error(error);
    root.innerHTML = `<div class="card"><h2>This view failed to load</h2><p class="subtle">${String(error && error.message ? error.message : error)}</p><p>Reload the page, or pick another view from the menu.</p></div>`;
  }
  root.focus({ preventScroll: true });
}

window.addEventListener("hashchange", renderRoute);

buildShell();
ctx.refreshScripts();
if (!location.hash) {
  history.replaceState(null, "", "#/bootcamp");
}
renderRoute();
