// View 2: searchable study notes for all 23 chapters with command references.
import { chapters, chapterByNumber, filterChapters } from "../data/chapters.js";
import { dayPlanByNumber } from "../data/schedule.js";
import { icon } from "../lib/icons.js";
import { esc, rich, bindCodeActions, codeBlock } from "../lib/dom.js";

function renderBlock(block, n, si, bi) {
  if (!block || typeof block !== "object") return "";
  if (block.type === "p") return `<p>${rich(block.text)}</p>`;
  if (block.type === "cmd") {
    return codeBlock(`cmd-${n}-${si}-${bi}`, block.label || "bash", block.cmd || "", block.output || "", {
      filename: `ch${String(n).padStart(2, "0")}-section-${si + 1}-${bi + 1}.sh`,
    });
  }
  if (block.type === "table") {
    return `<div class="table-wrap"><table class="data">
      <thead><tr>${(block.headers || []).map((h) => `<th>${rich(h)}</th>`).join("")}</tr></thead>
      <tbody>${(block.rows || [])
        .map((row) => `<tr>${row.map((cell) => `<td>${rich(cell)}</td>`).join("")}</tr>`)
        .join("")}</tbody>
    </table></div>`;
  }
  if (block.type === "list") {
    const tag = block.ordered ? "ol" : "ul";
    return `<${tag}>${(block.items || []).map((item) => `<li>${rich(item)}</li>`).join("")}</${tag}>`;
  }
  if (block.type === "tip" || block.type === "warn" || block.type === "note") {
    return `<div class="callout ${block.type}">
      <strong class="callout-title">${esc(block.title || block.type)}</strong>
      <div>${rich(block.text || "")}</div>
    </div>`;
  }
  return "";
}

function renderChapter(chapter) {
  if (!chapter) {
    return `<div class="empty"><strong>No chapter selected</strong>Choose a chapter from the list, or clear the search to see all 23 chapters.</div>`;
  }
  const dayPlan = dayPlanByNumber.get(chapter.day);
  const sections = (chapter.sections || [])
    .map((section, si) => {
      const blocks = (section.blocks || []).map((block, bi) => renderBlock(block, chapter.number, si, bi)).join("");
      return `<section class="notes-section">
        <h3>${rich(section.heading || "")}</h3>
        ${blocks}
      </section>`;
    })
    .join("");
  const commands = chapter.commands || [];
  const refs = commands.length
    ? `<section class="notes-section" aria-label="Command reference">
        <h3>${icon("terminal", 17)} Command reference — Chapter ${chapter.number} (${commands.length})</h3>
        <div class="cmd-ref-list">
          ${commands
            .map((ref, i) => {
              const id = `ref-${chapter.number}-${i}`;
              return `<div class="cmd-ref">
                <div>
                  <code id="${id}">${esc(ref.cmd)}</code>
                  ${ref.desc ? `<div class="desc">${rich(ref.desc)}</div>` : ""}
                </div>
                <button type="button" class="btn small ghost" data-copy="${id}">Copy</button>
              </div>`;
            })
            .join("")}
        </div>
      </section>`
    : "";

  return `
    <article class="chapter-hero" id="chapter-article-top">
      <div class="chips" style="margin-bottom:0.35rem">
        <span class="badge day">Chapter ${chapter.number}</span>
        <span class="badge ch">Day ${chapter.day}${dayPlan ? ` · ${esc(dayPlan.shortTitle)}` : ""}</span>
        <span class="badge">${(chapter.sections || []).length} sections</span>
        <span class="badge">${commands.length} commands</span>
      </div>
      <h2>${esc(chapter.title)}</h2>
      <p>${rich(chapter.summary || "")}</p>
      ${
        chapter.objectives && chapter.objectives.length
          ? `<div class="small"><strong>What you will be able to do</strong><ul class="objectives">${chapter.objectives.map((o) => `<li>${rich(o)}</li>`).join("")}</ul></div>`
          : ""
      }
    </article>
    ${sections}
    ${refs}`;
}

export function renderNotes(root, ctx) {
  const state = ctx.state;
  if (!chapterByNumber.has(state.notes.chapter)) state.notes.chapter = 1;

  root.innerHTML = `
    <section class="hero">
      <span class="eyebrow">${icon("book", 14)} Study notes · RHEL 10</span>
      <h1>23 chapters of RHCSA study notes</h1>
      <p>Every chapter has exact RHEL 10 commands, paths and sample outputs, plus a command reference. Search across titles, explanations, commands and paths — for example <code>fstab</code>, <code>semanage</code>, <code>chmod 2770</code> or <code>Quadlet</code>.</p>
    </section>

    <div class="notes-layout">
      <aside class="notes-side" aria-label="Chapter navigation">
        <div class="notes-search">
          ${icon("search", 16)}
          <input type="search" id="notes-search" placeholder="Search all notes…" aria-label="Search the study notes" autocomplete="off" spellcheck="false" value="${esc(state.notes.query)}">
        </div>
        <div class="row spread small subtle">
          <span id="notes-count"></span>
          <button type="button" class="btn small ghost" id="notes-clear" hidden>Clear</button>
        </div>
        <div class="chapter-list" id="chapter-list" role="list"></div>
      </aside>
      <div class="notes-article" id="notes-article"></div>
    </div>
  `;

  const listEl = root.querySelector("#chapter-list");
  const articleEl = root.querySelector("#notes-article");
  const countEl = root.querySelector("#notes-count");
  const clearBtn = root.querySelector("#notes-clear");
  const searchEl = root.querySelector("#notes-search");

  function currentMatches() {
    const query = state.notes.query.trim();
    if (!query) return chapters;
    return filterChapters(query);
  }

  function renderList(matches) {
    countEl.textContent = state.notes.query.trim()
      ? `${matches.length} of ${chapters.length} chapters match`
      : `${chapters.length} chapters · grouped by day`;
    clearBtn.hidden = !state.notes.query.trim();
    if (!matches.length) {
      listEl.innerHTML = `<div class="empty" style="padding:1rem"><strong>No matches</strong>Try a shorter word or a command name such as <code>nmcli</code>.</div>`;
      return;
    }
    listEl.innerHTML = matches
      .map((chapter) => {
        const active = chapter.number === displayedNumber;
        return `<button type="button" class="chapter-item ${active ? "active" : ""}" role="listitem" data-chapter="${chapter.number}" aria-current="${active ? "true" : "false"}">
          <span class="num">${String(chapter.number).padStart(2, "0")}</span>
          <span class="ttl">${esc(chapter.title)}</span>
          <span class="day-dot">D${chapter.day}</span>
        </button>`;
      })
      .join("");
  }

  let displayedNumber = state.notes.chapter;

  function renderAll() {
    const matches = currentMatches();
    const selected = chapterByNumber.get(state.notes.chapter) || chapterByNumber.get(1);
    const displayed = state.notes.query.trim() ? matches.find((c) => c.number === state.notes.chapter) || matches[0] : selected;
    displayedNumber = displayed ? displayed.number : null;
    renderList(matches);
    articleEl.innerHTML = displayed
      ? renderChapter(displayed)
      : `<div class="empty"><strong>No chapters match “${esc(state.notes.query.trim())}”</strong>Try a command name, a path or a shorter keyword. Use Clear to see all 23 chapters.</div>`;
    bindCodeActions(root);
  }

  let searchTimer = null;
  root.oninput = (event) => {
    if (event.target !== searchEl) return;
    state.notes.query = searchEl.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderAll, 110);
  };

  root.onclick = (event) => {
    const clear = event.target.closest("#notes-clear");
    if (clear) {
      state.notes.query = "";
      searchEl.value = "";
      renderAll();
      searchEl.focus();
      return;
    }
    const item = event.target.closest(".chapter-item");
    if (!item || !root.contains(item)) return;
    const number = Number(item.getAttribute("data-chapter"));
    if (!chapterByNumber.has(number)) return;
    state.notes.chapter = number;
    renderAll();
    const top = articleEl.getBoundingClientRect().top + window.scrollY - 76;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };

  root.onkeydown = (event) => {
    if (event.target !== searchEl) return;
    if (event.key === "Escape" && state.notes.query) {
      state.notes.query = "";
      searchEl.value = "";
      renderAll();
    }
  };

  renderAll();
}
