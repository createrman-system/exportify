const express = require('express');
const cors = require('cors');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const multer = require('multer');
const rateLimit = require('express-rate-limit');

const app = express();
const port = process.env.BACKEND_PORT || 3001;

// Configuration
const CONFIG = {
  MAX_FILE_SIZE: 100 * 1024 * 1024, // 100MB
  UPLOAD_DIR: 'uploads',
  DOWNLOAD_DIR: 'downloads',
  TEMP_CLEANUP_INTERVAL: 60 * 60 * 1000, // 1 hour
  TEMP_FILE_MAX_AGE: 24 * 60 * 60 * 1000, // 24 hours
  DEFAULT_FORMAT: process.env.DOWNLOAD_FORMAT || 'flac',
  DEFAULT_QUALITY: process.env.DOWNLOAD_QUALITY || '192', // kbps for MP3/Opus
  SUPPORTED_FORMATS: ['flac', 'mp3', 'opus', 'wav'],
};

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ limit: `${CONFIG.MAX_FILE_SIZE / 1024 / 1024}mb` }));

// Rate limiter for download endpoint
const downloadLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 requests per minute per IP
  message: 'Too many download requests. Please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Multer configuration
const upload = multer({
  dest: CONFIG.UPLOAD_DIR,
  limits: { fileSize: CONFIG.MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    // Only allow CSV
    if (file.mimetype !== 'text/csv' && !file.originalname.endsWith('.csv')) {
      return cb(new Error('Only CSV files are allowed'));
    }
    cb(null, true);
  },
});

// Ensure directories exist
[CONFIG.UPLOAD_DIR, CONFIG.DOWNLOAD_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Store active response streams for SSE
const activeStreams = new Map();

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
          console.log(`Cleaned up old upload: ${file}`);
        }
      } catch (err) {
        console.error(`Error cleaning up ${filePath}:`, err);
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
            console.log(`Cleaned up old download folder: ${file}`);
          } else {
            fs.unlinkSync(filePath);
            console.log(`Cleaned up old download zip: ${file}`);
          }
        }
      } catch (err) {
        console.error(`Error cleaning up ${filePath}:`, err);
      }
    });
  }
}

/**
 * Send SSE message to client
 */
function sendSSEMessage(sessionId, data) {
  const clientRes = activeStreams.get(sessionId);
  if (clientRes && !clientRes.writableEnded) {
    try {
      clientRes.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch (err) {
      console.error(`Error writing to SSE stream for ${sessionId}:`, err);
      activeStreams.delete(sessionId);
    }
  }
}

/**
 * Cleanup and close SSE connection
 */
function closeSSEConnection(sessionId, includeError = null) {
  const clientRes = activeStreams.get(sessionId);
  if (clientRes && !clientRes.writableEnded) {
    if (includeError) {
      sendSSEMessage(sessionId, includeError);
    }
    try {
      clientRes.end();
    } catch (err) {
      console.error(`Error closing SSE connection for ${sessionId}:`, err);
    }
  }
  activeStreams.delete(sessionId);
}

// ========== ROUTES ==========

/**
 * Health check endpoint
 * Frontend uses this to detect if backend is running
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
 * Report progress from download worker
 * Called by download.py via HTTP POST
 */
app.post('/report-progress', (req, res) => {
  const { sessionId, status, message, track_index, total_tracks } = req.body;

  if (!sessionId) {
    return res.status(400).json({ error: 'Missing sessionId' });
  }

  sendSSEMessage(sessionId, {
    status,
    message,
    track_index,
    total_tracks,
  });

  res.json({ received: true });
});

/**
 * Start a download job
 * POST /api/download-music
 * Body: multipart/form-data with 'csv' file
 */
app.post('/api/download-music', downloadLimiter, upload.single('csv'), (req, res) => {
  // Validate upload
  if (!req.file) {
    return res.status(400).json({
      error: 'No CSV file provided',
      message: 'Please upload a playlist CSV file',
    });
  }

  const csvPath = req.file.path;
  const sessionId = req.file.filename;
  const outputDir = path.join(CONFIG.DOWNLOAD_DIR, sessionId);
  const format = req.body.format || CONFIG.DEFAULT_FORMAT;
  const quality = req.body.quality || CONFIG.DEFAULT_QUALITY;

  // Validate format
  if (!CONFIG.SUPPORTED_FORMATS.includes(format)) {
    fs.unlinkSync(csvPath); // Cleanup upload
    return res.status(400).json({
      error: 'Invalid format',
      message: `Supported formats: ${CONFIG.SUPPORTED_FORMATS.join(', ')}`,
    });
  }

  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Setup SSE response
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable proxy buffering
  res.flushHeaders();

  // Store response stream for progress updates
  activeStreams.set(sessionId, res);

  // Determine Python command
  const pythonCommand = process.platform === 'win32' ? 'python' : 'python3';
  const scriptPath = path.join(__dirname, 'download.py');

  // Build arguments
  const args = [
    scriptPath,
    csvPath,
    '--output',
    outputDir,
    '--session',
    sessionId,
    '--format',
    format,
    '--quality',
    quality,
  ];

  console.log(`[${sessionId}] Starting download job`);
  console.log(`[${sessionId}] Command: ${pythonCommand} ${args.join(' ')}`);

  // Spawn Python process
  const pythonProcess = spawn(pythonCommand, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60 * 60 * 1000, // 1 hour timeout
  });

  let processOutput = '';

  // Handle stdout
  pythonProcess.stdout?.on('data', (data) => {
    processOutput += data.toString();
  });

  // Handle stderr
  pythonProcess.stderr?.on('data', (data) => {
    const error = data.toString();
    console.error(`[${sessionId}] Python error: ${error}`);
    sendSSEMessage(sessionId, {
      status: 'error',
      message: error,
    });
  });

  // Handle process close
  pythonProcess.on('close', (code) => {
    console.log(`[${sessionId}] Process exited with code ${code}`);

    if (code === 0) {
      // Success: create zip
      const zipPath = `${outputDir}.zip`;
      const output = fs.createWriteStream(zipPath);
      const archive = archiver('zip', { zlib: { level: 9 } });

      output.on('close', () => {
        const zipFilename = path.basename(zipPath);
        console.log(`[${sessionId}] Archive created: ${zipFilename}`);

        sendSSEMessage(sessionId, {
          status: 'completed',
          zipPath: zipFilename,
        });

        closeSSEConnection(sessionId);

        // Cleanup upload file
        try {
          fs.unlinkSync(csvPath);
        } catch (err) {
          console.error(`Error cleaning up upload: ${err}`);
        }

        // Cleanup download folder (keep zip for download)
        setTimeout(() => {
          try {
            fs.rmSync(outputDir, { recursive: true, force: true });
            console.log(`[${sessionId}] Cleaned up download folder`);
          } catch (err) {
            console.error(`Error cleaning up ${outputDir}: ${err}`);
          }
        }, 100);
      });

      output.on('error', (err) => {
        console.error(`[${sessionId}] Archive error: ${err}`);
        closeSSEConnection(sessionId, {
          status: 'error',
          message: `Failed to create archive: ${err.message}`,
        });
      });

      archive.on('error', (err) => {
        console.error(`[${sessionId}] Archiver error: ${err}`);
        closeSSEConnection(sessionId, {
          status: 'error',
          message: `Failed to create archive: ${err.message}`,
        });
      });

      try {
        archive.pipe(output);
        archive.directory(outputDir, false);
        archive.finalize();
      } catch (err) {
        console.error(`[${sessionId}] Error starting archive: ${err}`);
        closeSSEConnection(sessionId, {
          status: 'error',
          message: `Error creating archive: ${err.message}`,
        });
      }
    } else {
      // Failure
      const errorMsg = `Download process failed with code ${code}`;
      console.error(`[${sessionId}] ${errorMsg}`);

      closeSSEConnection(sessionId, {
        status: 'error',
        message: errorMsg,
      });

      // Cleanup files
      try {
        fs.unlinkSync(csvPath);
        fs.rmSync(outputDir, { recursive: true, force: true });
      } catch (err) {
        console.error(`Error cleaning up after failure: ${err}`);
      }
    }

    // Remove from active streams if still there
    activeStreams.delete(sessionId);
  });

  // Handle process errors
  pythonProcess.on('error', (err) => {
    console.error(`[${sessionId}] Process error: ${err}`);
    closeSSEConnection(sessionId, {
      status: 'error',
      message: `Failed to start download: ${err.message}`,
    });

    // Cleanup files
    try {
      fs.unlinkSync(csvPath);
      fs.rmSync(outputDir, { recursive: true, force: true });
    } catch (err) {
      console.error(`Error cleaning up after error: ${err}`);
    }

    activeStreams.delete(sessionId);
  });

  // Handle client disconnect
  req.on('close', () => {
    if (activeStreams.has(sessionId)) {
      console.log(`[${sessionId}] Client disconnected`);
      activeStreams.delete(sessionId);
      pythonProcess.kill();
    }
  });

  // Send initial message
  sendSSEMessage(sessionId, {
    status: 'started',
    message: 'Starting download...',
  });
});

/**
 * Download a completed zip file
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
      console.error(`Error downloading ${filename}:`, err);
    }
  });
});

/**
 * Check if a job is still active
 * GET /api/status/:sessionId
 */
app.get('/api/status/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const isActive = activeStreams.has(sessionId);

  res.json({
    sessionId,
    active: isActive,
  });
});

// ========== ERROR HANDLING ==========

/**
 * Global error handler for multer
 */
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

// ========== STARTUP ==========

// Schedule cleanup task
setInterval(cleanupOldFiles, CONFIG.TEMP_CLEANUP_INTERVAL);

// Initial cleanup on startup
cleanupOldFiles();

// Start server
app.listen(port, () => {
  console.log('\n========================================');
  console.log('Exportify Backend Server');
  console.log('========================================');
  console.log(`Server running at http://localhost:${port}`);
  console.log(`Frontend: http://127.0.0.1:3000`);
  console.log(`Health check: http://localhost:${port}/health`);
  console.log('\nConfiguration:');
  console.log(`  - Default format: ${CONFIG.DEFAULT_FORMAT}`);
  console.log(`  - Default quality: ${CONFIG.DEFAULT_QUALITY}`);
  console.log(`  - Supported formats: ${CONFIG.SUPPORTED_FORMATS.join(', ')}`);
  console.log(`  - Max upload size: ${CONFIG.MAX_FILE_SIZE / 1024 / 1024}MB`);
  console.log(`  - Temp cleanup interval: ${CONFIG.TEMP_CLEANUP_INTERVAL / 1000 / 60} minutes`);
  console.log(`  - Temp file max age: ${CONFIG.TEMP_FILE_MAX_AGE / 1000 / 60 / 60} hours`);
  console.log('========================================\n');
});
