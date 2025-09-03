const express = require("express");
const axios = require("axios");
const NodeCache = require("node-cache");

const app = express();
const PORT = process.env.PORT || 10000;

// Cache pour éviter de surcharger l'API (30 sec)
const cache = new NodeCache({ stdTTL: 30 });

// URL source
const BASE_URL = "https://1x-bet.mobi/LiveFeed";

// Fonction utilitaire pour récupérer des données avec cache
async function fetchWithCache(key, url) {
  if (cache.has(key)) {
    return cache.get(key);
  }
  const { data } = await axios.get(url);
  cache.set(key, data);
  return data;
}

// API complète
app.get("/api/full", async (req, res) => {
  try {
    const sportId = req.query.sport || 40; // par défaut Football

    // 1. Récupérer les sports/championnats
    const sportsData = await fetchWithCache(
      `sports_${sportId}`,
      `${BASE_URL}/GetSportsShortZip?sports=${sportId}&lng=fr&gr=54&country=96`
    );

    // 2. Extraire les championnats
    const championships = sportsData.Value || [];

    // 3. Pour chaque championnat → récupérer les matchs
    const results = [];
    for (const champ of championships) {
      if (!champ.L) continue; // certains n'ont pas de ligues
      const champMatches = [];

      for (const league of champ.L) {
        const matchesData = await fetchWithCache(
          `matches_${league.LI}`,
          `${BASE_URL}/Get1x2_Zip?sports=${sportId}&lng=fr&cfview=0&country=96&marketType=1&champs=${league.LI}`
        );

        if (matchesData.Value) {
          for (const match of matchesData.Value) {
            champMatches.push({
              id: match.I,
              date: match.SD,
              status: match.S,
              teams: { home: match.O1, away: match.O2 },
              odds: match.E || []
            });
          }
        }
      }

      results.push({
        championship: champ.N,
        matches: champMatches
      });
    }

    res.json({
      sport: sportId,
      championships: results
    });
  } catch (error) {
    console.error("Erreur API:", error.message);
    res.status(500).json({ error: "Impossible de récupérer les données" });
  }
});

// Lancement serveur
app.listen(PORT, () => {
  console.log(`🚀 API en ligne sur le port ${PORT}`);
});
