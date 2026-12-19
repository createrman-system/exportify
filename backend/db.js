/**
 * Database module for managing download jobs
 * Uses SQLite for simple, reliable job persistence
 */

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'jobs.db');

let db = null;

/**
 * Initialize database connection and create tables if needed
 */
function initDb() {
  if (db) return db;

  db = new Database(DB_PATH, { timeout: 5000 });
  db.pragma('journal_mode = WAL'); // Write-Ahead Logging for better concurrency

  // Create jobs table if it doesn't exist
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      playlistName TEXT,
      format TEXT NOT NULL,
      quality TEXT NOT NULL,
      progress REAL DEFAULT 0,
      currentTrack TEXT,
      totalTracks INTEGER,
      currentTrackIndex INTEGER,
      error TEXT,
      outputPath TEXT,
      csvPath TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      startedAt DATETIME,
      completedAt DATETIME,
      cancelledAt DATETIME
    );

    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(createdAt);
  `);

  console.log('[DB] Database initialized at:', DB_PATH);
  return db;
}

/**
 * Get database connection
 */
function getDb() {
  if (!db) initDb();
  return db;
}

/**
 * Create a new download job
 */
function createJob(id, csvPath, playlistName, format, quality) {
  const database = getDb();
  const stmt = database.prepare(`
    INSERT INTO jobs (id, status, csvPath, playlistName, format, quality)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  stmt.run(id, 'pending', csvPath, playlistName, format, quality);
  console.log(`[DB] Created job: ${id}`);
  return getJob(id);
}

/**
 * Get job by ID
 */
function getJob(id) {
  const database = getDb();
  const stmt = database.prepare('SELECT * FROM jobs WHERE id = ?');
  return stmt.get(id);
}

/**
 * Get all jobs (optionally filtered by status)
 */
function getAllJobs(status = null) {
  const database = getDb();
  if (status) {
    const stmt = database.prepare('SELECT * FROM jobs WHERE status = ? ORDER BY createdAt DESC LIMIT 100');
    return stmt.all(status);
  }
  const stmt = database.prepare('SELECT * FROM jobs ORDER BY createdAt DESC LIMIT 100');
  return stmt.all();
}

/**
 * Update job status
 */
function updateJobStatus(id, status, additionalData = {}) {
  const database = getDb();
  const data = {
    status,
    updatedAt: new Date().toISOString(),
    ...additionalData,
  };

  const setClause = Object.keys(data).map((key) => `${key} = ?`).join(', ');
  const values = Object.values(data);

  const stmt = database.prepare(`UPDATE jobs SET ${setClause} WHERE id = ?`);
  stmt.run(...values, id);

  if (status === 'downloading') {
    database.prepare('UPDATE jobs SET startedAt = CURRENT_TIMESTAMP WHERE id = ? AND startedAt IS NULL').run(id);
  } else if (status === 'completed') {
    database.prepare('UPDATE jobs SET completedAt = CURRENT_TIMESTAMP WHERE id = ?').run(id);
  } else if (status === 'cancelled') {
    database.prepare('UPDATE jobs SET cancelledAt = CURRENT_TIMESTAMP WHERE id = ?').run(id);
  }

  return getJob(id);
}

/**
 * Update job progress
 */
function updateJobProgress(id, progress, currentTrack, currentTrackIndex, totalTracks) {
  const database = getDb();
  const stmt = database.prepare(`
    UPDATE jobs
    SET progress = ?, currentTrack = ?, currentTrackIndex = ?, totalTracks = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  stmt.run(progress, currentTrack, currentTrackIndex, totalTracks, id);
  return getJob(id);
}

/**
 * Set job error
 */
function setJobError(id, error) {
  const database = getDb();
  const stmt = database.prepare(`
    UPDATE jobs
    SET error = ?, status = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  stmt.run(error, 'failed', id);
  return getJob(id);
}

/**
 * Set job output path
 */
function setJobOutput(id, outputPath) {
  const database = getDb();
  const stmt = database.prepare(`
    UPDATE jobs
    SET outputPath = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  stmt.run(outputPath, id);
  return getJob(id);
}

/**
 * Delete old completed jobs (older than 24 hours)
 */
function cleanupOldJobs() {
  const database = getDb();
  const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const stmt = database.prepare(`
    DELETE FROM jobs
    WHERE (status = 'completed' OR status = 'failed' OR status = 'cancelled')
    AND updatedAt < ?
  `);

  const result = stmt.run(cutoffTime);
  if (result.changes > 0) {
    console.log(`[DB] Cleaned up ${result.changes} old jobs`);
  }
}

/**
 * Close database connection
 */
function closeDb() {
  if (db) {
    db.close();
    db = null;
    console.log('[DB] Database connection closed');
  }
}

module.exports = {
  initDb,
  getDb,
  createJob,
  getJob,
  getAllJobs,
  updateJobStatus,
  updateJobProgress,
  setJobError,
  setJobOutput,
  cleanupOldJobs,
  closeDb,
};
