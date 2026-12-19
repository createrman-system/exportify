import React from "react"
import ReactDOM from "react-dom"
import { withTranslation, WithTranslation } from "react-i18next"
import { Button, ProgressBar, Card } from "react-bootstrap"
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome"

import { apiCallErrorHandler } from "helpers"
import PlaylistExporter from "./PlaylistExporter"
import { createDownloadJob, pollJobStatus, downloadZipFile } from "../services/jobQueueService"

interface PlaylistRowProps extends WithTranslation {
  accessToken: string,
  key: string,
  playlist: any,
  config: any
}

const GlobalDownloadProgress = ({ progress, message, playlistName, t }: { progress: number, message: string, playlistName: string, t: any }): any => {
  const container = document.getElementById('global-download-container');
  if (!container) return null;

  return ReactDOM.createPortal(
    <div style={{
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      width: '300px',
      zIndex: 1050,
      boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
    }}>
      <Card>
        <Card.Body>
          <Card.Title style={{ fontSize: '14px' }}>{t('playlist.downloading', { playlistName })}</Card.Title>
          <ProgressBar now={progress} label={`${progress}%`} animated striped />
          <Card.Text style={{ fontSize: '11px', marginTop: '5px', color: '#666' }}>
            {message}
          </Card.Text>
        </Card.Body>
      </Card>
    </div>,
    container
  );
};

class PlaylistRow extends React.Component<PlaylistRowProps> {
  state = {
    exporting: false,
    downloading: false,
    downloadProgress: 0,
    downloadMessage: ""
  }

  exportPlaylist = () => {
    this.setState(
      { exporting: true },
      () => {
        (new PlaylistExporter(
          this.props.accessToken,
          this.props.playlist,
          this.props.config
        )).export().catch(apiCallErrorHandler).then(() => {
          this.setState({ exporting: false })
        })
      }
    )
  }

  downloadMusic = () => {
    const { t } = this.props;
    this.setState({ downloading: true, downloadProgress: 0, downloadMessage: t("playlist.preparing_download") })

    const exporter = new PlaylistExporter(
      this.props.accessToken,
      this.props.playlist,
      this.props.config
    )

    exporter.csvData().then(csvData => {
      // Create download job with the CSV data
      createDownloadJob(
        csvData,
        this.props.config?.quality || '192',
        this.props.config?.format || 'flac',
        this.props.playlist.name
      ).then(job => {
        console.log("Download job created:", job.id);
        
        // Poll job status until completion
        return pollJobStatus(
          job.id,
          (updatedJob) => {
            console.log("Job update:", updatedJob);
            const progress = updatedJob.totalTracks 
              ? Math.round((updatedJob.currentTrackIndex! / updatedJob.totalTracks) * 100)
              : updatedJob.progress;
            
            let message = updatedJob.currentTrack 
              ? `${t("playlist.downloading")}: ${updatedJob.currentTrack}`
              : t(`playlist.status_${updatedJob.status}`, { defaultValue: updatedJob.status });
            
            this.setState({ 
              downloadProgress: progress, 
              downloadMessage: message 
            });
          },
          2000 // Poll every 2 seconds
        );
      }).then((completedJob) => {
        console.log("Download completed:", completedJob);
        
        if (completedJob.status === 'completed' && completedJob.outputPath) {
          this.setState({ downloadProgress: 100, downloadMessage: t("playlist.finishing_download") });
          
          // Auto-download the zip file after a short delay
          setTimeout(() => {
            downloadZipFile(completedJob.outputPath);
            this.setState({ downloading: false });
          }, 1000);
        } else if (completedJob.status === 'failed') {
          this.setState({ 
            downloading: false, 
            downloadMessage: `${t("playlist.error")}: ${completedJob.error || 'Unknown error'}` 
          });
        } else if (completedJob.status === 'cancelled') {
          this.setState({ 
            downloading: false, 
            downloadMessage: t("playlist.cancelled") 
          });
        }
      }).catch(err => {
        console.error("Download error:", err);
        this.setState({ 
          downloading: false, 
          downloadMessage: `${t("playlist.error")}: ${err.message}` 
        });
        apiCallErrorHandler(err);
      });
    }).catch(err => {
      console.error("Error generating CSV data:", err);
      this.setState({ downloading: false, downloadMessage: t("playlist.error_preparing_csv") });
      apiCallErrorHandler(err);
    })
  }

  renderTickCross(condition: boolean) {
    if (condition) {
      return <FontAwesomeIcon icon={['far', 'check-circle']} size="sm" />
    } else {
      return <FontAwesomeIcon icon={['far', 'times-circle']} size="sm" className="opacity-25" />
    }
  }

  renderIcon(playlist: any) {
    if (playlist.name === 'Liked') {
      return <FontAwesomeIcon icon={['far', 'heart']} style={{ color: 'red' }} />;
    } else {
      return <FontAwesomeIcon icon={['fas', 'music']} />;
    }
  }

  render() {
    let playlist = this.props.playlist
    const { t } = this.props;
    const icon = ['fas', (this.state.exporting ? 'sync' : 'download')]

    if (playlist.uri == null) return (
      <tr key={this.props.key}>
        <td>{this.renderIcon(playlist)}</td>
        <td>{playlist.name}</td>
        <td className="d-none d-sm-table-cell" colSpan={2}>{t("playlist.not_supported")}</td>
        <td className="d-none d-sm-table-cell">{this.renderTickCross(playlist.public)}</td>
        <td className="d-none d-md-table-cell">{this.renderTickCross(playlist.collaborative)}</td>
        <td>&nbsp;</td>
      </tr >
    );

    return (
      <tr key={this.props.key}>
        {this.state.downloading && (
          <GlobalDownloadProgress
            progress={this.state.downloadProgress}
            message={this.state.downloadMessage}
            playlistName={this.props.playlist.name}
            t={t}
          />
        )}
        <td>{this.renderIcon(playlist)}</td>
        <td><a href={playlist.uri}>{playlist.name}</a></td>
        <td><a href={playlist.owner.uri}>{playlist.owner.display_name}</a></td>
        <td className="d-none d-sm-table-cell">{playlist.tracks.total}</td>
        <td className="d-none d-sm-table-cell">{this.renderTickCross(playlist.public)}</td>
        <td className="d-none d-md-table-cell">{this.renderTickCross(playlist.collaborative)}</td>
        <td className="text-end">
          {/* @ts-ignore */}
          <Button type="submit" variant="primary" size="sm" onClick={this.exportPlaylist} disabled={this.state.exporting} className="text-nowrap me-1">
            {/* @ts-ignore */}
            <FontAwesomeIcon icon={icon} size="sm" spin={this.state.exporting} /> {t("playlist.export_csv")}
          </Button>
          <Button variant="success" size="sm" onClick={this.downloadMusic} disabled={this.state.downloading} className="text-nowrap">
            <FontAwesomeIcon icon={['fas', 'music']} size="sm" spin={this.state.downloading} /> {t("playlist.download_music")}
          </Button>
        </td>
      </tr>
    );
  }
}

export default withTranslation()(PlaylistRow)
