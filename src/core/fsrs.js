/**
 * FSRS-5 (Free Spaced Repetition Scheduler v5)
 * Implements the standard 19-parameter FSRS-5 memory model for optimal opening retention.
 */

export const Rating = {
  Again: 1,
  Hard: 2,
  Good: 3,
  Easy: 4,
};

export const CardState = {
  New: 0,
  Learning: 1,
  Review: 2,
  Relearning: 3,
};

// Official FSRS-5 default parameters
const W = [
  0.40255, 1.18385, 3.173, 15.69105,
  7.1949, 0.5345, 1.4604, 0.0046,
  1.54575, 0.1192, 1.01925, 1.9395,
  0.11, 0.29605, 2.2698, 0.2315,
  2.9898, 0.51655, 0.6621,
];

const DECAY = -0.5;
const FACTOR = 19 / 81; // Ensures R(S, S) = 0.9
const DAY_MS = 24 * 60 * 60 * 1000;

export function createCard(now = Date.now()) {
  return {
    due: now,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    reps: 0,
    lapses: 0,
    state: CardState.New,
    lastReview: 0,
  };
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function initStability(rating) {
  return Math.max(0.1, W[rating - 1]);
}

function initDifficulty(rating) {
  return clamp(W[4] - Math.exp(W[5] * (rating - 1)) + 1, 1, 10);
}

export function forgettingCurve(elapsedDays, stability) {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY);
}

export function nextInterval(stability, desiredRetention = 0.9) {
  const interval = (stability / FACTOR) * (Math.pow(desiredRetention, 1 / DECAY) - 1);
  return Math.max(1, Math.round(interval));
}

function nextDifficulty(d, rating) {
  const delta = -W[6] * (rating - 3);
  const damped = d + delta * ((10 - d) / 9);
  // Mean reversion toward D0(Easy)
  const d0Easy = initDifficulty(Rating.Easy);
  return clamp(W[7] * d0Easy + (1 - W[7]) * damped, 1, 10);
}

function nextRecallStability(d, s, r, rating) {
  const hardPenalty = rating === Rating.Hard ? W[15] : 1;
  const easyBonus = rating === Rating.Easy ? W[16] : 1;
  return (
    s *
    (1 +
      Math.exp(W[8]) *
        (11 - d) *
        Math.pow(s, -W[9]) *
        (Math.exp((1 - r) * W[10]) - 1) *
        hardPenalty *
        easyBonus)
  );
}

function nextForgetStability(d, s, r) {
  return Math.min(
    s,
    W[11] *
      Math.pow(d, -W[12]) *
      (Math.pow(s + 1, W[13]) - 1) *
      Math.exp((1 - r) * W[14])
  );
}

function shortTermStability(s, rating) {
  return s * Math.exp(W[17] * (rating - 3 + W[18]));
}

export function reviewCard(card, rating, now = Date.now(), desiredRetention = 0.9) {
  const c = { ...card };
  const elapsedDays = c.lastReview > 0 ? Math.max(0, (now - c.lastReview) / DAY_MS) : 0;
  c.elapsedDays = elapsedDays;
  c.lastReview = now;
  c.reps += 1;

  if (c.state === CardState.New) {
    c.difficulty = initDifficulty(rating);
    c.stability = initStability(rating);
    if (rating === Rating.Again) {
      c.lapses += 1;
      c.state = CardState.Learning;
      c.scheduledDays = 0;
      c.due = now + 5 * 60 * 1000; // 5 minutes
    } else if (rating === Rating.Hard) {
      c.state = CardState.Learning;
      c.scheduledDays = 0;
      c.due = now + 30 * 60 * 1000; // 30 minutes
    } else {
      c.state = CardState.Review;
      const days = nextInterval(c.stability, desiredRetention);
      c.scheduledDays = days;
      c.due = now + days * DAY_MS;
    }
    return c;
  }

  const r = forgettingCurve(elapsedDays, c.stability);
  const newD = nextDifficulty(c.difficulty, rating);

  let newS;
  if (elapsedDays < 1) {
    newS = shortTermStability(c.stability, rating);
  } else if (rating === Rating.Again) {
    newS = Math.max(0.1, nextForgetStability(c.difficulty, c.stability, r));
  } else {
    newS = nextRecallStability(c.difficulty, c.stability, r, rating);
  }

  c.difficulty = newD;
  c.stability = Math.max(0.1, newS);

  if (rating === Rating.Again) {
    c.lapses += 1;
    c.state = CardState.Relearning;
    c.scheduledDays = 0;
    c.due = now + 10 * 60 * 1000; // 10 minutes
  } else {
    c.state = CardState.Review;
    const days = nextInterval(c.stability, desiredRetention);
    c.scheduledDays = days;
    c.due = now + days * DAY_MS;
  }

  return c;
}

export function getRetrievability(card, now = Date.now()) {
  if (!card || card.state === CardState.New || card.stability <= 0) return 0;
  const elapsedDays = card.lastReview > 0 ? Math.max(0, (now - card.lastReview) / DAY_MS) : 0;
  return forgettingCurve(elapsedDays, card.stability);
}

export function isCardDue(card, now = Date.now()) {
  if (!card) return false;
  return card.due <= now;
}

export function formatInterval(days) {
  if (days <= 0) return 'Soon';
  if (days === 1) return '1 day';
  if (days < 30) return `${days} days`;
  const months = Math.round(days / 30);
  return months === 1 ? '1 month' : `${months} months`;
}

/**
 * Derive an automatic FSRS rating from a practice attempt:
 * 0 mistakes & 0 hints -> Easy (fast) or Good
 * 1 mistake or hint -> Hard
 * 2+ mistakes -> Again
 */
export function ratingFromAttempt({ mistakes = 0, hints = 0, avgMoveMs = 4000 }) {
  if (mistakes === 0 && hints === 0) {
    return avgMoveMs < 2600 ? Rating.Easy : Rating.Good;
  }
  if (mistakes + hints === 1) return Rating.Hard;
  return Rating.Again;
}
