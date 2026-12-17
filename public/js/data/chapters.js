import { chaptersPart1 } from "./chapters-part1.js";
import { chaptersPart2 } from "./chapters-part2.js";
import { chaptersPart3 } from "./chapters-part3.js";

export const chapters = [...chaptersPart1, ...chaptersPart2, ...chaptersPart3].sort((a, b) => a.number - b.number);

export const chapterByNumber = new Map(chapters.map((chapter) => [chapter.number, chapter]));

function collectStrings(value, out) {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
}

const searchIndex = new Map(
  chapters.map((chapter) => {
    const strings = [];
    collectStrings(
      {
        title: chapter.title,
        shortTitle: chapter.shortTitle,
        summary: chapter.summary,
        day: `day ${chapter.day}`,
        chapter: `chapter ${chapter.number} ch ${chapter.number}`,
        objectives: chapter.objectives,
        sections: chapter.sections,
        commands: chapter.commands,
      },
      strings
    );
    return [chapter.number, strings.join(" \n ").toLowerCase()];
  })
);

export function chapterMatches(chapterNumber, query) {
  const tokens = String(query || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) return true;
  const haystack = searchIndex.get(chapterNumber) || "";
  return tokens.every((token) => haystack.includes(token));
}

export function filterChapters(query) {
  return chapters.filter((chapter) => chapterMatches(chapter.number, query));
}

export function chaptersForDay(day) {
  return chapters.filter((chapter) => chapter.day === day);
}

export function normalizeChapterNumber(value) {
  const n = Number(value);
  return Number.isInteger(n) && chapterByNumber.has(n) ? n : null;
}
