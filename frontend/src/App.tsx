import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Check, ChevronDown, Film, FolderKanban, HelpCircle, Layers, Lock, PenTool, User } from 'lucide-react';
import type { ClassItem, MediaSequence, Project, UserAccount, VideoItem } from './types';
import { api, subscribeLoading } from './api/client';
import { ProjectList } from './components/ProjectList';
import { MediaManager } from './components/MediaManager';
import { AnnotationWorkspace } from './components/AnnotationWorkspace';
import { AnalyticsSplitView } from './components/AnalyticsSplitView';
import { HelpView } from './components/HelpView';
import { DatasetRemixer } from './components/DatasetRemixer';

type Tab = 'projects' | 'media' | 'annotate' | 'analytics' | 'remix' | 'help';
const USERNAME_KEY = 'yolo_studio_username';

export default function App() {
  const [username, setUsername] = useState<string>(() => localStorage.getItem(USERNAME_KEY) || '');
  const [usernameModalOpen, setUsernameModalOpen] = useState<boolean>(
    () => !(localStorage.getItem(USERNAME_KEY) || '').trim()
  );
  const [usernameInput, setUsernameInput] = useState<string>(
    () => localStorage.getItem(USERNAME_KEY) || ''
  );
  const [knownUsers, setKnownUsers] = useState<UserAccount[]>([]);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [tab, setTab] = useState<Tab>('projects');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [sequences, setSequences] = useState<MediaSequence[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedSequenceId, setSelectedSequenceId] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(0);

  useEffect(() => {
    return subscribeLoading(setLoadingCount);
  }, []);

  useEffect(() => {
    if (usernameModalOpen || !username.trim()) {
      api.listUsers().then(setKnownUsers).catch(() => {});
    }
  }, [usernameModalOpen, username]);

  // Sync existing localStorage username with backend login record on startup
  useEffect(() => {
    if (username.trim()) {
      api.login(username.trim()).catch(() => {});
    }
  }, []);

  const loadProjects = useCallback(async () => {
    const list = await api.listProjects();
    setProjects(list);
    setSelectedProject((prev) => {
      if (!prev) return list[0] || null;
      return list.find((p) => p.id === prev.id) || list[0] || null;
    });
  }, []);

  const loadProjectDetails = useCallback(async (projectId: number) => {
    const [seqs, vids, cls] = await Promise.all([
      api.listSequences(projectId),
      api.listVideos(projectId),
      api.listClasses(projectId),
    ]);
    setSequences(seqs);
    setVideos(vids);
    setClasses(cls);
    setSelectedSequenceId((prev) => {
      if (prev && seqs.some((s) => s.id === prev)) return prev;
      const firstUnannotated = seqs.find(
        (s) => s.frame_count > 0 && s.annotated_frames < s.frame_count
      );
      return firstUnannotated?.id || seqs[0]?.id || null;
    });
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (selectedProject) {
      loadProjectDetails(selectedProject.id);
    } else {
      setSequences([]);
      setVideos([]);
      setClasses([]);
      setSelectedSequenceId(null);
    }
  }, [selectedProject?.id, loadProjectDetails]);

  // Strict workflow gates
  const hasProject = Boolean(selectedProject);
  const hasFrames = sequences.some((s) => s.frame_count > 0);
  const processedVideosCount = videos.filter((v) => v.processed === 1).length;
  const allVideosProcessed = videos.length === 0 || processedVideosCount === videos.length;
  const hasAnnotations =
    (selectedProject?.annotation_count || 0) > 0 ||
    sequences.some((s) => s.annotated_frames > 0);

  // Auto-redirect if current tab becomes locked when switching projects
  useEffect(() => {
    if (tab === 'help' || tab === 'remix') return;
    if (!hasProject && tab !== 'projects') {
      setTab('projects');
    } else if (hasProject && (!hasFrames || !allVideosProcessed) && (tab === 'annotate' || tab === 'analytics')) {
      setTab('media');
    } else if (hasProject && hasFrames && allVideosProcessed && !hasAnnotations && tab === 'analytics') {
      setTab('annotate');
    }
  }, [hasProject, hasFrames, allVideosProcessed, hasAnnotations, tab]);

  const handleSelectProject = async (p: Project) => {
    setSelectedProject(p);
    try {
      const [seqs, vids] = await Promise.all([
        api.listSequences(p.id),
        api.listVideos(p.id),
      ]);
      const projHasFrames = seqs.some((s) => s.frame_count > 0);
      const projAllVideosDone = vids.length === 0 || vids.every((v) => v.processed === 1);
      const firstUnannotated = seqs.find(
        (s) => s.frame_count > 0 && s.annotated_frames < s.frame_count
      );
      setSelectedSequenceId(firstUnannotated?.id || seqs[0]?.id || null);
      setTab(projHasFrames && projAllVideosDone ? 'annotate' : 'media');
    } catch {
      setTab('media');
    }
  };

  const handleOpenAnnotator = (seqId: number) => {
    if (!hasFrames || !allVideosProcessed) return;
    setSelectedSequenceId(seqId);
    setTab('annotate');
  };

  const steps: {
    id: Tab;
    stepNum: number;
    label: string;
    icon: typeof FolderKanban;
    enabled: boolean;
    done: boolean;
    lockReason: string;
  }[] = [
    {
      id: 'projects',
      stepNum: 1,
      label: 'Project',
      icon: FolderKanban,
      enabled: true,
      done: hasProject,
      lockReason: '',
    },
    {
      id: 'media',
      stepNum: 2,
      label: 'Media / Video',
      icon: Film,
      enabled: hasProject,
      done: hasFrames && allVideosProcessed,
      lockReason: 'Create or select a project first',
    },
    {
      id: 'annotate',
      stepNum: 3,
      label: 'Annotate',
      icon: PenTool,
      enabled: hasProject && hasFrames && allVideosProcessed,
      done: hasAnnotations,
      lockReason: !allVideosProcessed
        ? `Process all videos one-by-one first (${processedVideosCount}/${videos.length} done)`
        : 'Add a video & extract clips, or import images first',
    },
    {
      id: 'analytics',
      stepNum: 4,
      label: 'Split & Export',
      icon: BarChart3,
      enabled: hasProject && hasFrames && allVideosProcessed && hasAnnotations,
      done: false,
      lockReason: 'Annotate at least 1 box before splitting & exporting',
    },
  ];

  return (
    <div className="min-h-screen bg-[#D8DFDB] text-[#13241F] flex flex-col">
      {/* Header */}
      <header className="h-14 bg-[#EEF2EF] border-b border-[#C4CCC7] px-5 flex items-center justify-between shrink-0 sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setTab('projects')}
            className="flex items-center gap-2.5 text-left cursor-pointer focus:outline-none"
          >
            <div className="w-7 h-7 bg-[#E8553D] flex items-center justify-center font-mono-label text-xs font-bold text-white">
              YS
            </div>
            <span className="font-bold text-sm text-[#13241F] tracking-tight">
              YOLO Studio
            </span>
          </button>

          {projects.length > 0 && (
            <>
              <span className="text-[#9AA59F] font-mono-label text-xs">/</span>
              <div className="relative flex items-center">
                <select
                  value={selectedProject?.id || ''}
                  onChange={(e) => {
                    const p = projects.find((x) => x.id === Number(e.target.value));
                    if (p) setSelectedProject(p);
                  }}
                  className="appearance-none bg-[#E2E7E4] hover:bg-[#D8DFDB] border border-[#C4CCC7] text-[#13241F] font-mono-label text-xs pl-3 pr-8 py-1.5 cursor-pointer focus:outline-none focus:border-[#E8553D] transition-colors"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#76817B] absolute right-2.5 pointer-events-none" />
              </div>
            </>
          )}
        </div>

        {/* Strict Step-by-Step Workflow Stepper */}
        <nav className="flex items-center gap-1 bg-[#E2E7E4] p-1 rounded-full border border-[#C4CCC7]">
          {steps.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                disabled={!item.enabled}
                title={!item.enabled ? item.lockReason : `Step ${item.stepNum}: ${item.label}`}
                onClick={() => item.enabled && setTab(item.id)}
                className={`px-3 py-1.5 rounded-full font-mono-label text-[11px] flex items-center gap-1.5 transition-colors ${
                  !item.enabled
                    ? 'opacity-45 cursor-not-allowed text-[#76817B]'
                    : active
                    ? 'bg-[#E8553D] text-white cursor-pointer'
                    : 'text-[#13241F] hover:bg-[#D8DFDB] cursor-pointer'
                }`}
              >
                {!item.enabled ? (
                  <Lock className="w-3 h-3" />
                ) : item.done && !active ? (
                  <Check className="w-3.5 h-3.5 text-[#0B7A6F]" />
                ) : (
                  <Icon className="w-3.5 h-3.5" />
                )}
                <span>
                  {item.stepNum}. {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          {selectedProject && (
            <div className="hidden lg:flex items-center gap-3 font-mono-label text-[11px] text-[#76817B] tabular-nums">
              <span>{selectedProject.frame_count}F</span>
              <span>·</span>
              <span>{selectedProject.annotation_count}B</span>
              <span>·</span>
              <span>{selectedProject.class_count}C</span>
            </div>
          )}
          <button
            onClick={() => {
              setUsernameInput(username);
              setUsernameModalOpen(true);
            }}
            className="px-3 py-1.5 rounded-full font-mono-label text-[11px] flex items-center gap-1.5 border bg-[#E2E7E4] border-[#C4CCC7] text-[#13241F] hover:bg-[#D8DFDB] transition-colors cursor-pointer"
            title="Switch Annotator Username (used in export filenames)"
          >
            <User className="w-3.5 h-3.5 text-[#0B7A6F]" />
            <span>{username || 'Set User'}</span>
          </button>
          <button
            onClick={() => setTab('remix')}
            className={`px-3 py-1.5 rounded-full font-mono-label text-[11px] flex items-center gap-1.5 border transition-colors cursor-pointer ${
              tab === 'remix'
                ? 'bg-[#E8553D] border-[#E8553D] text-white'
                : 'bg-[#E2E7E4] border-[#C4CCC7] text-[#13241F] hover:bg-[#D8DFDB]'
            }`}
            title="Standalone Dataset Remixer (alter existing YOLO datasets)"
          >
            <Layers className="w-3.5 h-3.5" />
            Dataset Remixer
          </button>
          <button
            onClick={() => setTab('help')}
            className={`px-3 py-1.5 rounded-full font-mono-label text-[11px] flex items-center gap-1.5 border transition-colors cursor-pointer ${
              tab === 'help'
                ? 'bg-[#13241F] border-[#13241F] text-white'
                : 'bg-[#E2E7E4] border-[#C4CCC7] text-[#13241F] hover:bg-[#D8DFDB]'
            }`}
            title="Help & Keyboard Shortcuts"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Help
          </button>
        </div>
      </header>

      {/* Global Top Progress Bar */}
      {loadingCount > 0 && (
        <div className="h-0.5 w-full bg-[#E2E7E4] overflow-hidden fixed top-14 left-0 z-40">
          <div className="h-full w-1/3 bg-[#E8553D] animate-[loading-slide_1s_ease-in-out_infinite]" />
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-0">
        {tab === 'projects' && (
          <ProjectList
            projects={projects}
            selectedProject={selectedProject}
            onSelect={handleSelectProject}
            onRefresh={loadProjects}
          />
        )}

        {tab === 'media' && selectedProject && (
          <MediaManager
            projectId={selectedProject.id}
            sequences={sequences}
            videos={videos}
            onRefresh={() => {
              loadProjectDetails(selectedProject.id);
              loadProjects();
            }}
            onOpenAnnotator={handleOpenAnnotator}
          />
        )}

        {tab === 'annotate' && selectedProject && (
          <AnnotationWorkspace
            projectId={selectedProject.id}
            sequences={sequences}
            selectedSequenceId={selectedSequenceId}
            onSelectSequence={setSelectedSequenceId}
            classes={classes}
            onRefreshClasses={() => loadProjectDetails(selectedProject.id)}
            onAnnotationsSaved={() => {
              loadProjectDetails(selectedProject.id);
              loadProjects();
            }}
          />
        )}

        {tab === 'analytics' && selectedProject && (
          <AnalyticsSplitView
            projectId={selectedProject.id}
            projectName={selectedProject.name}
            username={username}
            onRefreshProject={() => {
              loadProjectDetails(selectedProject.id);
              loadProjects();
            }}
          />
        )}

        {tab === 'remix' && <DatasetRemixer />}
        {tab === 'help' && <HelpView />}
      </main>

      {(usernameModalOpen || !username.trim()) && (
        <div className="fixed inset-0 z-50 bg-[#13241F]/75 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = usernameInput.trim();
              if (!clean) return;
              setLoginBusy(true);
              setLoginError('');
              try {
                const user = await api.login(clean);
                localStorage.setItem(USERNAME_KEY, user.username);
                setUsername(user.username);
                setUsernameModalOpen(false);
              } catch (err: any) {
                setLoginError(err.message || 'Login failed');
              } finally {
                setLoginBusy(false);
              }
            }}
            className="w-full max-w-md bg-[#EEF2EF] border border-[#13241F] rounded-xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-[#C4CCC7] bg-[#E2E7E4] flex items-center gap-2">
              <User className="w-4 h-4 text-[#E8553D]" />
              <h3 className="text-sm font-bold text-[#13241F]">Annotator Login</h3>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-[#13241F]/80 leading-relaxed">
                Sign in with your username before using YOLO Studio. Your login username is saved in the database, recorded on dataset versions, and prefixed on exported filenames so datasets from multiple annotators stay uniquely identified.
              </p>
              {knownUsers.length > 0 && (
                <div>
                  <span className="font-mono-label text-[10px] text-[#76817B] block mb-1.5">
                    RECENT USERS
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {knownUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setUsernameInput(u.username)}
                        className={`font-mono-label text-[11px] px-2.5 py-1 border cursor-pointer transition-colors ${
                          usernameInput.trim() === u.username
                            ? 'bg-[#13241F] text-white border-[#13241F]'
                            : 'bg-white text-[#13241F] border-[#C4CCC7] hover:bg-[#D8DFDB]'
                        }`}
                      >
                        {u.username}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="font-mono-label text-[11px] text-[#76817B] block mb-1">
                  USERNAME
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  placeholder="e.g., sami, ravi, team_a"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full bg-white border border-[#C4CCC7] px-3 py-2 text-sm font-mono-label text-[#13241F] focus:outline-none focus:border-[#E8553D]"
                />
              </div>
              {loginError && (
                <p className="font-mono-label text-xs text-[#E8553D]">{loginError}</p>
              )}
              <div className="flex items-center justify-end gap-2">
                {username.trim() && (
                  <button
                    type="button"
                    onClick={() => setUsernameModalOpen(false)}
                    className="px-4 py-2 border border-[#76817B] text-[#13241F] font-mono-label text-xs cursor-pointer hover:bg-[#D8DFDB]"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!usernameInput.trim() || loginBusy}
                  className="px-4 py-2 bg-[#E8553D] hover:bg-[#C83E28] disabled:opacity-50 text-white font-mono-label text-xs cursor-pointer"
                >
                  {loginBusy ? 'Signing in...' : 'Login & Continue'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
