const ADMIN_CODE = "padel26/27";
const PENALTY_GAMES = 2;
const COMPETITION_START_DATE = "2026-10-01";
const GITHUB_API_URL = "https://api.github.com/repos/dfence/padel/contents/data/league-state.json";
// New competition starts here — frequency history only counts rounds from this date onward.
const NEW_COMPETITION_START_DATE = "2026-12-17";

const defaultState = {
  players: [
    { id: "philip", name: "Philip" },
    { id: "tom", name: "Tom" },
    { id: "carl", name: "Carl" },
    { id: "ben", name: "Ben" },
    { id: "geert", name: "Geert" },
    { id: "wesley", name: "Wesley" },
    { id: "stefan", name: "Stefan" },
    { id: "michel", name: "Michel" }
  ],
  rounds: [],
  roundType: "auto"
};

const DEFAULT_PLAYER_ORDER = defaultState.players.map((player) => player.id);

let state = structuredClone(defaultState);
let activeSubContext = null;
let isAdmin = false;
let isLoaded = false;
let hasUnsavedChanges = false;
let savedStateSnapshot = null;

const els = {
  adminToggle: document.querySelector("#admin-toggle"),
  adminState: document.querySelector("#admin-state"),
  leaderName: document.querySelector("#leader-name"),
  nextRoundButton: document.querySelector("#next-round-button"),
  nextDate: document.querySelector("#next-date"),
  roundCount: document.querySelector("#round-count"),
  leaderboard: document.querySelector("#leaderboard"),
  leaderboardCards: document.querySelector("#leaderboard-cards"),
  playersList: document.querySelector("#players-list"),
  savePlayers: document.querySelector("#save-players"),
  rounds: document.querySelector("#upcoming-rounds"),
  generateRound: document.querySelector("#generate-round"),
  storageState: document.querySelector("#storage-state"),
  exportData: document.querySelector("#export-data"),
  exportLog: document.querySelector("#export-log"),
  importData: document.querySelector("#import-data"),
  publishData: document.querySelector("#publish-data"),
  githubToken: document.querySelector("#github-token"),
  connectGitHub: document.querySelector("#connect-github"),
  disconnectGitHub: document.querySelector("#disconnect-github"),
  githubStatus: document.querySelector("#github-status"),
  subDialog: document.querySelector("#sub-dialog"),
  subPlayer: document.querySelector("#sub-player"),
  subName: document.querySelector("#sub-name"),
  nextRoundDialog: document.querySelector("#next-round-dialog"),
  nextRoundKind: document.querySelector("#next-round-kind"),
  nextRoundTitle: document.querySelector("#next-round-title"),
  nextRoundDetails: document.querySelector("#next-round-details")
};

async function loadState() {
  try {
    const loadedState = await loadStaticState();
    state = normalizeLoadedState(loadedState);
    savedStateSnapshot = structuredClone(state);
  } catch (error) {
    console.warn("Centrale data laden mislukt", error);
    state = structuredClone(defaultState);
    savedStateSnapshot = null;
  } finally {
    isLoaded = true;
  }
}

function normalizeLoadedState(loadedState) {
  if (!loadedState || !Array.isArray(loadedState.players) || loadedState.players.length !== 8) {
    return structuredClone(defaultState);
  }

  return {
    players: orderedPlayersOrCurrent(loadedState.players),
    rounds: migrateRoundsToHalves(loadedState.rounds || []),
    roundType: loadedState.roundType || "auto"
  };
}

function migrateRoundsToHalves(rounds) {
  return rounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => {
      // Already in new format: ensure twoHalves flag exists (default false for safety)
      if (match.scoreA_H1 !== undefined) {
        return {
          ...match,
          twoHalves: match.twoHalves === true
        };
      }
      // Legacy single-half match: migrate score into H1, mark as single-half
      return {
        ...match,
        twoHalves: false,
        scoreA_H1: match.scoreA ?? "",
        scoreB_H1: match.scoreB ?? "",
        scoreA_H2: "",
        scoreB_H2: "",
        teamA_H2: [],
        teamB_H2: [],
        scoreA: undefined,
        scoreB: undefined
      };
    })
  }));
}

function orderedPlayersOrCurrent(players) {
  const playersById = new Map(players.map((player) => [player.id, player]));
  const hasSamePlayers = DEFAULT_PLAYER_ORDER.every((id) => playersById.has(id));
  if (!hasSamePlayers) return players;
  return DEFAULT_PLAYER_ORDER.map((id) => playersById.get(id));
}

async function loadStaticState() {
  const response = await fetch("data/league-state.json", { cache: "no-store" });
  if (!response.ok) return structuredClone(defaultState);
  return response.json();
}

async function saveState() {
  hasUnsavedChanges = true;
  return true;
}

function updatePublishStatus() {
  const token = localStorage.getItem("padel-github-token");
  els.githubStatus.textContent = token ? "Gekoppeld op dit apparaat" : "Niet gekoppeld";
  els.publishData.textContent = hasUnsavedChanges ? "Opslaan op website (wijzigingen)" : "Opslaan op website";
}

function githubHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28"
  };
}

function decodeBase64Utf8(content) {
  const binary = atob(content.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

function encodeBase64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

async function connectGitHub() {
  const token = els.githubToken.value.trim();
  if (!token) { alert("Plak eerst je GitHub-token."); return; }
  els.connectGitHub.disabled = true;
  els.githubStatus.textContent = "Verbinding controleren...";
  try {
    const response = await fetch(`${GITHUB_API_URL}?ref=main`, { headers: githubHeaders(token), cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403
      ? "GitHub heeft het token geweigerd. Controleer de Contents lees- en schrijfrechten."
      : `GitHub antwoordde met fout ${response.status}.`);
    localStorage.setItem("padel-github-token", token);
    els.githubToken.value = "";
    updatePublishStatus();
    alert("Apparaat gekoppeld. Je kunt uitslagen nu rechtstreeks opslaan op de website.");
  } catch (error) {
    els.githubStatus.textContent = "Koppelen mislukt";
    alert(error.message);
  } finally {
    els.connectGitHub.disabled = false;
  }
}

async function publishState() {
  if (!isAdmin) return;
  const token = localStorage.getItem("padel-github-token");
  if (!token) { alert("Koppel dit apparaat eerst aan GitHub in het onderdeel Website koppelen."); return; }
  els.publishData.disabled = true;
  els.publishData.textContent = "Opslaan...";
  try {
    const headers = githubHeaders(token);
    const response = await fetch(`${GITHUB_API_URL}?ref=main`, { headers, cache: "no-store" });
    if (!response.ok) throw new Error(`GitHub kon de huidige competitiegegevens niet lezen (fout ${response.status}).`);
    const file = await response.json();
    const remoteState = normalizeLoadedState(JSON.parse(decodeBase64Utf8(file.content)));
    if (!savedStateSnapshot) {
      throw new Error("De huidige stand is niet goed geladen. Vernieuw de pagina en probeer opnieuw.");
    }
    if (JSON.stringify(remoteState) !== JSON.stringify(savedStateSnapshot)) {
      throw new Error("De website is sinds het laden op een ander apparaat bijgewerkt. Vernieuw deze pagina eerst zodat je die wijzigingen niet overschrijft.");
    }
    const content = `${JSON.stringify(state, null, 2)}\n`;
    const putResponse = await fetch(GITHUB_API_URL, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `Update padelcompetitie ${new Date().toISOString().slice(0, 10)}`,
        content: encodeBase64Utf8(content),
        sha: file.sha,
        branch: "main"
      })
    });
    if (!putResponse.ok) {
      const details = await putResponse.json().catch(() => ({}));
      throw new Error(details.message || `Opslaan bij GitHub mislukt (fout ${putResponse.status}).`);
    }
    savedStateSnapshot = structuredClone(state);
    hasUnsavedChanges = false;
    updatePublishStatus();
    alert("Opgeslagen op GitHub. De website wordt nu bijgewerkt.");
  } catch (error) {
    alert(error.message);
  } finally {
    updatePublishStatus();
  }
}

function playerName(id) {
  return state.players.find((player) => player.id === id)?.name || "Onbekend";
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat("nl-BE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(`${dateString}T12:00:00`));
}

function addWeeks(dateString, weeks) {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}

function nextRoundDate() {
  // New competition: base the date on the new competition start date.
  return NEW_COMPETITION_START_DATE;
}

function hasCompleteScore(match) {
  const h1Complete = match.scoreA_H1 !== "" && match.scoreB_H1 !== "";
  // Legacy single-half match: only H1 is required.
  if (match.twoHalves !== true) {
    return h1Complete;
  }
  // Two-halves match: both halves must be complete, and H2 teams must be chosen.
  const h2Complete = match.scoreA_H2 !== "" && match.scoreB_H2 !== "";
  const h2TeamsChosen = teamHasTwoPlayers(match.teamA_H2) && teamHasTwoPlayers(match.teamB_H2);
  return h1Complete && h2Complete && h2TeamsChosen;
}

function teamHasTwoPlayers(team) {
  return Array.isArray(team) && team.length === 2 && Boolean(team[0]) && Boolean(team[1]);
}

function getNextRoundInfo() {
  // Only look for an open (unscored) round within the NEW competition.
  // Old-competition rounds (including the unscored 2026-12-10 round) are archived.
  const openRound = [...state.rounds]
    .filter((round) => round.date >= NEW_COMPETITION_START_DATE)
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((round) => round.matches.some((match) => !hasCompleteScore(match)));

  if (openRound) {
    return {
      round: openRound,
      status: "Gepland"
    };
  }

  return {
    round: createRound(nextRoundDate(), roundKindForNext()),
    status: "Preview"
  };
}

function computeStats() {
  const orderIndex = new Map(state.players.map((player, index) => [player.id, index]));
  const stats = new Map(
    state.players.map((player) => [
      player.id,
      {
        id: player.id,
        name: player.name,
        games: 0,
        matches: 0,
        early: 0,
        late: 0,
        penalties: 0
      }
    ])
  );

  // Scoreboard is for the NEW competition only — old-competition rounds
  // (archived in data/league-state.json) are excluded here.
  const scoredRounds = state.rounds.filter((round) => round.date >= NEW_COMPETITION_START_DATE);

  for (const round of scoredRounds) {
    for (const match of round.matches) {
      const isTwoHalves = match.twoHalves === true;
      const scoreA_H1 = Number(match.scoreA_H1);
      const scoreB_H1 = Number(match.scoreB_H1);
      const scoreA_H2 = Number(match.scoreA_H2);
      const scoreB_H2 = Number(match.scoreB_H2);

      const h1Complete =
        match.scoreA_H1 !== "" &&
        match.scoreB_H1 !== "" &&
        Number.isFinite(scoreA_H1) &&
        Number.isFinite(scoreB_H1);

      const h2Complete =
        match.scoreA_H2 !== "" &&
        match.scoreB_H2 !== "" &&
        Number.isFinite(scoreA_H2) &&
        Number.isFinite(scoreB_H2) &&
        teamHasTwoPlayers(match.teamA_H2) &&
        teamHasTwoPlayers(match.teamB_H2);

      const hasScore = isTwoHalves ? (h1Complete && h2Complete) : h1Complete;

      // Count matches and time slots from H1 (H1 teams are fixed)
      for (const playerId of [...(match.teamA || []), ...(match.teamB || [])]) {
        const row = stats.get(playerId);
        if (!row) continue;
        row.matches += hasScore ? 1 : 0;
        if (match.time === "19:00") row.early += 1;
        if (match.time === "20:30") row.late += 1;
      }

      if (!hasScore) continue;

      // Add H1 scores (no penalty here; penalty applied once per match below)
      addTeamScore(stats, match.teamA || [], scoreA_H1);
      addTeamScore(stats, match.teamB || [], scoreB_H1);

      // Add H2 scores for two-halves matches
      if (isTwoHalves) {
        addTeamScore(stats, match.teamA_H2 || [], scoreA_H2);
        addTeamScore(stats, match.teamB_H2 || [], scoreB_H2);
      }

      // Apply the whole-match penalty once per substituted fixed player
      applyMatchPenalties(stats, match.substitutes || {});
    }
  }

  return [...stats.values()].sort((a, b) => {
    if (b.games !== a.games) return b.games - a.games;
    if (a.matches !== b.matches) return a.matches - b.matches;
    if (orderIndex.get(a.id) !== orderIndex.get(b.id)) {
      return orderIndex.get(a.id) - orderIndex.get(b.id);
    }
    return a.name.localeCompare(b.name);
  });
}

function addTeamScore(stats, team, score) {
  for (const playerId of team) {
    const row = stats.get(playerId);
    if (!row) continue;
    row.games += score;
  }
}

function applyMatchPenalties(stats, substitutes) {
  for (const playerId of Object.keys(substitutes || {})) {
    const row = stats.get(playerId);
    if (!row) continue;
    row.games -= PENALTY_GAMES;
    row.penalties += PENALTY_GAMES;
  }
}

function roundKindForNext() {
  if (state.roundType !== "auto") return state.roundType;
  // Pattern is based on the total number of rounds (old + new), as per D10.
  return state.rounds.length % 3 === 0 ? "full" : "split";
}

// --- Frequency engine (Phase A) ---

/**
 * Build pair frequency maps from all rounds in the NEW competition only.
 * Returns { teamed: Map<string, number>, opposed: Map<string, number> }
 * where each key is a pair "playerA|playerB" (alphabetically sorted).
 */
function buildPairFrequency() {
  const teamed = new Map();
  const opposed = new Map();

  // Only count rounds from the new competition start date onward
  const newRounds = state.rounds.filter((round) => round.date >= NEW_COMPETITION_START_DATE);

  for (const round of newRounds) {
    for (const match of round.matches) {
      // Only count H1 teams (fixed teams decided by program)
      const teamA = match.teamA || [];
      const teamB = match.teamB || [];

      // Count teamed pairs within each team
      if (teamA.length === 2) incrementPairCount(teamed, teamA[0], teamA[1]);
      if (teamB.length === 2) incrementPairCount(teamed, teamB[0], teamB[1]);

      // Count opposed pairs between teams
      for (const a of teamA) {
        for (const b of teamB) incrementPairCount(opposed, a, b);
      }
    }
  }

  return { teamed, opposed };
}

function incrementPairCount(map, playerA, playerB) {
  const key = [playerA, playerB].sort().join("|");
  map.set(key, (map.get(key) || 0) + 1);
}

function getPairCount(map, playerA, playerB) {
  const key = [playerA, playerB].sort().join("|");
  return map.get(key) || 0;
}

/**
 * Compute cost for a pairing arrangement.
 * Cost is a tuple { opposed, teamed } for comparison: lower opposed first, then lower teamed.
 */
function computePairingCost(matches, freq) {
  let opposed = 0;
  let teamed = 0;

  for (const match of matches) {
    const teamA = match.teamA;
    const teamB = match.teamB;

    // Teamed pairs (within each team)
    teamed += getPairCount(freq.teamed, teamA[0], teamA[1]);
    teamed += getPairCount(freq.teamed, teamB[0], teamB[1]);

    // Opposed pairs (between teams)
    opposed += getPairCount(freq.opposed, teamA[0], teamB[0]);
    opposed += getPairCount(freq.opposed, teamA[0], teamB[1]);
    opposed += getPairCount(freq.opposed, teamA[1], teamB[0]);
    opposed += getPairCount(freq.opposed, teamA[1], teamB[1]);
  }

  return { opposed, teamed };
}

/**
 * Compare two cost tuples: lower opposed first, then lower teamed.
 * Returns negative if a < b, positive if a > b, 0 if equal.
 */
function compareCost(a, b) {
  if (a.opposed !== b.opposed) return a.opposed - b.opposed;
  return a.teamed - b.teamed;
}

/**
 * Enumerate all ways to split 8 players into 2 matches of 2 teams of 2.
 * Returns array of { matches: [{teamA, teamB}, {teamA, teamB}] }.
 */
function generateAllPairingArrangements(players) {
  const arrangements = [];
  const playerIds = players.map((p) => p.id);

  // Generate all ways to partition 8 players into 2 groups of 4
  const groupPairs = partitionIntoTwoGroups(playerIds, 4);

  for (const [group1, group2] of groupPairs) {
    // For each group of 4, generate all ways to partition into 2 teams of 2
    const teams1 = partitionIntoTwoTeams(group1);
    const teams2 = partitionIntoTwoTeams(group2);

    for (const [teamA1, teamB1] of teams1) {
      for (const [teamA2, teamB2] of teams2) {
        arrangements.push({
          matches: [
            { teamA: teamA1, teamB: teamB1 },
            { teamA: teamA2, teamB: teamB2 }
          ]
        });
      }
    }
  }

  // Deduplicate: since matches are unordered and teams within a match are unordered,
  // we normalize each arrangement and deduplicate.
  const seen = new Set();
  const unique = [];

  for (const arr of arrangements) {
    const key = normalizeArrangement(arr.matches);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(arr);
    }
  }

  return unique;
}

/**
 * Partition a list of players into two groups of the specified size.
 * Returns array of [group1, group2] tuples.
 */
function partitionIntoTwoGroups(players, groupSize) {
  if (players.length !== groupSize * 2) return [];

  const result = [];
  const first = players[0];
  const rest = players.slice(1);

  // Choose groupSize-1 more players for group1 (first player is always in group1)
  function chooseGroup1(remaining, count) {
    if (count === 0) {
      // group1 is complete, group2 is what's left
      const group1 = [first]; // placeholder, will be filled
      return [group1, remaining];
    }

    const results = [];
    for (let i = 0; i < remaining.length; i++) {
      const next = remaining[i];
      const afterNext = remaining.slice(i + 1);
      const subResults = chooseGroup1WithRest(afterNext, count - 1, [next]);
      for (const subResult of subResults) {
        results.push(subResult);
      }
    }
    return results;
  }

  function chooseGroup1WithRest(remaining, count, chosen) {
    if (count === 0) {
      const group1 = [first, ...chosen];
      const group2 = [...remaining];
      return [[group1, group2]];
    }

    const results = [];
    for (let i = 0; i < remaining.length; i++) {
      const next = remaining[i];
      const afterNext = remaining.slice(i + 1);
      const subResults = chooseGroup1WithRest(afterNext, count - 1, [...chosen, next]);
      for (const subResult of subResults) {
        results.push(subResult);
      }
    }
    return results;
  }

  return chooseGroup1(rest, groupSize - 1);
}

/**
 * Partition 4 players into two teams of 2.
 * Returns array of [teamA, teamB] tuples.
 */
function partitionIntoTwoTeams(players) {
  if (players.length !== 4) return [];

  const [p1, p2, p3, p4] = players;
  // Possible pairings: (p1p2 vs p3p4), (p1p3 vs p2p4), (p1p4 vs p2p3)
  return [
    [[p1, p2], [p3, p4]],
    [[p1, p3], [p2, p4]],
    [[p1, p4], [p2, p3]]
  ];
}

/**
 * Normalize an arrangement for deduplication.
 * Sort teams within each match, sort matches, sort players within teams.
 */
function normalizeArrangement(matches) {
  const normalized = matches.map((match) => {
    const teamA = [...match.teamA].sort();
    const teamB = [...match.teamB].sort();
    // Sort teams so teamA < teamB lexicographically
    const teamAStr = teamA.join(",");
    const teamBStr = teamB.join(",");
    return teamAStr < teamBStr
      ? [teamAStr, teamBStr]
      : [teamBStr, teamAStr];
  });

  // Sort matches
  normalized.sort();

  return normalized.flat().join(";");
}

/**
 * Generate pairings based on frequency logic.
 * Finds the arrangement that minimizes opposed pairs first, then teamed pairs.
 */
function generatePairingsByFrequency() {
  const freq = buildPairFrequency();
  const arrangements = generateAllPairingArrangements(state.players);

  let bestArrangement = null;
  let bestCost = null;

  for (const arr of arrangements) {
    const cost = computePairingCost(arr.matches, freq);
    if (bestCost === null || compareCost(cost, bestCost) < 0) {
      bestCost = cost;
      bestArrangement = arr;
    }
  }

  return bestArrangement.matches;
}

/**
 * Generate pairings with Ben and Geert constrained to the same match.
 * Used for the one-off constraint in the first new round.
 * Returns { matches: [{teamA, teamB}, {teamA, teamB}], benGeertMatchIndex: 0|1 }.
 */
function generatePairingsWithBenGeertConstraint() {
  const freq = buildPairFrequency();
  const arrangements = generateAllPairingArrangements(state.players);

  // Filter arrangements where Ben and Geert are in the same match
  const validArrangements = arrangements.filter((arr) => {
    for (const match of arr.matches) {
      const players = [...match.teamA, ...match.teamB];
      if (players.includes("ben") && players.includes("geert")) {
        return true;
      }
    }
    return false;
  });

  if (validArrangements.length === 0) {
    // Fallback: if no valid arrangement exists, use the normal frequency logic
    return { matches: generatePairingsByFrequency(), benGeertMatchIndex: null };
  }

  // Find the best arrangement among the valid ones
  let bestArrangement = null;
  let bestCost = null;

  for (const arr of validArrangements) {
    const cost = computePairingCost(arr.matches, freq);
    if (bestCost === null || compareCost(cost, bestCost) < 0) {
      bestCost = cost;
      bestArrangement = arr;
    }
  }

  // Find which match index Ben and Geert are in
  let benGeertMatchIndex = null;
  for (let i = 0; i < bestArrangement.matches.length; i++) {
    const match = bestArrangement.matches[i];
    const players = [...match.teamA, ...match.teamB];
    if (players.includes("ben") && players.includes("geert")) {
      benGeertMatchIndex = i;
      break;
    }
  }

  return { matches: bestArrangement.matches, benGeertMatchIndex };
}

function earlyLoad(match, statsById) {
  return [...match.teamA, ...match.teamB].reduce((sum, playerId) => {
    return sum + (statsById.get(playerId)?.early || 0);
  }, 0);
}

/**
 * Compute timing cost for split rounds, factoring in player preferences.
 * Preferences: Philip prefers 19:00 (early), Geert prefers 20:30 (late).
 * Cost is a tuple { earlyLoad, preferencePenalty } for comparison:
 * - Lower earlyLoad first (balance 19:00 appearances)
 * - Then lower preferencePenalty (honor preferences)
 */
function computeTimingCost(matches, statsById) {
  // matches[0] is early (19:00), matches[1] is late (20:30)
  const earlyMatch = matches[0];
  const lateMatch = matches[1];

  // Early load: sum of 19:00 appearances in the early match
  const earlyLoadValue = earlyLoad(earlyMatch, statsById);

  // Preference penalty: penalize if Philip is in late match or Geert is in early match
  let preferencePenalty = 0;
  const earlyPlayers = [...earlyMatch.teamA, ...earlyMatch.teamB];
  const latePlayers = [...lateMatch.teamA, ...lateMatch.teamB];

  // Philip (philip) prefers 19:00 → penalize if in late match
  if (latePlayers.includes("philip")) preferencePenalty += 10;

  // Geert (geert) prefers 20:30 → penalize if in early match
  if (earlyPlayers.includes("geert")) preferencePenalty += 10;

  return { earlyLoad: earlyLoadValue, preferencePenalty };
}

/**
 * Compare two timing cost tuples: lower earlyLoad first, then lower preferencePenalty.
 */
function compareTimingCost(a, b) {
  if (a.earlyLoad !== b.earlyLoad) return a.earlyLoad - b.earlyLoad;
  return a.preferencePenalty - b.preferencePenalty;
}

/**
 * Check if this is the first round of the new competition.
 * Returns true if there are no rounds with date >= NEW_COMPETITION_START_DATE.
 */
function isFirstNewRound() {
  return !state.rounds.some((round) => round.date >= NEW_COMPETITION_START_DATE);
}

/**
 * Find the best arrangement for split rounds, factoring in timing preferences.
 * Returns the index of the match that should be early (19:00).
 */
function findBestSplitArrangement(matches, statsById) {
  // Try both arrangements: matches[0] early vs matches[1] early
  const arrangement1 = [matches[0], matches[1]]; // matches[0] early
  const arrangement2 = [matches[1], matches[0]]; // matches[1] early

  const cost1 = computeTimingCost(arrangement1, statsById);
  const cost2 = computeTimingCost(arrangement2, statsById);

  // Return 0 if arrangement1 is better, 1 if arrangement2 is better
  return compareTimingCost(cost1, cost2) <= 0 ? 0 : 1;
}

async function generateRound() {
  if (!isAdmin) return;
  const kind = roundKindForNext();
  state.rounds.unshift(createRound(nextRoundDate(), kind));
  await saveState();
  render();
}

function createRound(date, kind) {
  const statsById = new Map(computeStats().map((row) => [row.id, row]));

  // Check if this is the first new round (one-off Ben/Geert constraint)
  const isFirstRound = isFirstNewRound();
  let pairings;
  let benGeertMatchIndex = null;

  if (isFirstRound && kind === "split") {
    // One-off constraint: Ben and Geert must be in the 20:30 match
    const result = generatePairingsWithBenGeertConstraint();
    pairings = result.matches;
    benGeertMatchIndex = result.benGeertMatchIndex;
  } else {
    pairings = generatePairingsByFrequency();
  }

  let matches = pairings.map((pairing, index) => ({
    id: crypto.randomUUID(),
    time: "19:00",
    court: index + 1,
    twoHalves: true,
    teamA: pairing.teamA,
    teamB: pairing.teamB,
    scoreA_H1: "",
    scoreB_H1: "",
    scoreA_H2: "",
    scoreB_H2: "",
    teamA_H2: [],
    teamB_H2: [],
    substitutes: {}
  }));

  if (kind === "split") {
    if (isFirstRound && benGeertMatchIndex !== null) {
      // Force Ben/Geert match to 20:30, other match to 19:00
      matches = matches.map((match, index) => ({
        ...match,
        time: index === benGeertMatchIndex ? "20:30" : "19:00"
      }));
    } else {
      // Use timing cost function to decide which match gets 19:00
      const earlyIndex = findBestSplitArrangement(matches, statsById);
      matches = matches.map((match, index) => ({
        ...match,
        time: index === earlyIndex ? "19:00" : "20:30"
      }));
    }

    // Sort by time and reassign courts
    matches = matches
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((match, index) => ({
        ...match,
        court: index + 1
      }));
  }

  return {
    id: crypto.randomUUID(),
    date,
    kind,
    matches
  };
}

function render() {
  if (!isLoaded) return;
  const stats = computeStats();
  document.body.classList.toggle("is-admin", isAdmin);
  const hasScores = stats.some((row) => row.matches > 0);
  const nextRoundInfo = getNextRoundInfo();
  els.adminToggle.textContent = isAdmin ? "Sluiten" : "Admin";
  els.adminState.textContent = isAdmin ? "Ontgrendeld" : "Vergrendeld";
  els.storageState.textContent = "GitHub JSON-modus";
  els.nextDate.textContent = formatDate(nextRoundInfo.round.date);
  els.nextRoundButton.title = "Bekijk details van de volgende ronde";
  els.roundCount.textContent = state.rounds.length;
  els.leaderName.textContent = hasScores && stats[0] ? stats[0].name : "Nog geen scores";
  renderRoundType();
  renderPlayers();
  renderLeaderboard(stats);
  renderRounds();
  updatePublishStatus();
}

function renderRoundType() {
  document.querySelectorAll("[data-round-type]").forEach((button) => {
    button.classList.toggle("active", button.dataset.roundType === state.roundType);
  });
}

function renderPlayers() {
  const template = document.querySelector("#player-row-template");
  els.playersList.replaceChildren();

  state.players.forEach((player, index) => {
    const row = template.content.firstElementChild.cloneNode(true);
    row.querySelector("span").textContent = index + 1;
    const input = row.querySelector("input");
    input.value = player.name;
    input.dataset.playerId = player.id;
    input.disabled = !isAdmin;
    els.playersList.append(row);
  });
}

function renderLeaderboard(stats = computeStats()) {
  els.leaderboard.replaceChildren();
  els.leaderboardCards.replaceChildren();

  stats.forEach((row, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="number">${index + 1}</td>
      <td>${escapeHtml(row.name)}</td>
      <td class="number">${row.games}</td>
      <td class="number">${row.matches}</td>
      <td class="number">${row.early}</td>
      <td class="number">${row.late}</td>
      <td class="number">${row.penalties}</td>
    `;
    els.leaderboard.append(tr);

    const card = document.createElement("article");
    card.className = "leaderboard-card";
    card.innerHTML = `
      <div class="rank-badge">${index + 1}</div>
      <div class="leaderboard-card-main">
        <strong>${escapeHtml(row.name)}</strong>
        <span>${row.games} games</span>
      </div>
      <dl>
        <div><dt>Wedstr.</dt><dd>${row.matches}</dd></div>
        <div><dt>19:00</dt><dd>${row.early}</dd></div>
        <div><dt>20:30</dt><dd>${row.late}</dd></div>
        <div><dt>Straf</dt><dd>${row.penalties}</dd></div>
      </dl>
    `;
    els.leaderboardCards.append(card);
  });
}

// Renders the new-competition rounds into the "Volgende donderdag" panel.
// All rounds (scheduled or fully scored) live here and are fully editable,
// including H1 scores, H2 team dropdowns and substitutes.
function renderRounds() {
  els.rounds.replaceChildren();

  const newRounds = state.rounds.filter((round) => round.date >= NEW_COMPETITION_START_DATE);

  if (!newRounds.length) {
    const empty = document.createElement("p");
    empty.className = "upcoming-empty";
    empty.textContent = "Nog geen ronde voor de nieuwe competitie. Gebruik de knop hierboven om de eerste ronde te maken.";
    els.rounds.append(empty);
    return;
  }

  const sortedRounds = [...newRounds].sort((a, b) => a.date.localeCompare(b.date));
  for (const round of sortedRounds) {
    const section = document.createElement("section");
    section.className = "upcoming-round";

    const header = document.createElement("div");
    header.className = "round-header";
    const roundStatusLabel = round.matches.every(hasCompleteScore) ? "Gespeelde ronde" : "Gepland";
    header.innerHTML = `
      <div>
        <p class="eyebrow">${roundStatusLabel}</p>
        <h3>${formatDate(round.date)}</h3>
      </div>
    `;
    section.append(header);

    const matches = document.createElement("div");
    matches.className = "matches";
    for (const match of round.matches) {
      matches.append(renderMatch(round, match));
    }
    section.append(matches);
    els.rounds.append(section);
  }
}

function renderMatch(round, match) {
  const template = document.querySelector("#match-template");
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.roundId = round.id;
  card.dataset.matchId = match.id;
  card.querySelector(".match-time").textContent = `Match ${match.court} om ${match.time}`;
  card.querySelector("h3").textContent = `Match ${match.court}`;

  const isTwoHalves = match.twoHalves === true;

  // --- First half (fixed teams) ---
  const teamA = card.querySelector('[data-team="a"]');
  const teamB = card.querySelector('[data-team="b"]');
  teamA.querySelector("p").innerHTML = renderTeam(match.teamA, match.substitutes);
  teamB.querySelector("p").innerHTML = renderTeam(match.teamB, match.substitutes);

  const scoreA_H1 = teamA.querySelector("input");
  const scoreB_H1 = teamB.querySelector("input");
  scoreA_H1.value = match.scoreA_H1 ?? "";
  scoreB_H1.value = match.scoreB_H1 ?? "";
  scoreA_H1.disabled = !isAdmin;
  scoreB_H1.disabled = !isAdmin;

  // The H1 label only needs the "Eerste Helft" wording for two-halves matches.
  const h1Label = card.querySelector('[data-half="1"] .half-label');
  if (h1Label) h1Label.textContent = isTwoHalves ? "Eerste Helft" : "Uitslag";

  // --- Second half (operator-chosen teams) ---
  const half2 = card.querySelector('[data-half="2"]');
  if (!isTwoHalves) {
    // Legacy single-half match: no second half at all.
    half2.remove();
  } else {
    const activePlayers = [...(match.teamA || []), ...(match.teamB || [])];
    const teamA_H2 = Array.isArray(match.teamA_H2) ? match.teamA_H2 : [];
    const teamB_H2 = Array.isArray(match.teamB_H2) ? match.teamB_H2 : [];
    const selected = { teamA_H2, teamB_H2 };

    half2.querySelectorAll("select.h2-player").forEach((select) => {
      const teamKey = select.dataset.h2team;
      const slot = Number(select.dataset.slot);
      select.disabled = !isAdmin;
      select.replaceChildren(buildH2Option("", "— kies speler —"), ...activePlayers.map((playerId) =>
        buildH2Option(playerId, h2PlayerLabel(playerId, match.substitutes))
      ));
      select.value = selected[teamKey][slot] || "";
    });

    const scoreA_H2 = half2.querySelector('[data-team="a2"] input');
    const scoreB_H2 = half2.querySelector('[data-team="b2"] input');
    scoreA_H2.value = match.scoreA_H2 ?? "";
    scoreB_H2.value = match.scoreB_H2 ?? "";
    scoreA_H2.disabled = !isAdmin;
    scoreB_H2.disabled = !isAdmin;
  }

  // --- Substitutes note ---
  const subs = Object.entries(match.substitutes || {});
  const subsContainer = card.querySelector(".subs");
  if (subs.length) {
    subsContainer.replaceChildren(
      ...subs.map(([playerId, subName]) => {
        const p = document.createElement("p");
        p.textContent = `${playerName(playerId)} vervangen door ${subName || "invaller"}: -${PENALTY_GAMES} games`;
        return p;
      })
    );
  }

  return card;
}

function buildH2Option(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function h2PlayerLabel(playerId, substitutes = {}) {
  const sub = substitutes[playerId];
  return sub ? `${playerName(playerId)} (${sub})` : playerName(playerId);
}

function renderTeam(team, substitutes = {}) {
  return team
    .map((playerId) => {
      const name = escapeHtml(playerName(playerId));
      const sub = substitutes[playerId] ? ` <span title="Vervanger">(${escapeHtml(substitutes[playerId])})</span>` : "";
      return `${name}${sub}`;
    })
    .join("<br>");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    }[char];
  });
}

function findMatch(roundId, matchId) {
  const round = state.rounds.find((item) => item.id === roundId);
  const match = round?.matches.find((item) => item.id === matchId);
  return { round, match };
}

function showNextRoundDetails() {
  const { round, status } = getNextRoundInfo();
  els.nextRoundKind.textContent = status;
  els.nextRoundTitle.textContent = formatDate(round.date);
  els.nextRoundDetails.replaceChildren(
    ...round.matches.map((match) => {
      const article = document.createElement("article");
      article.className = "next-match-card";
      article.innerHTML = `
        <div>
          <p class="label">Match ${match.court} om ${match.time}</p>
          <h3>Match ${match.court}</h3>
        </div>
        <div class="next-match-teams">
          <strong>${renderTeamPlain(match.teamA, match.substitutes)}</strong>
          <span>vs</span>
          <strong>${renderTeamPlain(match.teamB, match.substitutes)}</strong>
        </div>
      `;
      return article;
    })
  );
  els.nextRoundDialog.showModal();
}

function renderTeamPlain(team, substitutes = {}) {
  return team
    .map((playerId) => {
      const substitute = substitutes[playerId] ? ` (${substitutes[playerId]})` : "";
      return `${escapeHtml(playerName(playerId))}${escapeHtml(substitute)}`;
    })
    .join(" + ");
}

function downloadTextFile(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function buildScoreLog() {
  const playedRounds = [...state.rounds]
    .filter((round) => round.matches.every(hasCompleteScore))
    .sort((a, b) => a.date.localeCompare(b.date));

  const lines = [
    "# Scorelog Padel Donderdag",
    "",
    `Bijgewerkt: ${formatDate(new Date().toISOString().slice(0, 10))}`,
    "",
    `Gespeelde rondes: ${playedRounds.length}`,
    ""
  ];

  if (!playedRounds.length) {
    lines.push("Nog geen volledig gespeelde rondes.");
    return lines.join("\n");
  }

  playedRounds.forEach((round, roundIndex) => {
    lines.push(`## Ronde ${roundIndex + 1} - ${formatDate(round.date)}`);
    lines.push("");
    lines.push(`Type: ${round.kind === "full" ? "Iedereen om 19:00" : "Gesplitste uren"}`);
    lines.push("");

    round.matches.forEach((match) => {
      if (match.twoHalves === true) {
        lines.push(`- Match ${match.court} om ${match.time} (Eerste Helft): ${renderTeamPlain(match.teamA, match.substitutes)} ${match.scoreA_H1}-${match.scoreB_H1} ${renderTeamPlain(match.teamB, match.substitutes)}`);
        lines.push(`  Tweede Helft: ${renderTeamPlain(match.teamA_H2, match.substitutes)} ${match.scoreA_H2}-${match.scoreB_H2} ${renderTeamPlain(match.teamB_H2, match.substitutes)}`);
      } else {
        lines.push(`- Match ${match.court} om ${match.time}: ${renderTeamPlain(match.teamA, match.substitutes)} ${match.scoreA_H1}-${match.scoreB_H1} ${renderTeamPlain(match.teamB, match.substitutes)}`);
      }
    });

    const substitutions = round.matches.flatMap((match) => {
      return Object.entries(match.substitutes || {}).map(([playerId, subName]) => {
        return `${playerName(playerId)} vervangen door ${subName}: -${PENALTY_GAMES} games`;
      });
    });

    if (substitutions.length) {
      lines.push("");
      substitutions.forEach((substitution) => lines.push(`  - ${substitution}`));
    }

    lines.push("");
  });

  lines.push("## Huidig Klassement");
  lines.push("");
  computeStats().forEach((row, index) => {
    lines.push(`${index + 1}. ${row.name}: ${row.games} games, ${row.matches} wedstrijden, ${row.penalties} strafgames`);
  });

  return lines.join("\n");
}

els.adminToggle.addEventListener("click", () => {
  if (isAdmin) {
    isAdmin = false;
    render();
    return;
  }

  const code = prompt("Admincode");
  if (code !== ADMIN_CODE) return;
  isAdmin = true;
  render();
});

els.nextRoundButton.addEventListener("click", showNextRoundDetails);

els.generateRound.addEventListener("click", async () => {
  if (!localStorage.getItem("padel-github-token")) {
    alert("Koppel dit apparaat eerst in Website koppelen. Daarna maakt deze knop de ronde en slaat alles op.");
    return;
  }
  // Only block if there is an unscored round in the NEW competition.
  // Old-competition rounds (e.g. the unscored 2026-12-10 round) are archived
  // and must not prevent generating the new competition's first round.
  if (state.rounds
    .filter((round) => round.date >= NEW_COMPETITION_START_DATE)
    .some((round) => round.matches.some((match) => !hasCompleteScore(match)))) {
    alert("Vul eerst alle scores van de geplande rondes in.");
    return;
  }
  await generateRound();
  await publishState();
});
els.publishData.addEventListener("click", publishState);
els.connectGitHub.addEventListener("click", connectGitHub);
els.disconnectGitHub.addEventListener("click", () => {
  localStorage.removeItem("padel-github-token");
  updatePublishStatus();
});

document.querySelectorAll("[data-round-type]").forEach((button) => {
  button.addEventListener("click", async () => {
    if (!isAdmin) return;
    state.roundType = button.dataset.roundType;
    await saveState();
    render();
  });
});

els.savePlayers.addEventListener("click", async () => {
  if (!isAdmin) return;
  document.querySelectorAll("#players-list input").forEach((input) => {
    const player = state.players.find((item) => item.id === input.dataset.playerId);
    if (player) player.name = input.value.trim() || player.name;
  });
  await saveState();
  render();
});

els.rounds.addEventListener("change", async (event) => {
  if (!isAdmin) return;
  const card = event.target.closest(".match-card");
  if (!card) return;
  const { match } = findMatch(card.dataset.roundId, card.dataset.matchId);
  if (!match) return;

  // Score input (H1 or H2)
  const input = event.target.closest("input[data-score]");
  if (input) {
    match[input.dataset.score] = input.value === "" ? "" : Number(input.value);
    await saveState();
    render();
    return;
  }

  // Second-half team selection dropdown
  const select = event.target.closest("select.h2-player");
  if (select) {
    const teamKey = select.dataset.h2team; // "teamA_H2" or "teamB_H2"
    const slot = Number(select.dataset.slot);
    if (!Array.isArray(match[teamKey])) match[teamKey] = [];
    match[teamKey][slot] = select.value;
    await saveState();
    render();
  }
});

els.rounds.addEventListener("click", async (event) => {
  if (!isAdmin) return;
  if (event.target.closest("[data-publish-round]")) {
    await publishState();
    return;
  }
  const deleteButton = event.target.closest("[data-delete-round]");
  if (deleteButton) {
    state.rounds = state.rounds.filter((round) => round.id !== deleteButton.dataset.deleteRound);
    await saveState();
    render();
    return;
  }

  const subButton = event.target.closest(".mark-sub");
  if (!subButton) return;

  const card = event.target.closest(".match-card");
  const { match } = findMatch(card.dataset.roundId, card.dataset.matchId);
  if (!match) return;

  activeSubContext = {
    roundId: card.dataset.roundId,
    matchId: card.dataset.matchId
  };

  els.subPlayer.replaceChildren(
    ...[...match.teamA, ...match.teamB].map((playerId) => {
      const option = document.createElement("option");
      option.value = playerId;
      option.textContent = playerName(playerId);
      return option;
    })
  );
  els.subName.value = "";
  els.subDialog.showModal();
});

els.subDialog.addEventListener("close", async () => {
  if (!isAdmin) return;
  if (!activeSubContext || els.subDialog.returnValue === "cancel") return;
  const { match } = findMatch(activeSubContext.roundId, activeSubContext.matchId);
  if (!match) return;

  if (!match.substitutes) match.substitutes = {};
  if (els.subDialog.returnValue === "remove") {
    delete match.substitutes[els.subPlayer.value];
  }
  if (els.subDialog.returnValue === "save") {
    match.substitutes[els.subPlayer.value] = els.subName.value.trim() || "Invaller";
  }

  activeSubContext = null;
  await saveState();
  render();
});

els.exportData.addEventListener("click", () => {
  if (!isAdmin) return;
  downloadTextFile("league-state.json", `${JSON.stringify(state, null, 2)}\n`, "application/json");
});

els.exportLog.addEventListener("click", () => {
  if (!isAdmin) return;
  const latestPlayedRound = [...state.rounds]
    .filter((round) => round.matches.every(hasCompleteScore))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const date = latestPlayedRound?.date || new Date().toISOString().slice(0, 10);
  downloadTextFile(`scorelog-${date}.md`, buildScoreLog(), "text/markdown");
});

els.importData.addEventListener("change", async (event) => {
  if (!isAdmin) return;
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported.players) || imported.players.length !== 8) {
      throw new Error("Er worden exact 8 spelers verwacht.");
    }
    state = {
      players: imported.players,
      rounds: migrateRoundsToHalves(Array.isArray(imported.rounds) ? imported.rounds : []),
      roundType: imported.roundType || "auto"
    };
    await saveState();
    render();
  } catch (error) {
    alert(`Importeren mislukt: ${error.message}`);
  } finally {
    event.target.value = "";
  }
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("service-worker.js").catch(() => {});
}

async function init() {
  await loadState();
  render();
}

init();
