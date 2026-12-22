import { useEffect, useState } from 'react';
import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function BlockConfirmModal() {
  const { pendingCandidate, editingBlock, closeBlockConfirmModal, saveNewBlock, saveBlockUpdate, removeBlock } =
    useAdminBlocks();
  const [reason, setReason] = useState('');
  const [expiry, setExpiry] = useState('never');

  const open = Boolean(pendingCandidate || editingBlock);

  useEffect(() => {
    if (editingBlock) {
      setReason(editingBlock.reason || '');
      setExpiry('never');
    } else if (pendingCandidate) {
      setReason('');
      setExpiry('never');
    }
  }, [pendingCandidate, editingBlock]);

  const handleSubmit = async () => {
    const expiresAt = expiry === 'never' ? null : new Date(Date.now() + Number(expiry) * 3600 * 1000).toISOString();
    if (editingBlock) {
      await saveBlockUpdate(editingBlock.id, { reason: reason.trim() || editingBlock.reason, expiresAt, clearExpiry: expiry === 'never' });
    } else if (pendingCandidate) {
      await saveNewBlock({
        name: pendingCandidate.name,
        type: pendingCandidate.type,
        refId: pendingCandidate.refId,
        wayId: pendingCandidate.wayId,
        coords: pendingCandidate.coords,
        markerCoord: pendingCandidate.markerCoord,
        reason: reason.trim() || 'Temporary closure',
        modes: ['walking', 'kart'],
        expiresAt,
      });
    }
  };

  return (
    <div id="admin-block-confirm-modal" className="admin-modal-overlay" style={{ display: open ? 'flex' : 'none' }}>
      <div className="admin-modal-card">
        <div className="admin-modal-header">
          <div>
            <div id="block-confirm-modal-title" className="admin-modal-title" style={{ color: '#dc2626', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>🚧</span> <span>{editingBlock ? 'Manage Closure' : 'Close Pathway Section'}</span>
            </div>
            <div id="block-confirm-road-name" className="admin-modal-subtitle" style={{ fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>
              {editingBlock?.name || pendingCandidate?.name || 'Campus Roadway'}
            </div>
          </div>
          <button className="admin-modal-close" type="button" onClick={closeBlockConfirmModal}>✕</button>
        </div>

        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '10px 14px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>SCOPE</div>
            <div id="block-scope-info" style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginTop: '2px' }}>
              {editingBlock
                ? editingBlock.expiresAt
                  ? (() => {
                      const mins = Math.round((new Date(editingBlock.expiresAt).getTime() - Date.now()) / 60000);
                      if (Number.isNaN(mins) || mins <= 0) return 'Expiring soon';
                      return mins < 60 ? `Expires in ${mins}m` : `Expires in ${Math.floor(mins / 60)}h ${mins % 60}m`;
                    })()
                  : 'Indefinite'
                : 'Clicked Section (~25 m)'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>AFFECTED MODE</div>
            <div id="block-mode-info" style={{ fontSize: '12px', fontWeight: 700, color: '#dc2626', marginTop: '2px' }}>
              {editingBlock ? (editingBlock.modes || ['walking']).join(', ') : 'Walking & Kart'}
            </div>
          </div>
        </div>

        <div className="admin-input-group">
          <label htmlFor="block-reason-input">Reason for Closure</label>
          <input
            id="block-reason-input"
            className="admin-text-input"
            type="text"
            placeholder="e.g. Construction / Repair work, Event, Maintenance"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <div className="admin-input-group">
          <label htmlFor="block-expiry-select">Expected Duration / Expiry</label>
          <select id="block-expiry-select" className="admin-text-input" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
            <option value="never">Indefinite (until manual unblock)</option>
            <option value="2">2 Hours</option>
            <option value="4">4 Hours</option>
            <option value="8">8 Hours</option>
            <option value="24">24 Hours (1 Day)</option>
            <option value="72">3 Days</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
          <button
            id="block-confirm-submit-btn"
            className="admin-primary-btn"
            type="button"
            style={{ background: '#dc2626', flex: 1, marginTop: 0 }}
            onClick={handleSubmit}
          >
            {editingBlock ? 'Update Closure' : 'Confirm Road Block'}
          </button>
          {editingBlock && (
            <button
              id="block-confirm-reopen-btn"
              className="admin-primary-btn"
              type="button"
              style={{ background: '#16a34a', flex: 1, marginTop: 0 }}
              onClick={() => removeBlock(editingBlock.id)}
            >
              Reopen Road
            </button>
          )}
          <button
            className="admin-modal-close"
            type="button"
            style={{ width: 'auto', height: 'auto', borderRadius: '12px', padding: '10px 16px' }}
            onClick={closeBlockConfirmModal}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
