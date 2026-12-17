import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { useState, useEffect } from 'react';
import useAuth from '../hooks/useAuth';
import { initAuth } from '../store/slices/authSlice';
import { fetchMyOrgs } from '../store/slices/orgSlice';
import BrandLogo from '../components/common/BrandLogo';
import {
  Zap,
  Flag,
  Bug,
  BarChart2,
  Calendar,
  Bell,
  MessageSquare,
  Shield,
  ArrowRight,
  Menu,
  X,
  Tag,
  Activity,
} from 'lucide-react';

/* ─── Verified Implemented Features ────────────────────────────── */
const features = [
  {
    icon: Zap,
    title: 'Interactive Kanban Boards',
    desc: 'Drag-and-drop task boards across six workflow columns with optimistic status updates and real-time team sync.',
    tags: ['Kanban', 'Drag & Drop', 'Filters'],
  },
  {
    icon: Flag,
    title: 'Sprint Planning',
    desc: 'Plan time-boxed sprints with goals and dates, move backlog tasks into sprints, and handle unfinished work on completion.',
    tags: ['Sprints', 'Backlog', 'Progress'],
  },
  {
    icon: Tag,
    title: 'Task Management & Labels',
    desc: 'Assign tasks, set priorities and deadlines, organize work with organization-scoped color labels, and filter instantly.',
    tags: ['Tasks', 'Labels', 'My Tasks'],
  },
  {
    icon: Bug,
    title: 'Bug Tracking Workflow',
    desc: 'Report bugs with reproduction steps, assign fixes to developers, verify resolutions as QA, and close verified issues.',
    tags: ['Triage', 'QA Verify', 'RBAC'],
  },
  {
    icon: Bell,
    title: 'Real-Time Synchronization',
    desc: 'Socket.io delivers instant notifications for invitations, task assignments, comments, and sprint milestones.',
    tags: ['Socket.io', 'Live Alerts', 'Sync'],
  },
  {
    icon: MessageSquare,
    title: 'Comments & Attachments',
    desc: 'Collaborate on tasks with threaded comments and authorized private file attachments with secure downloads.',
    tags: ['Comments', 'Files', 'Private'],
  },
  {
    icon: BarChart2,
    title: 'Analytics & PDF Reports',
    desc: 'Monitor task distribution, bug resolution, and team performance, and export formatted PDF project reports.',
    tags: ['Analytics', 'PDF Export', 'Charts'],
  },
  {
    icon: Calendar,
    title: 'Calendar & Deadlines',
    desc: 'Visualize task deadlines across month and week views and receive automated reminders for upcoming due dates.',
    tags: ['Calendar', 'Deadlines', 'Reminders'],
  },
  {
    icon: Shield,
    title: 'Role-Based Access & Multi-Org',
    desc: 'Isolated organization workspaces with Owner, Manager, Team Lead, Developer, and Tester permissions.',
    tags: ['RBAC', 'Multi-Org', 'Invites'],
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Plan your project.',
    desc: 'Create an organization workspace, invite your team by email, set up projects, and organize backlog tasks into sprints.',
  },
  {
    step: '02',
    title: 'Collaborate with your team.',
    desc: 'Assign tasks and labels, move cards across the Kanban board, discuss in task threads, and triage bugs together.',
  },
  {
    step: '03',
    title: 'Track progress and deliver.',
    desc: 'Follow real-time notifications and activity timelines, review analytics, and export project PDF reports.',
  },
];

/* ─── Sample Data for Interactive Product Preview ──────────────── */
const INITIAL_SAMPLE_TASKS = [
  { id: 'SH-12', title: 'Configure OAuth refresh flow', col: 'todo', priority: 'High', assignee: 'DB', label: 'Backend', labelColor: '#f59e0b' },
  { id: 'SH-14', title: 'Build sprint completion modal', col: 'in-progress', priority: 'Medium', assignee: 'OA', label: 'Feature', labelColor: '#3b82f6' },
  { id: 'SH-15', title: 'Verify attachment RBAC guard', col: 'code-review', priority: 'Critical', assignee: 'QC', label: 'Security', labelColor: '#ef4444' },
  { id: 'SH-11', title: 'Publish org label filtering', col: 'completed', priority: 'Low', assignee: 'DB', label: 'UI', labelColor: '#22c55e' },
];

const PREVIEW_COLUMNS = [
  { id: 'todo', title: 'To Do', dot: 'bg-blue-400' },
  { id: 'in-progress', title: 'In Progress', dot: 'bg-amber-400' },
  { id: 'code-review', title: 'Review', dot: 'bg-purple-400' },
  { id: 'completed', title: 'Done', dot: 'bg-emerald-400' },
];

function InteractiveKanbanPreview() {
  const [tasks, setTasks] = useState(INITIAL_SAMPLE_TASKS);
  const [activity, setActivity] = useState([
    'QA Carol moved SH-15 to Review',
    'Dev Bob completed SH-11',
  ]);
  const [autoPlay, setAutoPlay] = useState(true);

  const moveTaskForward = (taskId) => {
    const order = ['todo', 'in-progress', 'code-review', 'completed'];
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const nextIdx = (order.indexOf(t.col) + 1) % order.length;
        const nextCol = order[nextIdx];
        const colLabel = PREVIEW_COLUMNS.find((c) => c.id === nextCol)?.title || nextCol;
        setActivity((act) => [`${t.assignee} moved ${t.id} to ${colLabel}`, ...act.slice(0, 2)]);
        return { ...t, col: nextCol };
      })
    );
  };

  useEffect(() => {
    if (!autoPlay) return;
    const timer = setInterval(() => {
      setTasks((prev) => {
        const order = ['todo', 'in-progress', 'code-review', 'completed'];
        const target = prev[0];
        const nextCol = order[(order.indexOf(target.col) + 1) % order.length];
        const colLabel = PREVIEW_COLUMNS.find((c) => c.id === nextCol)?.title || nextCol;
        setActivity((act) => [`${target.assignee} moved ${target.id} to ${colLabel}`, ...act.slice(0, 2)]);
        return [{ ...target, col: nextCol }, ...prev.slice(1)];
      });
    }, 3200);
    return () => clearInterval(timer);
  }, [autoPlay]);

  return (
    <div
      className="rounded-2xl border border-amber-500/20 bg-[#0B1120]/90 shadow-2xl overflow-hidden"
      aria-label="Interactive SprintHive Kanban preview"
    >
      {/* Preview Window Bar */}
      <div className="px-4 py-3 border-b border-surface-700/80 bg-surface-900/90 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-400/70" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" />
          <span className="ml-2 text-xs font-medium text-surface-300">
            Sample Workspace · Core Platform
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAutoPlay((v) => !v)}
          className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 transition-colors"
        >
          {autoPlay ? 'Live Sync: On' : 'Live Sync: Paused'}
        </button>
      </div>

      {/* Kanban Columns */}
      <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {PREVIEW_COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.col === col.id);
          return (
            <div key={col.id} className="rounded-xl bg-surface-800/60 border border-surface-700/70 p-2.5 min-h-[170px] flex flex-col">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                  <span className="text-[11px] font-semibold text-surface-200">{col.title}</span>
                </div>
                <span className="text-[10px] text-surface-400 font-mono">{colTasks.length}</span>
              </div>

              <div className="space-y-2 flex-1">
                {colTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      moveTaskForward(task.id);
                    }}
                    title="Click to advance task column"
                    className="w-full text-left p-2.5 rounded-lg bg-surface-900/90 border border-surface-600/70 hover:border-amber-400/50 transition-all duration-150 group"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-mono text-surface-400">{task.id}</span>
                      <span
                        className="text-[9px] font-semibold px-1.5 py-0.5 rounded text-white"
                        style={{ backgroundColor: task.labelColor }}
                      >
                        {task.label}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-surface-100 leading-snug line-clamp-2 group-hover:text-amber-200 transition-colors">
                      {task.title}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[10px] text-surface-400">{task.priority}</span>
                      <span className="w-5 h-5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-bold flex items-center justify-center">
                        {task.assignee}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Sample Activity Strip */}
      <div className="px-4 py-2.5 border-t border-surface-700/80 bg-surface-900/70 flex items-center justify-between gap-3 text-[11px] text-surface-300">
        <div className="flex items-center gap-2 truncate">
          <Activity size={13} className="text-amber-400 flex-shrink-0" />
          <span className="truncate">{activity[0]}</span>
        </div>
        <span className="text-[10px] text-surface-400 shrink-0">Click any card to move</span>
      </div>
    </div>
  );
}

/* ─── Navbar ─────────────────────────────────────────────────────── */
function Navbar() {
  const { isAuthenticated, isInitialized } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [gotoLoading, setGotoLoading] = useState(false);

  const handleGoToWorkspace = async () => {
    if (gotoLoading) return;
    setGotoLoading(true);
    try {
      if (!isInitialized || !isAuthenticated) {
        try {
          await dispatch(initAuth()).unwrap();
        } catch {
          setGotoLoading(false);
          navigate('/login');
          return;
        }
      }
      try {
        const orgsRes = await dispatch(fetchMyOrgs()).unwrap();
        const orgs = orgsRes?.orgs || [];
        navigate(orgs.length ? '/app' : '/app/onboarding');
      } catch {
        navigate('/app');
      }
    } finally {
      setGotoLoading(false);
    }
  };

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 border-b border-white/[0.08]"
      style={{ background: 'rgba(11, 17, 32, 0.88)', backdropFilter: 'blur(20px)' }}
    >
      <nav className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between" aria-label="Primary navigation">
        <Link to="/" className="flex items-center flex-shrink-0 group">
          <BrandLogo variant="compact" size="sm" />
        </Link>

        <div className="hidden md:flex items-center gap-8 text-sm text-surface-300">
          <a href="#features" className="hover:text-white transition-colors duration-150 font-medium">Features</a>
          <a href="#how-it-works" className="hover:text-white transition-colors duration-150 font-medium">How It Works</a>
        </div>

        <div className="hidden md:flex items-center gap-3">
          {isInitialized && isAuthenticated ? (
            <button
              type="button"
              onClick={handleGoToWorkspace}
              disabled={gotoLoading}
              className="btn-primary btn-sm"
            >
              {gotoLoading ? 'Loading…' : 'Go to Workspace'} {!gotoLoading && <ArrowRight size={14} />}
            </button>
          ) : (
            <>
              <Link to="/login" className="btn-ghost btn-sm">Sign In</Link>
              <Link to="/register" className="btn-primary btn-sm">
                Get Started <ArrowRight size={14} />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden text-surface-300 hover:text-white transition-colors p-1"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      {menuOpen && (
        <div
          className="md:hidden border-t border-white/[0.08] px-6 py-5 space-y-4 animate-slide-down"
          style={{ background: 'rgba(11, 17, 32, 0.98)' }}
        >
          <a href="#features" className="block text-sm text-surface-300 hover:text-white" onClick={() => setMenuOpen(false)}>Features</a>
          <a href="#how-it-works" className="block text-sm text-surface-300 hover:text-white" onClick={() => setMenuOpen(false)}>How It Works</a>
          <div className="pt-4 border-t border-surface-700 flex flex-col gap-3">
            {isInitialized && isAuthenticated ? (
              <button onClick={handleGoToWorkspace} disabled={gotoLoading} className="btn-primary w-full justify-center">
                {gotoLoading ? 'Loading…' : 'Go to Workspace'}
              </button>
            ) : (
              <>
                <Link to="/login" className="btn-ghost w-full justify-center">Sign In</Link>
                <Link to="/register" className="btn-primary w-full justify-center">Get Started</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/* ─── Hero Section ───────────────────────────────────────────────── */
function HeroSection() {
  const { isAuthenticated, isInitialized } = useAuth();

  return (
    <section className="relative pt-32 pb-20 px-6 overflow-hidden bg-mesh">
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-40 left-1/2 -translate-x-1/2 w-[760px] h-[460px] rounded-full blur-[150px] opacity-20"
          style={{ background: 'radial-gradient(circle, rgba(251,191,36,0.35) 0%, rgba(249,115,22,0.18) 50%, transparent 70%)' }}
        />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-12">
          <div className="lg:col-span-5 text-left animate-fade-in">
            <div className="mb-6">
              <BrandLogo variant="full" size="sm" />
            </div>

            <h1 className="text-4xl md:text-5xl font-black leading-[1.1] tracking-tight mb-6 text-white">
              Plan. Collaborate.{' '}
              <span
                style={{
                  background: 'linear-gradient(90deg, #FDE68A 0%, #FBBF24 45%, #F97316 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                Deliver.
              </span>
            </h1>

            <p className="text-surface-300 text-base md:text-lg mb-8 leading-relaxed">
              SprintHive brings projects, tasks and teams together in one collaborative workspace.
              Plan your work, track progress and deliver projects with confidence.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              {isInitialized && isAuthenticated ? (
                <Link to="/app" className="btn-primary btn-lg justify-center">
                  Go to Workspace <ArrowRight size={18} />
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn-primary btn-lg justify-center">
                    Get Started <ArrowRight size={18} />
                  </Link>
                  <a href="#features" className="btn-ghost btn-lg justify-center">
                    Explore Features
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <InteractiveKanbanPreview />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── Features Section ───────────────────────────────────────────── */
function FeaturesSection() {
  return (
    <section id="features" className="py-20 px-6 border-t border-surface-700/60 bg-surface-900/60">
      <div className="max-w-7xl mx-auto">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400 mb-2">Capabilities</p>
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Built for engineering workflows
          </h2>
          <p className="text-surface-300 mt-3 text-sm md:text-base">
            Every feature below is actively implemented in SprintHive with role-based permissions and real-time sync.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map(({ icon: Icon, title, desc, tags }) => (
            <div key={title} className="card hover:border-amber-500/30 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 mb-4">
                <Icon size={20} />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
              <p className="text-sm text-surface-300 leading-relaxed mb-4">{desc}</p>
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span key={tag} className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-surface-800 text-surface-300 border border-surface-600">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── How It Works Section ───────────────────────────────────────── */
function HowItWorksSection() {
  return (
    <section id="how-it-works" className="py-20 px-6 border-t border-surface-700/60">
      <div className="max-w-7xl mx-auto">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400 mb-2">How It Works</p>
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            From planning to delivery in three steps
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {HOW_IT_WORKS.map((item) => (
            <div key={item.step} className="card">
              <span className="text-xs font-mono font-bold text-amber-400">{item.step}</span>
              <h3 className="text-xl font-bold text-white mt-2 mb-3">{item.title}</h3>
              <p className="text-sm text-surface-300 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── CTA Section ────────────────────────────────────────────────── */
function CTASection() {
  return (
    <section className="py-20 px-6 border-t border-surface-700/60 bg-surface-800/20">
      <div className="max-w-3xl mx-auto text-center">
        <div className="card p-10 md:p-12 border-amber-500/25">
          <div className="flex justify-center mb-5 group">
            <BrandLogo variant="symbol" size="lg" />
          </div>
          <h2 className="text-3xl font-extrabold text-white mb-4">
            Ready to organize your next sprint?
          </h2>
          <p className="text-surface-300 mb-8 max-w-md mx-auto text-sm md:text-base">
            Create an organization workspace, invite your engineering team, and ship together.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/register" className="btn-primary btn-lg w-full sm:w-auto justify-center">
              Get Started <ArrowRight size={18} />
            </Link>
            <Link to="/login" className="btn-ghost btn-lg w-full sm:w-auto justify-center">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── Footer ─────────────────────────────────────────────────────── */
function Footer() {
  return (
    <footer className="border-t border-surface-700 py-10 px-6 bg-[#0B1120]">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <Link to="/" className="group">
          <BrandLogo variant="full" size="xs" animated={false} />
        </Link>

        <p className="text-xs text-surface-300 text-center">
          Built by{' '}
          <a
            href="https://prajindev.vercel.app/"
            target="_blank"
            rel="noreferrer"
            className="text-amber-400 hover:text-amber-300 font-semibold underline underline-offset-2"
          >
            Prajin M
          </a>{' '}
          — Software &amp; AI Developer
        </p>

        <div className="flex items-center gap-6 text-xs text-surface-400">
          <a href="#features" className="hover:text-white transition-colors">Features</a>
          <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
          <a
            href="https://github.com/Prajin2k/SprintHive"
            target="_blank"
            rel="noreferrer"
            className="hover:text-white transition-colors"
          >
            GitHub
          </a>
          <Link to="/login" className="hover:text-white transition-colors">Sign In</Link>
        </div>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  return (
    <div className="dark min-h-screen bg-[#0B1120] text-white font-sans antialiased">
      <Navbar />
      <main>
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
