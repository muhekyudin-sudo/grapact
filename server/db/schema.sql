USE grapact_db;

ALTER TABLE players
  CHANGE COLUMN player_key username_normalized VARCHAR(24)
    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  ADD COLUMN password_hash VARCHAR(180) NOT NULL AFTER username_normalized;

ALTER TABLE players
  RENAME INDEX uq_players_player_key TO uq_players_username_normalized;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  player_id BIGINT UNSIGNED NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (token_hash),
  KEY idx_auth_sessions_expiration (expires_at),
  CONSTRAINT fk_auth_sessions_player
    FOREIGN KEY (player_id) REFERENCES players(player_id)
    ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
