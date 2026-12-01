import { DFSApp } from "@/components/dfs-app";
import { fetchLeagueDataFromSheet } from "@/lib/data";
import { fetchSeasonPrizeConfig } from "@/lib/season-prize-config";

export const dynamic = "force-dynamic";

export default async function LeaguePage() {
  const leagueData = await fetchLeagueDataFromSheet();
  const prizeConfig = await fetchSeasonPrizeConfig(Number(leagueData.currentSeasonYear));
  return <DFSApp data={leagueData} prizeConfig={prizeConfig} />;
}
