import { DFSApp } from "@/components/dfs-app";
import { fetchLeagueDataFromSheet } from "@/lib/data";
import { fetchSeasonPrizeConfig } from "@/lib/season-prize-config";

export const dynamic = "force-dynamic";

export default async function LeaguePage() {
  const leagueData = await fetchLeagueDataFromSheet();
  const prizeConfig = await fetchSeasonPrizeConfig(Number(leagueData.currentSeasonYear));
  // Owners the admin removed from this year's grid (never anyone with scores). Applied before the
  // app sees the rows so the participant count, pool and every view agree.
  const currentYear = leagueData.currentSeasonYear;
  if (currentYear && prizeConfig.hidden.length) {
    const hidden = new Set(prizeConfig.hidden.map((name) => name.trim().toLowerCase()));
    leagueData.seasons[currentYear] = (leagueData.seasons[currentYear] ?? []).filter(
      (row: { name: string; weeks: number[] }) => !(hidden.has(row.name.trim().toLowerCase()) && !row.weeks.some((score) => score > 0)),
    );
  }
  return <DFSApp data={leagueData} prizeConfig={prizeConfig} />;
}
