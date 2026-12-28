/**
 * Unified Course Catalog, Position Search Index, & Repertoire Tree Graph Builder
 * Supports transpositions (Chessbook/ChessTempo superpower!) and Search by Position!
 */

import { Chess, START_FEN } from '../core/chess.js?v=20261229-prismglass1';
import { WHITE_COURSES } from './courses-white.js?v=20261229-prismglass1';
import { BLACK_COURSES } from './courses-black.js?v=20261229-prismglass1';
import { getState } from '../core/storage.js?v=20261229-prismglass1';

export const BUILTIN_COURSES = [...WHITE_COURSES, ...BLACK_COURSES];

export function getAllCourses() {
  const custom = getState().customCourses || [];
  return [...custom, ...BUILTIN_COURSES];
}

export function getCourseBySlug(slug) {
  return getAllCourses().find((c) => c.slug === slug || c.id === slug) || null;
}

export function getLinesForDepth(course, depth = 'essentials') {
  if (!course || !course.lines) return [];
  if (depth === 'full') return course.lines;
  if (depth === 'advanced') {
    const filtered = course.lines.filter((l) => l.tier === 'essentials' || l.tier === 'advanced');
    return filtered.length ? filtered : course.lines;
  }
  const essentials = course.lines.filter((l) => l.tier === 'essentials');
  return essentials.length ? essentials : course.lines.slice(0, Math.min(6, course.lines.length));
}

export function getDepthCounts(course) {
  const total = course.lines.length;
  const essentials = getLinesForDepth(course, 'essentials').length;
  const advanced = getLinesForDepth(course, 'advanced').length;
  return { essentials, advanced, full: total };
}

/**
 * Given a move sequence (e.g., ['e4', 'e5']), find all courses matching that position
 * AND count how many courses/lines play each candidate next move!
 * Powers the "Search by Position" interactive mini-board.
 */
export function searchCoursesByPosition(movesSan = []) {
  const targetChess = new Chess();
  for (const m of movesSan) {
    if (!targetChess.move(m)) break;
  }
  const targetKey = targetChess.positionKey();

  const matchingCourses = [];
  const nextMoveCounts = new Map(); // san -> { courses: Set, lines: number }

  for (const course of getAllCourses()) {
    let courseMatched = false;
    for (const line of course.lines) {
      const g = new Chess(line.fen || START_FEN);
      if (g.positionKey() === targetKey) {
        courseMatched = true;
        if (line.moves[0]) {
          const entry = nextMoveCounts.get(line.moves[0]) || { courses: new Set(), lines: 0 };
          entry.courses.add(course.id);
          entry.lines += 1;
          nextMoveCounts.set(line.moves[0], entry);
        }
      }
      for (let i = 0; i < line.moves.length; i++) {
        const played = g.move(line.moves[i]);
        if (!played) break;
        if (g.positionKey() === targetKey) {
          courseMatched = true;
          const nextSan = line.moves[i + 1];
          if (nextSan) {
            const entry = nextMoveCounts.get(nextSan) || { courses: new Set(), lines: 0 };
            entry.courses.add(course.id);
            entry.lines += 1;
            nextMoveCounts.set(nextSan, entry);
          }
        }
      }
    }
    if (courseMatched) matchingCourses.push(course);
  }

  const nextMoves = Array.from(nextMoveCounts.entries())
    .map(([san, data]) => ({ san, courseCount: data.courses.size, lineCount: data.lines }))
    .sort((a, b) => b.lineCount - a.lineCount);

  return { matchingCourses, nextMoves, fen: targetChess.fen() };
}

/**
 * Build a Transposition-Aware Repertoire Tree for a course!
 * Detects when two branches reach the exact same FEN position key via different move orders.
 */
export function buildRepertoireTree(course) {
  const root = {
    id: 'root',
    san: 'Start',
    ply: 0,
    fen: START_FEN,
    posKey: new Chess().positionKey(),
    children: [],
    lineIds: [],
    notes: [],
    transpositions: [],
  };

  const positionFirstNode = new Map();
  positionFirstNode.set(root.posKey, root);
  let nodeSeq = 1;

  for (const line of course.lines) {
    const g = new Chess(line.fen || START_FEN);
    let cur = root;
    if (!cur.lineIds.includes(line.id)) cur.lineIds.push(line.id);

    for (let ply = 0; ply < line.moves.length; ply++) {
      const san = line.moves[ply];
      const played = g.move(san);
      if (!played) break;

      let child = cur.children.find((c) => c.san === played.san);
      if (!child) {
        const posKey = g.positionKey();
        const existingPos = positionFirstNode.get(posKey);
        child = {
          id: `n-${nodeSeq++}`,
          san: played.san,
          ply: ply + 1,
          color: played.color,
          fen: g.fen(),
          posKey,
          children: [],
          lineIds: [],
          notes: [],
          transposesTo: existingPos && existingPos.id !== cur.id ? existingPos.id : null,
        };
        if (!existingPos) positionFirstNode.set(posKey, child);
        cur.children.push(child);
      }

      if (!child.lineIds.includes(line.id)) child.lineIds.push(line.id);
      if (line.notes && line.notes[ply] && !child.notes.includes(line.notes[ply])) {
        child.notes.push(line.notes[ply]);
      }
      cur = child;
    }
  }

  return { root, totalPositions: positionFirstNode.size };
}

/**
 * Compute how many moves are shared at the start of every line in a course.
 */
export function getSharedPrefixLength(course) {
  if (course.sharedPrefix && course.sharedPrefix.length) return course.sharedPrefix.length;
  if (!course.lines || course.lines.length < 2) return 0;
  let len = 0;
  const first = course.lines[0].moves;
  while (len < first.length) {
    const m = first[len];
    if (course.lines.every((l) => l.moves[len] === m)) len++;
    else break;
  }
  return len;
}
