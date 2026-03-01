/**
 * One-time fix script for records added before normalization was in place.
 * 
 * Run with: node src/database/fixExistingRecords.js
 * 
 * This fetches OMDB data for any watchlist/watched items that are missing
 * a poster or title, and fills them in.
 */
require('dotenv').config();
const axios  = require('axios');
const prisma = require('./prisma');

const OMDB_KEY  = process.env.OMDB_API_KEY;
const OMDB_BASE = 'https://www.omdbapi.com';
const DELAY_MS  = 300; // be polite to OMDB API

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchOmdb(imdbId) {
  if (!OMDB_KEY) throw new Error('OMDB_API_KEY not set in .env');
  const { data } = await axios.get(OMDB_BASE, {
    params: { apikey: OMDB_KEY, i: imdbId, plot: 'short' },
    timeout: 8000,
  });
  if (data.Response === 'False') return null;
  return data;
}

async function run() {
  console.log('🔧 Checking for records with missing poster/title...\n');

  // Fix watchlist items
  const wlBad = await prisma.watchlistItem.findMany({
    where: { OR: [{ poster: null }, { title: '' }] },
  });
  console.log(`Found ${wlBad.length} watchlist items to fix`);

  for (const item of wlBad) {
    try {
      const omdb = await fetchOmdb(item.imdbId);
      if (!omdb) { console.log(`  ✗ ${item.imdbId} — not found on OMDB`); continue; }

      await prisma.watchlistItem.update({
        where: { id: item.id },
        data: {
          title:      omdb.Title     || item.title,
          year:       omdb.Year      || item.year,
          type:       (omdb.Type     || item.type || 'movie').toLowerCase(),
          poster:     omdb.Poster !== 'N/A' ? omdb.Poster : item.poster,
          genre:      omdb.Genre     || item.genre,
          imdbRating: omdb.imdbRating !== 'N/A' ? omdb.imdbRating : item.imdbRating,
        },
      });
      console.log(`  ✓ Fixed watchlist: "${omdb.Title}" (${item.imdbId})`);
      await sleep(DELAY_MS);
    } catch (e) {
      console.log(`  ✗ ${item.imdbId} — error: ${e.message}`);
    }
  }

  // Fix watched items
  const wdBad = await prisma.watchedItem.findMany({
    where: { OR: [{ poster: null }, { title: '' }] },
  });
  console.log(`\nFound ${wdBad.length} watched items to fix`);

  for (const item of wdBad) {
    try {
      const omdb = await fetchOmdb(item.imdbId);
      if (!omdb) { console.log(`  ✗ ${item.imdbId} — not found on OMDB`); continue; }

      await prisma.watchedItem.update({
        where: { id: item.id },
        data: {
          title:      omdb.Title     || item.title,
          year:       omdb.Year      || item.year,
          type:       (omdb.Type     || item.type || 'movie').toLowerCase(),
          poster:     omdb.Poster !== 'N/A' ? omdb.Poster : item.poster,
          genre:      omdb.Genre     || item.genre,
          imdbRating: omdb.imdbRating !== 'N/A' ? omdb.imdbRating : item.imdbRating,
          plot:       omdb.Plot      || item.plot,
          director:   omdb.Director  || item.director,
          actors:     omdb.Actors    || item.actors,
        },
      });
      console.log(`  ✓ Fixed watched: "${omdb.Title}" (${item.imdbId})`);
      await sleep(DELAY_MS);
    } catch (e) {
      console.log(`  ✗ ${item.imdbId} — error: ${e.message}`);
    }
  }

  console.log('\n✅ Done!');
  await prisma.$disconnect();
}

run().catch(e => { console.error(e); process.exit(1); });
