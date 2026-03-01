-- ═══════════════════════════════════════════════════════════
-- CineVault — Initial Database Migration
-- Run: prisma migrate dev --name init
-- ═══════════════════════════════════════════════════════════

-- Create users table
CREATE TABLE "users" (
    "id"            TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "email"         TEXT NOT NULL,
    "password_hash" TEXT,
    "display_name"  TEXT NOT NULL,
    "photo_url"     TEXT,
    "ollama_url"    TEXT NOT NULL DEFAULT 'http://localhost:11434',
    "ollama_model"  TEXT NOT NULL DEFAULT 'llama3.2',
    "taste_profile" JSONB,
    "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"    TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- Create refresh_tokens table
CREATE TABLE "refresh_tokens" (
    "id"         TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "token"      TEXT NOT NULL,
    "user_id"    TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "refresh_tokens_token_key" ON "refresh_tokens"("token");
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");
CREATE INDEX "refresh_tokens_token_idx" ON "refresh_tokens"("token");

ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create watchlist_items table
CREATE TABLE "watchlist_items" (
    "id"          TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "user_id"     TEXT NOT NULL,
    "imdb_id"     TEXT NOT NULL,
    "title"       TEXT NOT NULL,
    "year"        TEXT,
    "type"        TEXT NOT NULL DEFAULT 'movie',
    "poster"      TEXT,
    "genre"       TEXT,
    "imdb_rating" TEXT,
    "added_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watchlist_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "watchlist_items_user_id_imdb_id_key" ON "watchlist_items"("user_id", "imdb_id");
CREATE INDEX "watchlist_items_user_id_idx" ON "watchlist_items"("user_id");

ALTER TABLE "watchlist_items" ADD CONSTRAINT "watchlist_items_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create watched_items table
CREATE TABLE "watched_items" (
    "id"                TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "user_id"           TEXT NOT NULL,
    "imdb_id"           TEXT NOT NULL,
    "title"             TEXT NOT NULL,
    "year"              TEXT,
    "type"              TEXT NOT NULL DEFAULT 'movie',
    "poster"            TEXT,
    "genre"             TEXT,
    "imdb_rating"       TEXT,
    "plot"              TEXT,
    "director"          TEXT,
    "actors"            TEXT,
    "rating"            INTEGER NOT NULL DEFAULT 0,
    "review"            TEXT NOT NULL DEFAULT '',
    "review_updated_at" TIMESTAMP(3),
    "watched_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watched_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "watched_items_user_id_imdb_id_key" ON "watched_items"("user_id", "imdb_id");
CREATE INDEX "watched_items_user_id_idx" ON "watched_items"("user_id");
CREATE INDEX "watched_items_user_id_watched_at_idx" ON "watched_items"("user_id", "watched_at");

ALTER TABLE "watched_items" ADD CONSTRAINT "watched_items_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
