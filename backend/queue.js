/**
 * Job Queue system for managing download jobs
 * Processes jobs one at a time (or with limited concurrency)
 * Persists jobs in SQLite
 */

const { EventEmitter } = require('events');
const db = require('./db');

class JobQueue extends EventEmitter {
  constructor(options = {}) {
    super();
    this.maxConcurrent = options.maxConcurrent || 1;
    this.checkInterval = options.checkInterval || 2000; // Check every 2 seconds
    this.activeJobs = new Map();
    this.isProcessing = false;

    // Start the queue processor
    this.startProcessor();
  }

  /**
   * Add a job to the queue
   */
  addJob(jobId, csvPath, playlistName, format, quality) {
    const job = db.createJob(jobId, csvPath, playlistName, format, quality);
    console.log(`[Queue] Added job: ${jobId}`);
    this.emit('job-added', job);
    return job;
  }

  /**
   * Get job by ID
   */
  getJob(jobId) {
    return db.getJob(jobId);
  }

  /**
   * Get all jobs
   */
  getAllJobs() {
    return db.getAllJobs();
  }

  /**
   * Get pending jobs (not yet started)
   */
  getPendingJobs() {
    return db.getAllJobs('pending');
  }

  /**
   * Cancel a job
   */
  cancelJob(jobId) {
    const job = this.getJob(jobId);
    if (!job) return null;

    if (job.status === 'downloading' && this.activeJobs.has(jobId)) {
      const processor = this.activeJobs.get(jobId);
      if (processor && processor.cancel) {
        processor.cancel();
      }
      this.activeJobs.delete(jobId);
    }

    db.updateJobStatus(jobId, 'cancelled');
    console.log(`[Queue] Cancelled job: ${jobId}`);
    this.emit('job-cancelled', jobId);
    return this.getJob(jobId);
  }

  /**
   * Start the queue processor
   * Continuously checks for pending jobs and processes them
   */
  startProcessor() {
    this.processorInterval = setInterval(() => {
      this.processQueue();
    }, this.checkInterval);

    console.log('[Queue] Queue processor started');
  }

  /**
   * Stop the queue processor
   */
  stopProcessor() {
    if (this.processorInterval) {
      clearInterval(this.processorInterval);
      this.processorInterval = null;
      console.log('[Queue] Queue processor stopped');
    }
  }

  /**
   * Process jobs from the queue
   */
  async processQueue() {
    if (this.isProcessing) return;

    // Check if we can process more jobs
    if (this.activeJobs.size >= this.maxConcurrent) {
      return;
    }

    // Get the next pending job
    const pendingJobs = this.getPendingJobs();
    if (pendingJobs.length === 0) return;

    const job = pendingJobs[0];
    this.isProcessing = true;

    try {
      await this.processJob(job);
    } catch (err) {
      console.error(`[Queue] Error processing job ${job.id}:`, err);
      db.setJobError(job.id, err.message);
      this.emit('job-error', job.id, err);
    } finally {
      this.isProcessing = false;
      this.activeJobs.delete(job.id);
    }
  }

  /**
   * Process a single job
   * This is called by the main server when a job starts
   */
  async processJob(job) {
    console.log(`[Queue] Processing job: ${job.id}`);

    // Update job status to downloading
    db.updateJobStatus(job.id, 'downloading');
    this.emit('job-started', job.id);

    // The actual job processing is done in server.js
    // This just tracks the job state
  }

  /**
   * Mark job as completed
   */
  completeJob(jobId, outputPath) {
    const job = this.getJob(jobId);
    if (!job) return null;

    db.updateJobStatus(jobId, 'completed', { outputPath });
    this.activeJobs.delete(jobId);
    console.log(`[Queue] Completed job: ${jobId}`);
    this.emit('job-completed', jobId);
    return this.getJob(jobId);
  }

  /**
   * Mark job as failed
   */
  failJob(jobId, error) {
    const job = this.getJob(jobId);
    if (!job) return null;

    db.setJobError(jobId, error.message || error);
    this.activeJobs.delete(jobId);
    console.log(`[Queue] Failed job: ${jobId}`);
    this.emit('job-failed', jobId, error);
    return this.getJob(jobId);
  }

  /**
   * Cleanup old jobs
   */
  cleanup() {
    db.cleanupOldJobs();
  }
}

module.exports = JobQueue;
