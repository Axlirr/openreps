/**
 * Personal bests — definitions only.
 *
 * OpenReps is local-first and has no server leaderboard, so there are no
 * other players here and no benchmark scores. Every number shown on the
 * "My progress" page comes from the player's own saved state
 * (see src/views/leaderboards.js); this file only describes what each
 * personal best means and where to go to improve it.
 */

export const PERSONAL_BESTS = [
  {
    id: 'drill',
    title: 'Drill best',
    unit: 'moves in a row',
    emptyLine: 'No drill run yet. Drill asks for your moves again and again until they are automatic.',
    actionLabel: 'Start a drill',
    mode: 'drill',
  },
  {
    id: 'time',
    title: 'Time trial best',
    unit: 'points in 60 seconds',
    emptyLine: 'No time trial yet. You get 60 seconds to play as many correct moves as you can.',
    actionLabel: 'Start a time trial',
    mode: 'time',
  },
  {
    id: 'streak',
    title: 'Day streak',
    unit: 'days in a row',
    emptyLine: 'No streak yet. Learn or review one line today to start day one.',
    actionLabel: 'Start training',
    href: '#/',
  },
  {
    id: 'endgames',
    title: 'Endgames',
    unit: 'won',
    emptyLine: 'No endgames played yet. Practice winning with only a few pieces left.',
    actionLabel: 'Play endgames',
    href: '#/endgames',
  },
];
