CREATE TABLE IF NOT EXISTS research_trials (
 owner_id TEXT PRIMARY KEY NOT NULL,
 cohort TEXT NOT NULL,
 tier TEXT NOT NULL,
 forecast REAL NOT NULL,
 status TEXT NOT NULL,
 protocol TEXT NOT NULL,
 model_version TEXT NOT NULL,
 created_at TEXT NOT NULL,
 goals INTEGER
);
