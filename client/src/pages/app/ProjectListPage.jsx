import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useProject } from '../../hooks/useProject';
import { useOrg } from '../../hooks/useOrg';
import { fetchProjects } from '../../store/slices/projectSlice';
import ProjectCard from '../../components/projects/ProjectCard';
import ProjectCreateModal from '../../components/projects/ProjectCreateModal';
import emptyStateImg from '../../assets/empty_state.webp';

const ProjectListPage = () => {
  const dispatch = useDispatch();
  const { projects, isLoading } = useProject();
  const { activeOrg, canCreateProject } = useOrg();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (activeOrg?._id) {
      dispatch(fetchProjects({ orgId: activeOrg._id, archived: showArchived }));
    }
  }, [activeOrg?._id, showArchived, dispatch]);

  const filteredProjects = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    return !q || p.name?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-7xl mx-auto p-6 md:p-8">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Projects</h1>
          <p className="text-surface-400 mt-1 text-sm">Manage and track all your organization&apos;s projects.</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            className="input py-1.5 px-3 text-sm w-48"
          />
          <div className="flex bg-surface-800 border border-surface-600 rounded-xl p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`px-3 py-1 rounded-lg transition-colors ${!showArchived ? 'bg-brand-500 text-white' : 'text-surface-400 hover:text-white'}`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`px-3 py-1 rounded-lg transition-colors ${showArchived ? 'bg-brand-500 text-white' : 'text-surface-400 hover:text-white'}`}
            >
              Archived
            </button>
          </div>
          {canCreateProject && !showArchived && (
            <button onClick={() => setIsModalOpen(true)} className="btn-primary">
              + New Project
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="card skeleton h-48 w-full"></div>
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="text-center py-12 px-6 bg-surface-800/50 rounded-2xl border border-surface-600 border-dashed flex flex-col items-center justify-center">
          <div className="w-48 h-36 mb-4 flex items-center justify-center">
            <img
              src={emptyStateImg}
              alt="No projects"
              className="w-full h-full object-contain mx-auto"
            />
          </div>
          <h3 className="text-xl font-bold text-white mb-2">
            {showArchived ? 'No archived projects' : 'No projects yet'}
          </h3>
          <p className="text-surface-400 text-sm max-w-sm mb-6 leading-relaxed">
            {showArchived
              ? 'Archived projects will appear here and can be restored at any time.'
              : canCreateProject
                ? 'Create your first project to organize tasks, plan sprints, and collaborate with your team.'
                : 'No projects have been created yet. Ask your manager to create one.'}
          </p>
          {canCreateProject && !showArchived && (
            <button onClick={() => setIsModalOpen(true)} className="btn-primary">
              Create Project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map(project => (
            <ProjectCard key={project._id} project={project} />
          ))}
        </div>
      )}

      {canCreateProject && (
        <ProjectCreateModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      )}
    </div>
  );
};

export default ProjectListPage;

