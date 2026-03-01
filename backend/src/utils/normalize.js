/**
 * Converts Prisma DB row (camelCase/lowercase) → OMDB-style response
 * so the frontend doesn't need to handle two different field naming conventions.
 */
function normalizeWatchlistItem(item) {
  return {
    id:          item.id,
    imdbID:      item.imdbId,
    Title:       item.title,
    Year:        item.year,
    Type:        item.type,
    Poster:      item.poster,
    Genre:       item.genre,
    imdbRating:  item.imdbRating,
    addedAt:     item.addedAt,
  };
}

function normalizeWatchedItem(item) {
  return {
    id:               item.id,
    imdbID:           item.imdbId,
    Title:            item.title,
    Year:             item.year,
    Type:             item.type,
    Poster:           item.poster,
    Genre:            item.genre,
    imdbRating:       item.imdbRating,
    Plot:             item.plot,
    Director:         item.director,
    Actors:           item.actors,
    rating:           item.rating,
    review:           item.review,
    reviewUpdatedAt:  item.reviewUpdatedAt,
    watchedAt:        item.watchedAt,
  };
}

module.exports = { normalizeWatchlistItem, normalizeWatchedItem };
