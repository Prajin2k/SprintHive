import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import useAuth from '../../hooks/useAuth';
import { useProject } from '../../hooks/useProject';
import { useOrg, canReportBugForProject } from '../../hooks/useOrg';
import {
  fetchBugs,
  updateBug,
  clearBugs,
  selectBugs,
  selectBugLoading,
  selectBugError,
} from '../../store/slices/bugSlice';
import BugTable from './BugTable';
import ReportBugForm from './ReportBugForm';

const BugTracker = ({ projectId }) => {
  const dispatch = useDispatch();
  const bugs = useSelector(selectBugs);
  const isLoading = useSelector(selectBugLoading);
  const error = useSelector(selectBugError);
  const [showReportForm, setShowReportForm] = useState(false);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const { user } = useAuth();
  const { activeProject } = useProject();
  const { userOrgRole } = useOrg();
  const canReport = canReportBugForProject(userOrgRole, user?._id, activeProject);

  useEffect(() => {
    if (projectId) {
      dispatch(fetchBugs(projectId));
    }
    return () => {
      dispatch(clearBugs());
    };
  }, [projectId, dispatch]);

  const handleStatusChange = async (bugId, newStatus) => {
    const result = await dispatch(updateBug({ projectId, bugId, data: { status: newStatus } }));
    if (updateBug.fulfilled.match(result)) {
      toast.success(`Bug status updated to ${newStatus}`);
    } else {
      toast.error(result.payload?.message || 'Failed to update bug status');
    }
  };

  const filteredBugs = bugs.filter((b) => {
    const matchesStatus = filter === 'all' || b.status === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.title?.toLowerCase().includes(q) ||
      b.description?.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
        <div className="flex gap-2 flex-wrap items-center">
          {['all', 'open', 'in-progress', 'fixed', 'verified', 'closed'].map(f => (
            <button 
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 text-sm rounded-full capitalize transition-colors ${filter === f ? 'bg-brand-500 text-white' : 'bg-surface-800 text-surface-400 hover:text-surface-200'}`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bugs..."
            className="input py-1.5 px-3 text-sm w-48"
          />
          {canReport && (
            <button 
              onClick={() => setShowReportForm(!showReportForm)} 
              className="btn-danger btn-sm"
            >
              {showReportForm ? 'Cancel' : 'Report Bug'}
            </button>
          )}
        </div>
      </div>

      {showReportForm && canReport && (
        <ReportBugForm 
          projectId={projectId} 
          onCancel={() => setShowReportForm(false)} 
          onSubmitted={() => {
            setShowReportForm(false);
          }}
        />
      )}

      {error?.message && (
        <div className="mb-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-300 text-sm">
          {error.message}
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center text-surface-400 text-sm">Loading bugs...</div>
      ) : (
        <BugTable bugs={filteredBugs} onStatusChange={handleStatusChange} />
      )}
    </div>
  );
};

export default BugTracker;
