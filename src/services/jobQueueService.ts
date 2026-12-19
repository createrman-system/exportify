/**
 * Job Queue Service
 * Handles communication with the backend job queue API
 */

const BACKEND_URL = 'http://localhost:3001'

export interface Job {
  id: string
  status: 'pending' | 'downloading' | 'completed' | 'failed' | 'cancelled'
  playlistName: string
  format: string
  quality: string
  progress: number
  currentTrack: string | null
  currentTrackIndex: number | null
  totalTracks: number | null
  error: string | null
  outputPath: string | null
  createdAt: string
  updatedAt: string
  startedAt: string | null
  completedAt: string | null
}

/**
 * Check if backend is available
 */
export async function checkBackendHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${BACKEND_URL}/health`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    })
    return response.ok
  } catch (error) {
    console.debug('Backend health check failed:', error)
    return false
  }
}

/**
 * Create a new download job
 */
export async function createDownloadJob(
  csvData: string,
  format: string = 'flac',
  quality: string = '192',
  playlistName: string = 'Playlist'
): Promise<Job> {
  const blob = new Blob([csvData], { type: 'text/csv' })
  const formData = new FormData()
  formData.append('csv', blob, 'playlist.csv')
  formData.append('format', format)
  formData.append('quality', quality)
  formData.append('playlistName', playlistName)

  const response = await fetch(`${BACKEND_URL}/api/downloads`, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.message || `Failed to create job: ${response.status}`)
  }

  return response.json()
}

/**
 * Get job status
 */
export async function getJobStatus(jobId: string): Promise<Job> {
  const response = await fetch(`${BACKEND_URL}/api/jobs/${jobId}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  })

  if (!response.ok) {
    throw new Error(`Failed to get job status: ${response.status}`)
  }

  return response.json()
}

/**
 * Get all jobs
 */
export async function getAllJobs(status?: string): Promise<Job[]> {
  const url = new URL(`${BACKEND_URL}/api/jobs`)
  if (status) {
    url.searchParams.set('status', status)
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  })

  if (!response.ok) {
    throw new Error(`Failed to get jobs: ${response.status}`)
  }

  const data = await response.json()
  return data.jobs || []
}

/**
 * Cancel a job
 */
export async function cancelJob(jobId: string): Promise<Job> {
  const response = await fetch(`${BACKEND_URL}/api/jobs/${jobId}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  })

  if (!response.ok) {
    throw new Error(`Failed to cancel job: ${response.status}`)
  }

  return response.json()
}

/**
 * Download completed zip file
 */
export function downloadZipFile(filename: string): void {
  const url = `${BACKEND_URL}/api/download/${encodeURIComponent(filename)}`
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/**
 * Poll job status until completion or error
 */
export async function pollJobStatus(
  jobId: string,
  onUpdate: (job: Job) => void,
  pollInterval: number = 1000,
  maxDuration: number = 24 * 60 * 60 * 1000 // 24 hours
): Promise<Job> {
  const startTime = Date.now()
  let lastStatus = ''

  return new Promise((resolve, reject) => {
    const pollInterval_id = setInterval(async () => {
      try {
        // Check timeout
        if (Date.now() - startTime > maxDuration) {
          clearInterval(pollInterval_id)
          reject(new Error('Job polling timeout'))
          return
        }

        const job = await getJobStatus(jobId)

        // Call update callback if status changed
        if (job.status !== lastStatus) {
          lastStatus = job.status
          onUpdate(job)
        }

        // Job completed or failed
        if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
          clearInterval(pollInterval_id)
          resolve(job)
        }
      } catch (error) {
        clearInterval(pollInterval_id)
        reject(error)
      }
    }, pollInterval)
  })
}
