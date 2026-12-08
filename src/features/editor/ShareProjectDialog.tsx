import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Project } from '../../domain/project/project';
import { projectToJson } from '../../domain/export/svg';
import { deliverFile } from '../export/files';
import { Icon } from '../../theme/icons';
import './share.css';

export function ShareProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const [status, setStatus] = useState('');
  const json = projectToJson(project);
  const filename = (project.name.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '').slice(0, 54) || 'project') + '.json';
  const supportsSharing = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [onClose]);
  const download = async () => {
    try { setStatus(await deliverFile(filename, json, 'application/json')); }
    catch { setStatus('Could not download project backup.'); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(json); setStatus('Project JSON copied. The recipient can import it from Home → Import.'); }
    catch { setStatus('Clipboard access is blocked. Use Download project instead.'); }
  };
  const nativeShare = async () => {
    try {
      const file = new File([json], filename, { type: 'application/json' });
      if (!navigator.canShare?.({ files: [file] })) { setStatus('File sharing is not available here. Download the project instead.'); return; }
      await navigator.share({ title: project.name, text: 'Unwritten Studio project snapshot', files: [file] });
      setStatus('Project snapshot handed to your device’s share dialog.');
    } catch (error) {
      if ((error as DOMException)?.name !== 'AbortError') setStatus('Sharing was not completed. You can download the project instead.');
    }
  };
  return createPortal(<div className="uw-share-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="uw-share-dialog" role="dialog" aria-modal="true" aria-labelledby="uw-share-title">
      <div className="uw-share-heading"><div><span className="uw-share-eyebrow">PROJECT ACCESS</span><h2 id="uw-share-title">Share project</h2></div><button className="uw-share-close" aria-label="Close sharing dialog" onClick={onClose}><Icon name="x" /></button></div>
      <p className="uw-share-project-name">{project.name}</p>
      <div className="uw-share-state"><Icon name="lock" size={17} /><div><strong>Local workspace</strong><p>This project lives on this device. Sharing a snapshot sends a copy—not a live editing session.</p></div></div>
      <div className="uw-share-actions">
        <button className="uw-share-primary" onClick={download}><Icon name="export" size={17} color="#fff" /> Download project</button>
        <button onClick={copy}><Icon name="duplicate" size={16} /> Copy JSON</button>
        {supportsSharing && <button onClick={nativeShare}><Icon name="external" size={16} /> Share file</button>}
      </div>
      <div className="uw-share-explain"><strong>How collaborators open it</strong><p>Send the JSON backup to someone. They choose <b>Import</b> on the Unwritten Studio home screen, then work on their own copy.</p><p>Live cursors, email invitations, permissions, and automatic syncing require cloud accounts and a connected collaboration server; they are not enabled in this local release.</p></div>
      {status && <p className="uw-share-status" role="status">{status}</p>}
    </section>
  </div>, document.body);
}
