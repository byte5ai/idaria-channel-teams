-- @idaria/channel-teams: the conversations a bot has been messaged in.
-- Applied by the kernel before activate() (permissions.sql, ADR-0050, idaria#838).

CREATE TABLE IF NOT EXISTS teams_observed_conversations (
  conversation_id TEXT        PRIMARY KEY,
  conversation    JSONB       NOT NULL,
  seen_at         TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS teams_observed_conversations_seen_idx ON teams_observed_conversations (seen_at);
