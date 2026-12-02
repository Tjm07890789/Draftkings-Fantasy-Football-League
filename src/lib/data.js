const TOTAL_WEEKS = 18;

let cachedData = null;
let sheetCacheTime = 0;
const SHEET_CACHE_TTL = 60 * 1000; // 60 seconds

function formatNumber(value) {
  return Number.parseFloat(value.toFixed(2));
}

function getTopWeekIndexes(weeks, eligibleIndexes = weeks.map((_, index) => index)) {
  return eligibleIndexes
    .map((index) => ({ score: weeks[index] ?? 0, index }))
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.index - b.index;
    })
    .slice(0, 10)
    .map((entry) => entry.index);
}

function getScoresForIndexes(weeks, indexes) {
  return indexes.map((index) => weeks[index] ?? 0);
}

function getAverage(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// Average of a player's best `limit` scores. Once the league has played more than `limit` weeks
// (padToLimit), a player with fewer than `limit` real scores is padded with zeros so the average
// always spans exactly `limit` scores. Before that, it is just the average of the real scores.
function getTopAverage(values, limit, padToLimit = false) {
  const ranked = [...values].sort((a, b) => b - a).slice(0, limit);
  if (padToLimit) while (ranked.length < limit) ranked.push(0);
  return getAverage(ranked);
}

function getActiveWeekIndexes(rows) {
  return Array.from({ length: TOTAL_WEEKS }, (_, index) => index).filter((index) =>
    rows.some((row) => (row.weeks[index] ?? 0) > 0),
  );
}

function buildLeagueData(rawSheets) {
  const years = Object.keys(rawSheets).sort((a, b) => Number.parseInt(b, 10) - Number.parseInt(a, 10));
  const currentSeasonYear = years[0] ?? null;

  const seasons = {};

  for (const year of years) {
    const rows = rawSheets[year] ?? [];
    const activeWeekIndexes = getActiveWeekIndexes(rows);
    // Past week 10 the Top10 Avg must contain 10 scores; a missing week counts as a zero.
    const padTop10 = activeWeekIndexes.length > 10;

    seasons[year] = rows.map((row) => {
      const normalizedWeeks = row.weeks.map((score) => (typeof score === "number" ? score : 0));
      // Avg Weekly / Top10 Avg use only the weeks THIS player actually has a real score for
      // (score > 0). A week the league played but this player didn't (no entry, bye, blank cell)
      // is not a real 0 for them and must not drag their average down -- this matters most in
      // the first weeks of a season. Top10 Avg only starts dropping a genuine worst week once
      // a player has 11+ real weeks. Exception: once the league is past week 10 (padTop10),
      // Top10 Avg always spans 10 scores, padding with zeros. Keep in step with
      // src/app/api/league-data/route.ts.
      const playedWeekIndexes = activeWeekIndexes.filter((index) => (normalizedWeeks[index] ?? 0) > 0);
      const playedScores = getScoresForIndexes(normalizedWeeks, playedWeekIndexes);
      const total = normalizedWeeks.reduce((sum, score) => sum + score, 0);
      const avgWeekly = getAverage(playedScores);
      const top10Avg = getTopAverage(playedScores, 10, padTop10);

      return {
        name: row.name,
        weeks: normalizedWeeks.map((score) => formatNumber(score)),
        top10WeekIndexes: getTopWeekIndexes(normalizedWeeks, playedWeekIndexes),
        total: formatNumber(total),
        avgWeekly: formatNumber(avgWeekly),
        top10Avg: formatNumber(top10Avg),
      };
    });
  }

  return {
    years,
    currentSeasonYear,
    previousYears: years.filter((year) => year !== currentSeasonYear),
    seasons,
  };
}

export function getLeagueData() {
  // For now, fall back to static data - will be replaced with API fetch
  if (cachedData) {
    return cachedData;
  }

  try {
    const rawSheets = require('./static-data.json');
    cachedData = buildLeagueData(rawSheets);
  } catch (error) {
    console.error("DFS data load failed:", error);
    cachedData = {
      years: [],
      currentSeasonYear: null,
      previousYears: [],
      seasons: {},
    };
  }

  return cachedData;
}

// Server-side function to fetch from Google Sheets
export async function fetchLeagueDataFromSheet() {
  const now = Date.now();
  
  // Use cached data if fresh enough
  if (cachedData && (now - sheetCacheTime) < SHEET_CACHE_TTL) {
    return cachedData;
  }
  
  try {
    // Try to fetch from Google Sheets directly
    const SHEET_ID = '1BhF9CJSN3CQO_9IpSmdvxWXvoDgXvukk_h1pfv9JcQc';
    
    const [resp2024, resp2025, resp2026] = await Promise.all([
      fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=2024`, { cache: 'no-store' }),
      fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=2025`, { cache: 'no-store' }),
      fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=2026`, { cache: 'no-store' })
    ]);
    
    const csv2024 = await resp2024.text();
    const csv2025 = await resp2025.text();
    const csv2026 = await resp2026.text();
    
    console.log('Fetched sheets - 2024:', csv2024.length, '2025:', csv2025.length, '2026:', csv2026.length);
    
    const data2024 = parseSheetCSV(csv2024);
    const data2025 = parseSheetCSV(csv2025);
    const data2026 = parseSheetCSV(csv2026);
    
    console.log('Parsed - 2024:', data2024.length, '2025:', data2025.length, '2026:', data2026.length);
    
    const rawSheets = {};
    if (data2024.length > 0) rawSheets[2024] = data2024;
    if (data2025.length > 0) rawSheets[2025] = data2025;
    if (data2026.length > 0) rawSheets[2026] = data2026;
    
    console.log('Raw sheets keys:', Object.keys(rawSheets));
    
    cachedData = buildLeagueData(rawSheets);
    sheetCacheTime = now;
    return cachedData;
  } catch (error) {
    console.error("Sheet fetch failed:", error);
    // Fall back to static data
    // Fall back to static data
    return getLeagueData();
  }
}

function parseSheetCSV(csv) {
  const lines = csv.trim().split('\n');
  if (lines.length < 2) return [];
  
  const headers = lines[0].split(',').map(h => h.replace(/"/g, ''));
  const players = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.replace(/"/g, ''));
    // Support both "Name" and "Player" headers
    const nameIdx = headers.findIndex(h => 
      h.toLowerCase().includes('name') || h.toLowerCase().includes('player')
    );
    if (nameIdx === -1) continue;
    
    const name = values[nameIdx];
    if (!name) continue;
    
    const weeks = [];
    for (let j = 0; j < headers.length; j++) {
      const h = headers[j].toLowerCase();
      if (h.includes('week') || h.match(/^w\d+$/)) {
        const val = parseFloat(values[j]) || 0;
        weeks.push(val);
      }
    }
    
    if (weeks.length > 0) {
      players.push({ name, weeks });
    }
  }
  
  return players;
}
