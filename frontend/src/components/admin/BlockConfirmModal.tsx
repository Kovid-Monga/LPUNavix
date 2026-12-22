import React, { useEffect, useState } from 'react';
import { Trash2, TriangleAlert, X } from 'lucide-react';
import { useAdminBlocks } from '@/context/AdminBlocksContext';

export function BlockConfirmModal() {
  const { pendingCandidate, editingBlock, closeBlockConfirmModal, saveNewBlock, saveBlockUpdate, removeBlock } =
    useAdminBlocks();
  const [reason, setReason] = useState('');
  const [expiryHours, setExpiryHours] = useState('');
  const [saving, setSaving] = useState(false);

  const open = Boolean(pendingCandidate || editingBlock);

  useEffect(() => {
    if (editingBlock) {
      setReason(editingBlock.reason || '');
      setExpiryHours('');
    } else if (pendingCandidate) {
      setReason('Temporary maintenance closure');
      setExpiryHours('4');
    }
  }, [pendingCandidate, editingBlock]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const expiresAt = expiryHours
        ? new Date(Date.now() + Number(expiryHours) * 3600 * 1000).toISOString()
        : null;
      if (editingBlock) {
        await saveBlockUpdate(editingBlock.id, {
          reason: reason.trim(),
          expiresAt: expiryHours ? expiresAt : undefined,
          clearExpiry: expiryHours === 'clear',
        });
      } else if (pendingCandidate) {
        await saveNewBlock({
          name: pendingCandidate.name,
          type: pendingCandidate.type,
          refId: pendingCandidate.refId,
          wayId: pendingCandidate.wayId,
          coords: pendingCandidate.coords,
          markerCoord: pendingCandidate.markerCoord,
          reason: reason.trim(),
          modes: ['walking', 'kart'],
          expiresAt,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-[420px] bg-surface border border-line-light rounded-3xl p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-red-600">
            <TriangleAlert className="w-5 h-5" />
            <h2 className="text-[16px] font-extrabold">
              {editingBlock ? 'Manage Road Closure' : 'Confirm Road Closure'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeBlockConfirmModal}
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:bg-pill"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-[13px] font-bold text-ink-primary mb-3">
          {editingBlock?.name || pendingCandidate?.name}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label className="text-[12px] font-semibold text-ink-secondary">Reason</label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              maxLength={200}
              className="mt-1 w-full bg-app border border-line-light rounded-xl px-3.5 py-2 text-[13px] text-ink-primary outline-none focus:border-line-focus"
            />
          </div>
          <div>
            <label className="text-[12px] font-semibold text-ink-secondary">Auto-reopen after (hours, optional)</label>
            <input
              type="number"
              min="1"
              max="720"
              value={expiryHours}
              onChange={(e) => setExpiryHours(e.target.value)}
              placeholder="Leave blank for manual reopen"
              className="mt-1 w-full bg-app border border-line-light rounded-xl px-3.5 py-2 text-[13px] text-ink-primary outline-none focus:border-line-focus"
            />
          </div>
          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-bold text-[13px] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingBlock ? 'Update Closure' : 'Block Path'}
            </button>
            {editingBlock && (
              <button
                type="button"
                onClick={() => removeBlock(editingBlock.id)}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-[13px] flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" /> Reopen
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
