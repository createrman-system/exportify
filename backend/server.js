/**
 * Exportify Backend Server
 * Phase 1: Foundation Stability with Job Queue
 */

const express = require('express');
const cors = require('cors');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');

// Local modules
const JobQueue = require('./queue');
const db = require('./db');

const app = express();
const port = process.env.BACKEND_PORT || 3001;

// Configuration
const CONFIG = {
  MAX_FILE_SIZE: 100 * 1024 * 1024, // 100MB
  UPLOAD_DIR: path.join(__dirname, '..', 'uploads'),
  DOWNLOAD_DIR: path.join(__dirname, '..', 'downloads'),
  TEMP_CLEANUP_INTERVAL: 60 * 60 * 1000, // 1 hour
  TEMP_FILE_MAX_AGE: 24 * 60 * 60 * 1000, // 24 hours
  DEFAULT_FORMAT: process.env.DOWNLOAD_FORMAT || 'flac',
  DEFAULT_QUALITY: process.env.DOWNLOAD_QUALITY || '192',
  SUPPORTED_FORMATS: ['flac', 'mp3', 'opus', 'wav'],
};

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ limit: `${CONFIG.MAX_FILE_SIZE / 1024 / 1024}mb` }));

// Rate limiter for download endpoint
const downloadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: 'Too many download requests. Please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Multer configuration
const upload = multer({
  dest: CONFIG.UPLOAD_DIR,
  limits: { fileSize: CONFIG.MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'text/csv' && !file.originalname.endsWith('.csv')) {
      return cb(new Error('Only CSV files are allowed'));
    }
    cb(null, true);
  },
});

// Initialize database
db.initDb();

// Create job queue
const jobQueue = new JobQueue({ maxConcurrent: 1, checkInterval: 2000 });

// Ensure directories exist
[CONFIG.UPLOAD_DIR, CONFIG.DOWNLOAD_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Store active process references for cleanup
const activeProcesses = new Map();

// ========== UTILITY FUNCTIONS ==========

/**
 * Cleanup old temporary files
 */
function cleanupOldFiles() {
  const now = Date.now();

  // Cleanup uploads
  if (fs.existsSync(CONFIG.UPLOAD_DIR)) {
    fs.readdirSync(CONFIG.UPLOAD_DIR).forEach((file) => {
      const filePath = path.join(CONFIG.UPLOAD_DIR, file);
      try {
        const stats = fs.statSync(filePath);
        if (now - stats.mtimeMs > CONFIG.TEMP_FILE_MAX_AGE) {
          fs.unlinkSync(filePath);
          console.log(`[Cleanup] Old upload: ${file}`);
        }
      } catch (err) {
        console.error(`[Cleanup] Error: ${filePath} - ${err.message}`);
      }
    });
  }

  // Cleanup download folders and zips
  if (fs.existsSync(CONFIG.DOWNLOAD_DIR)) {
    fs.readdirSync(CONFIG.DOWNLOAD_DIR).forEach((file) => {
      const filePath = path.join(CONFIG.DOWNLOAD_DIR, file);
      try {
        const stats = fs.statSync(filePath);
        if (now - stats.mtimeMs > CONFIG.TEMP_FILE_MAX_AGE) {
          if (fs.lstatSync(filePath).isDirectory()) {
            fs.rmSync(filePath, { recursive: true, force: true });
            console.log(`[Cleanup] Old download folder: ${file}`);
          } else {
            fs.unlinkSync(filePath);
            console.log(`[Cleanup] Old download zip: ${file}`);
          }
        }
      } catch (err) {
        console.error(`[Cleanup] Error: ${filePath} - ${err.message}`);
      }
    });
  }

  // Cleanup old jobs from database
  jobQueue.cleanup();
}

// ========== ROUTES ==========

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    config: {
      defaultFormat: CONFIG.DEFAULT_FORMAT,
      defaultQuality: CONFIG.DEFAULT_QUALITY,
      supportedFormats: CONFIG.SUPPORTED_FORMATS,
    },
  });
});

/**
 * Create a new download job
 * POST /api/downloads
 */
app.post('/api/downloads', downloadLimiter, upload.single('csv'), (req, res) => {
  // Validate upload
  if (!req.file) {
    return res.status(400).json({
      error: 'No CSV file provided',
      message: 'Please upload a playlist CSV file',
    });
  }

  const csvPath = req.file.path;
  const jobId = uuidv4();
  const format = req.body.format || CONFIG.DEFAULT_FORMAT;
  const quality = req.body.quality || CONFIG.DEFAULT_QUALITY;
  const playlistName = req.body.playlistName || 'Playlist';

  // Validate format
  if (!CONFIG.SUPPORTED_FORMATS.includes(format)) {
    fs.unlinkSync(csvPath);
    return res.status(400).json({
      error: 'Invalid format',
      message: `Supported formats: ${CONFIG.SUPPORTED_FORMATS.join(', ')}`,
    });
  }

  try {
    // Create job in queue
    const job = jobQueue.addJob(jobId, csvPath, playlistName, format, quality);

    console.log(`[Server] Created job: ${jobId}`);

    res.status(202).json({
      jobId: job.id,
      status: job.status,
      message: 'Download job created. Use /api/jobs/{jobId} to check progress.',
    });
  } catch (err) {
    console.error(`[Server] Error creating job: ${err.message}`);
    fs.unlinkSync(csvPath);
    res.status(500).json({
      error: 'Failed to create job',
      message: err.message,
    });
  }
});

/**
 * Get job status
 * GET /api/jobs/:jobId
 */
app.get('/api/jobs/:jobId', (req, res) => {
  const { jobId } = req.params;

  try {
    const job = jobQueue.getJob(jobId);

    if (!job) {
      return res.status(404).json({
        error: 'Job not found',
        jobId,
      });
    }

    res.json(job);
  } catch (err) {
    console.error(`[Server] Error getting job: ${err.message}`);
    res.status(500).json({
      error: 'Failed to get job status',
      message: err.message,
    });
  }
});

/**
 * Get all jobs
 * GET /api/jobs
 */
app.get('/api/jobs', (req, res) => {
  try {
    const status = req.query.status || null;
    const jobs = status ? db.getAllJobs(status) : db.getAllJobs();

    res.json({
      count: jobs.length,
      jobs,
    });
  } catch (err) {
    console.error(`[Server] Error getting jobs: ${err.message}`);
    res.status(500).json({
      error: 'Failed to get jobs',
      message: err.message,
    });
  }
});

/**
 * Update job progress
 * POST /api/jobs/:jobId/progress
 * Called by the worker process
 */
app.post('/api/jobs/:jobId/progress', (req, res) => {
  const { jobId } = req.params;
  const { status, message, trackIndex, totalTracks } = req.body;

  try {
    const job = jobQueue.getJob(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Update job progress
    if (trackIndex !== undefined && totalTracks !== undefined) {
      const progress = (trackIndex / totalTracks) * 100;
      db.updateJobProgress(jobId, progress, message, trackIndex, totalTracks);
    }

    // Update status if provided
    if (status && status !== job.status) {
      if (status === 'completed') {
        // Job completed - create zip and move to output
        const jobOutputDir = path.join(CONFIG.DOWNLOAD_DIR, jobId);
        if (fs.existsSync(jobOutputDir)) {
          const zipPath = `${jobOutputDir}.zip`;
          createJobZip(jobOutputDir, zipPath, (err) => {
            if (!err) {
              db.setJobOutput(jobId, path.basename(zipPath));
              db.updateJobStatus(jobId, 'completed');
              // Cleanup download folder
              fs.rmSync(jobOutputDir, { recursive: true, force: true });
            }
          });
        }
      } else if (status === 'failed') {
        db.updateJobStatus(jobId, 'failed', { error: message });
      } else if (status === 'downloading') {
        db.updateJobStatus(jobId, 'downloading');
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error(`[Server] Error updating progress: ${err.message}`);
    res.status(500).json({
      error: 'Failed to update progress',
      message: err.message,
    });
  }
});

/**
 * Cancel a job
 * POST /api/jobs/:jobId/cancel
 */
app.post('/api/jobs/:jobId/cancel', (req, res) => {
  const { jobId } = req.params;

  try {
    const job = jobQueue.getJob(jobId);

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Kill active process if running
    if (activeProcesses.has(jobId)) {
      const proc = activeProcesses.get(jobId);
      proc.kill();
      activeProcesses.delete(jobId);
    }

    // Update job status
    jobQueue.cancelJob(jobId);

    res.json({
      jobId,
      status: 'cancelled',
      message: 'Job cancelled successfully',
    });
  } catch (err) {
    console.error(`[Server] Error cancelling job: ${err.message}`);
    res.status(500).json({
      error: 'Failed to cancel job',
      message: err.message,
    });
  }
});

/**
 * Download completed zip
 * GET /api/download/:filename
 */
app.get('/api/download/:filename', (req, res) => {
  const filename = req.params.filename;

  // Prevent path traversal
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return res.status(400).json({ error: 'Invalid filename' });
  }

  const filePath = path.join(CONFIG.DOWNLOAD_DIR, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.download(filePath, filename, (err) => {
    if (err) {
      console.error(`[Server] Error downloading ${filename}: ${err.message}`);
    }
  });
});

// ========== HELPER FUNCTIONS ==========

/**
 * Create zip file from download folder
 */
function createJobZip(sourceDir, zipPath, callback) {
  try {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => {
      console.log(`[Server] Created zip: ${path.basename(zipPath)} (${archive.pointer()} bytes)`);
      callback(null);
    });

    output.on('error', (err) => {
      console.error(`[Server] Zip write error: ${err.message}`);
      callback(err);
    });

    archive.on('error', (err) => {
      console.error(`[Server] Archive error: ${err.message}`);
      callback(err);
    });

    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize();
  } catch (err) {
    callback(err);
  }
}

// ========== ERROR HANDLING ==========

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'FILE_TOO_LARGE') {
      return res.status(413).json({
        error: 'File too large',
        message: `Maximum file size is ${CONFIG.MAX_FILE_SIZE / 1024 / 1024}MB`,
      });
    }
    return res.status(400).json({
      error: 'Upload error',
      message: err.message,
    });
  }

  if (err.message === 'Only CSV files are allowed') {
    return res.status(400).json({
      error: 'Invalid file type',
      message: 'Only CSV files are allowed',
    });
  }

  res.status(500).json({
    error: 'Server error',
    message: err.message || 'An unexpected error occurred',
  });
});

// ========== STARTUP & SHUTDOWN ==========

// Schedule cleanup task
const cleanupInterval = setInterval(cleanupOldFiles, CONFIG.TEMP_CLEANUP_INTERVAL);

// Initial cleanup on startup
cleanupOldFiles();

// Listen for jobs from queue
jobQueue.on('job-started', (jobId) => {
  console.log(`[Queue] Job started: ${jobId}`);
  startJobProcess(jobId);
});

jobQueue.on('job-cancelled', (jobId) => {
  console.log(`[Queue] Job cancelled: ${jobId}`);
});

/**
 * Start the Python worker process for a job
 */
function startJobProcess(jobId) {
  try {
    const job = jobQueue.getJob(jobId);
    if (!job) return;

    const outputDir = path.join(CONFIG.DOWNLOAD_DIR, jobId);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const pythonCommand = process.platform === 'win32' ? 'python' : 'python3';
    const workerScript = path.join(__dirname, 'worker.py');

    const args = [
      workerScript,
      job.csvPath,
      '--output', outputDir,
      '--job-id', jobId,
      '--format', job.format,
      '--quality', job.quality,
    ];

    console.log(`[Server] Starting worker for job ${jobId}`);
    const proc = spawn(pythonCommand, args);
    activeProcesses.set(jobId, proc);

    proc.on('close', (code) => {
      activeProcesses.delete(jobId);
      if (code === 0) {
        console.log(`[Server] Worker completed for job ${jobId}`);
        db.updateJobStatus(jobId, 'completed');
      } else {
        console.error(`[Server] Worker failed for job ${jobId} (code: ${code})`);
        db.setJobError(jobId, `Worker process exited with code ${code}`);
      }
    });

    proc.on('error', (err) => {
      activeProcesses.delete(jobId);
      console.error(`[Server] Worker error for job ${jobId}: ${err.message}`);
      db.setJobError(jobId, err.message);
    });
  } catch (err) {
    console.error(`[Server] Error starting worker: ${err.message}`);
    db.setJobError(jobId, err.message);
  }
}

// Start server
const server = app.listen(port, () => {
  console.log('\n========================================');
  console.log('Exportify Backend Server - Phase 1');
  console.log('========================================');
  console.log(`Server running at http://localhost:${port}`);
  console.log(`Frontend: http://127.0.0.1:3000`);
  console.log(`Health: http://localhost:${port}/health`);
  console.log(`Jobs API: http://localhost:${port}/api/jobs`);
  console.log('\nConfiguration:');
  console.log(`  - Default format: ${CONFIG.DEFAULT_FORMAT}`);
  console.log(`  - Default quality: ${CONFIG.DEFAULT_QUALITY}`);
  console.log(`  - Max upload: ${CONFIG.MAX_FILE_SIZE / 1024 / 1024}MB`);
  console.log(`  - Database: ${path.join(__dirname, '..', 'jobs.db')}`);
  console.log('========================================\n');
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('\n[Server] SIGTERM received, shutting down gracefully...');
  clearInterval(cleanupInterval);
  jobQueue.stopProcessor();

  // Kill all active processes
  activeProcesses.forEach((proc) => proc.kill());

  // Close database
  db.closeDb();

  server.close(() => {
    console.log('[Server] Server closed');
    process.exit(0);
  });

  // Force close after 10 seconds
  setTimeout(() => {
    console.error('[Server] Forced shutdown');
    process.exit(1);
  }, 10000);
});

module.exports = app;
