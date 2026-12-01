import { neon } from "@neondatabase/serverless";
import { DEFAULT_PRIZE_CONFIG, SEASON_PAYOUTS, type PrizeConfig } from "./season-prize-calc";

/** Reads the admin-managed eligibility list (table `football_season_prize_config`, written by the
 *  admin dashboard). Any failure -- missing table, no row, no DATABASE_URL -- falls back to the
 *  safe default: prizes hidden, so a wrong prize can never show up by accident. */
export async function fetchSeasonPrizeConfig(season: number): Promise<PrizeConfig> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !Number.isFinite(season)) return DEFAULT_PRIZE_CONFIG;
  try {
    const sql = neon(databaseUrl);
    const rows = (await sql`SELECT ineligible, show_projected FROM football_season_prize_config WHERE season = ${season} LIMIT 1`) as Array<{
      ineligible: unknown;
      show_projected: boolean;
    }>;
    if (!rows.length) return DEFAULT_PRIZE_CONFIG;
    const raw = rows[0].ineligible;
    const list = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
      payouts: [...SEASON_PAYOUTS],
      ineligible: Array.isArray(list) ? list.filter((name): name is string => typeof name === "string") : [],
      show: Boolean(rows[0].show_projected),
    };
  } catch {
    return DEFAULT_PRIZE_CONFIG;
  }
}
