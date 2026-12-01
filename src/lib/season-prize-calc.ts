/**
 * Season prizes: paid to the top finishers by Top 10 Average (average of a player's best 10
 * weekly scores across the 18-week season). Pure functions only, so the grid, the mobile
 * cards and any test can share one calculation.
 */

/** Payouts for places 1-6 (TJ, Dec 2026). Places beyond the list win nothing. */
export const SEASON_PAYOUTS: readonly number[] = [800, 500, 400, 250, 150, 100];

export type PrizeConfig = {
  payouts: number[];
  /** Owner names (as written in the Google Sheet's Player column) who are not prize-eligible. */
  ineligible: string[];
  /** The projected-prize column stays hidden until the admin confirms the eligibility list. */
  show: boolean;
  /** Owners removed from this season's grid entirely (only ever people with no scores). */
  hidden: string[];
};

export const DEFAULT_PRIZE_CONFIG: PrizeConfig = { payouts: [...SEASON_PAYOUTS], ineligible: [], show: false, hidden: [] };

type PrizeRow = { name: string; top10Avg: number; weeks: number[] };

const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * What each eligible player would win if the season ended today, keyed by name. Players with no
 * scores and ineligible players are skipped. Players tied on Top 10 Avg share the combined prize
 * for the places they occupy (two players tied for 2nd split 2nd + 3rd).
 */
export function computeProjectedPrizes(rows: PrizeRow[], ineligible: string[], payouts: readonly number[] = SEASON_PAYOUTS): Map<string, number> {
  const blocked = new Set(ineligible.map(normalize));
  const ranked = rows
    .filter((row) => row.weeks.some((score) => score > 0) && !blocked.has(normalize(row.name)))
    .sort((a, b) => b.top10Avg - a.top10Avg || a.name.localeCompare(b.name));

  const prizes = new Map<string, number>();
  let place = 0;
  while (place < ranked.length && place < payouts.length) {
    let end = place + 1;
    while (end < ranked.length && ranked[end].top10Avg === ranked[place].top10Avg) end += 1;
    const pool = payouts.slice(place, end).reduce((sum, amount) => sum + amount, 0);
    const share = Math.round((pool / (end - place)) * 100) / 100;
    if (share > 0) for (let i = place; i < end; i += 1) prizes.set(ranked[i].name, share);
    place = end;
  }
  return prizes;
}

export function formatPrize(amount: number): string {
  return Number.isInteger(amount) ? `$${amount.toLocaleString()}` : `$${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
