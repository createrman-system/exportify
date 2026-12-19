import React, { useEffect, useState } from 'react'
import { Modal, Button, Table, ProgressBar, Alert, Spinner } from 'react-bootstrap'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'

import { Job, getAllJobs, cancelJob, downloadZipFile } from '../services/jobQueueService'

interface DownloadQueueProps {
  show: boolean
  onHide: () => void
}

export const DownloadQueue: React.FC<DownloadQueueProps> = ({ show, onHide }) => {
  const { t } = useTranslation()
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Refresh jobs periodically when modal is open
  useEffect(() => {
    if (!show) return

    const fetchJobs = async () => {
      try {
        setLoading(true)
        const allJobs = await getAllJobs()
        setJobs(allJobs)
        setError(null)
      } catch (err) {
        setError((err as Error).message || 'Failed to load jobs')
      } finally {
        setLoading(false)
      }
    }

    fetchJobs()
    const interval = setInterval(fetchJobs, 2000) // Refresh every 2 seconds

    return () => clearInterval(interval)
  }, [show])

  const handleCancel = async (jobId: string) => {
    try {
      await cancelJob(jobId)
      setJobs((prev) =>
        prev.map((job) => (job.id === jobId ? { ...job, status: 'cancelled' } : job))
      )
    } catch (err) {
      alert(`Failed to cancel job: ${(err as Error).message}`)
    }
  }

  const handleDownload = (job: Job) => {
    if (job.outputPath) {
      downloadZipFile(job.outputPath)
    }
  }

  const getStatusBadgeVariant = (status: Job['status']): string => {
    switch (status) {
      case 'pending':
        return 'info'
      case 'downloading':
        return 'primary'
      case 'completed':
        return 'success'
      case 'failed':
        return 'danger'
      case 'cancelled':
        return 'secondary'
      default:
        return 'light'
    }
  }

  const getStatusLabel = (status: Job['status']): string => {
    const labels: Record<Job['status'], string> = {
      pending: 'Pending',
      downloading: 'Downloading',
      completed: 'Completed',
      failed: 'Failed',
      cancelled: 'Cancelled',
    }
    return labels[status] || status
  }

  return (
    <Modal show={show} onHide={onHide} size="lg">
      <Modal.Header closeButton>
        <Modal.Title>
          <FontAwesomeIcon icon={['fas', 'music']} /> Download Queue
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}

        {loading && !jobs.length ? (
          <div className="text-center py-4">
            <Spinner animation="border" role="status">
              <span className="visually-hidden">Loading...</span>
            </Spinner>
          </div>
        ) : jobs.length === 0 ? (
          <Alert variant="info">No download jobs found</Alert>
        ) : (
          <Table striped bordered hover responsive size="sm">
            <thead>
              <tr>
                <th>Playlist</th>
                <th>Status</th>
                <th>Progress</th>
                <th>Track</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td title={job.id}>{job.playlistName}</td>
                  <td>
                    <span className={`badge bg-${getStatusBadgeVariant(job.status)}`}>
                      {getStatusLabel(job.status)}
                    </span>
                  </td>
                  <td>
                    {job.status === 'downloading' && (
                      <div>
                        <ProgressBar now={job.progress} label={`${Math.round(job.progress)}%`} animated />
                        <small className="text-muted">
                          {job.currentTrackIndex}/{job.totalTracks}
                        </small>
                      </div>
                    )}
                    {job.status !== 'downloading' && (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td>
                    <small title={job.currentTrack || '-'}>
                      {job.currentTrack ? job.currentTrack.substring(0, 30) : '-'}
                    </small>
                  </td>
                  <td>
                    {job.status === 'downloading' && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleCancel(job.id)}
                        className="me-1"
                      >
                        <FontAwesomeIcon icon={['fas', 'times']} /> Cancel
                      </Button>
                    )}
                    {job.status === 'completed' && job.outputPath && (
                      <Button
                        variant="success"
                        size="sm"
                        onClick={() => handleDownload(job)}
                      >
                        <FontAwesomeIcon icon={['fas', 'download']} /> Download
                      </Button>
                    )}
                    {job.status === 'failed' && (
                      <small className="text-danger" title={job.error || 'Unknown error'}>
                        {job.error ? job.error.substring(0, 30) : 'Error'}
                      </small>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
  )
}

export default DownloadQueue
