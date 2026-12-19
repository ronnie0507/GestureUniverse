PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS events(
 id INTEGER PRIMARY KEY,
 created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 model TEXT NOT NULL CHECK(model IN ('Manual','MLP','LSTM','CNN-LSTM','Recorded CNN','Recorded LSTM')),
 gesture TEXT NOT NULL,
 planet INTEGER NOT NULL CHECK(planet BETWEEN 0 AND 7),
 confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1),
 latency_ms REAL NOT NULL CHECK(latency_ms BETWEEN 0 AND 60000)
);
CREATE INDEX IF NOT EXISTS events_by_model ON events(model,created);
PRAGMA user_version=1;
CREATE TABLE IF NOT EXISTS model_runs(name TEXT PRIMARY KEY, dataset TEXT NOT NULL, metrics_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
