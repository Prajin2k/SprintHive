import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { Tag, Pencil, Trash2, Plus } from 'lucide-react';
import useOrg from '../../hooks/useOrg';
import {
  fetchLabels,
  createLabel,
  updateLabel,
  deleteLabel,
  selectLabels,
  selectLabelLoading,
  selectLabelError,
} from '../../store/slices/labelSlice';

const LABEL_COLORS = [
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#22c55e',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#64748b',
  '#84cc16',
];

const LabelManager = () => {
  const dispatch = useDispatch();
  const { activeOrg, userOrgRole } = useOrg();
  const labels = useSelector(selectLabels);
  const isLoading = useSelector(selectLabelLoading);
  const error = useSelector(selectLabelError);

  const canManage = ['owner', 'manager', 'teamlead'].includes(userOrgRole);
  const canDelete = ['owner', 'manager'].includes(userOrgRole);

  const [name, setName] = useState('');
  const [color, setColor] = useState('#3b82f6');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeOrg?._id) {
      dispatch(fetchLabels(activeOrg._id));
    }
  }, [activeOrg?._id, dispatch]);

  const resetForm = () => {
    setName('');
    setColor('#3b82f6');
    setDescription('');
    setEditingId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeOrg?._id || !name.trim()) return;
    setSubmitting(true);

    if (editingId) {
      const res = await dispatch(
        updateLabel({
          orgId: activeOrg._id,
          labelId: editingId,
          data: { name: name.trim(), color, description: description.trim() },
        })
      );
      setSubmitting(false);
      if (updateLabel.fulfilled.match(res)) {
        toast.success('Label updated');
        resetForm();
      } else {
        toast.error(res.payload?.message || 'Failed to update label');
      }
    } else {
      const res = await dispatch(
        createLabel({
          orgId: activeOrg._id,
          data: { name: name.trim(), color, description: description.trim() },
        })
      );
      setSubmitting(false);
      if (createLabel.fulfilled.match(res)) {
        toast.success('Label created');
        resetForm();
      } else {
        toast.error(res.payload?.message || 'Failed to create label');
      }
    }
  };

  const handleStartEdit = (label) => {
    setEditingId(label._id);
    setName(label.name);
    setColor(label.color || '#3b82f6');
    setDescription(label.description || '');
  };

  const handleDelete = async (label) => {
    if (!window.confirm(`Delete label "${label.name}"? It will be removed from all tasks.`)) return;
    const res = await dispatch(deleteLabel({ orgId: activeOrg._id, labelId: label._id }));
    if (deleteLabel.fulfilled.match(res)) {
      toast.success('Label deleted');
      if (editingId === label._id) resetForm();
    } else {
      toast.error(res.payload?.message || 'Failed to delete label');
    }
  };

  return (
    <div className="space-y-6">
      {canManage && (
        <form onSubmit={handleSubmit} className="card space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Tag size={16} className="text-brand-400" />
            {editingId ? 'Edit Label' : 'Create Organization Label'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="label-name" className="label">Name *</label>
              <input
                id="label-name"
                type="text"
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. bug, feature, urgent"
                className="input"
                required
              />
            </div>
            <div>
              <label htmlFor="label-desc" className="label">Description</label>
              <input
                id="label-desc"
                type="text"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional short description"
                className="input"
              />
            </div>
          </div>

          <div>
            <span className="label block mb-2">Color</span>
            <div className="flex flex-wrap items-center gap-2">
              {LABEL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Select color ${c}`}
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    color.toLowerCase() === c.toLowerCase()
                      ? 'border-white scale-110'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            {editingId && (
              <button type="button" onClick={resetForm} className="btn-ghost btn-sm">
                Cancel
              </button>
            )}
            <button type="submit" disabled={submitting || !name.trim()} className="btn-primary btn-sm flex items-center gap-1.5">
              <Plus size={14} />
              {submitting ? 'Saving...' : editingId ? 'Update Label' : 'Create Label'}
            </button>
          </div>
        </form>
      )}

      <div className="card">
        <h3 className="text-base font-bold text-white mb-4">
          Organization Labels ({labels.length})
        </h3>

        {error?.message && (
          <div className="mb-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 text-sm">
            {error.message}
          </div>
        )}

        {isLoading ? (
          <div className="py-8 text-center text-surface-400 text-sm">Loading labels...</div>
        ) : labels.length === 0 ? (
          <div className="py-8 text-center text-surface-400 text-sm">
            No labels yet. {canManage ? 'Create one above to categorize tasks.' : ''}
          </div>
        ) : (
          <div className="divide-y divide-surface-600/50">
            {labels.map((label) => (
              <div key={label._id} className="flex items-center justify-between py-3 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold text-white shrink-0"
                    style={{ backgroundColor: label.color }}
                  >
                    {label.name}
                  </span>
                  {label.description && (
                    <span className="text-xs text-surface-400 truncate">{label.description}</span>
                  )}
                </div>

                {(canManage || canDelete) && (
                  <div className="flex items-center gap-1 shrink-0">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleStartEdit(label)}
                        className="text-surface-400 hover:text-white p-1.5 rounded-lg hover:bg-surface-700 transition-colors"
                        title="Edit label"
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(label)}
                        className="text-surface-400 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                        title="Delete label"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default LabelManager;
