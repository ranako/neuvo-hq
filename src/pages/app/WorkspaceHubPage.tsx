import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  FolderKanban,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import { useFirebase } from '../../contexts/FirebaseContext';
import { useAppStore } from '../../stores/useAppStore';
import { Button, Card, EmptyState, Modal } from '../../components/ui';
import {
  AnnouncementPriority,
  computeProjectProgress,
  createKnowledgeArticle,
  createProject,
  createTask,
  deleteAnnouncement,
  deleteTask,
  markAnnouncementRead,
  postProjectDiscussion,
  ProjectDiscussionDoc,
  publishAnnouncement,
  subscribeProjectDiscussions,
  subscribeProjectTasks,
  TaskDoc,
  TaskPriority,
  TaskStatus,
  tsToMillis,
  updateTaskStatus,
} from '../../services/firebase';
import { formatRelativeTime } from '../../utils/helpers';

type HubTab = 'projects' | 'announcements' | 'knowledge';

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'In review',
  completed: 'Completed',
};

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  low: 'text-[#777C78] bg-[#F3F1EC] dark:bg-[#242724]',
  medium: 'text-[#3B6E8C] bg-[#3B6E8C]/10',
  high: 'text-[#D99A35] bg-[#D99A35]/15',
  urgent: 'text-[#D84A4A] bg-[#D84A4A]/15',
};

export function WorkspaceHubPage() {
  const {
    isFirebaseSession,
    userRole,
    isAdminOrOwner,
    projects,
    announcements,
    knowledgeArticles,
  } = useFirebase();
  const { employees, departments, currentUserId, pushToast } = useAppStore();

  const [tab, setTab] = useState<HubTab>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskDoc[]>([]);
  const [discussions, setDiscussions] = useState<ProjectDiscussionDoc[]>([]);
  const [discussionDraft, setDiscussionDraft] = useState('');

  // Modals
  const [projectModal, setProjectModal] = useState(false);
  const [taskModal, setTaskModal] = useState(false);
  const [announceModal, setAnnounceModal] = useState(false);
  const [kbModal, setKbModal] = useState(false);

  const [projForm, setProjForm] = useState({
    name: '',
    description: '',
    departmentId: departments[0]?.id ?? 'dept_dev',
    deadline: '',
  });
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedTo: currentUserId,
    priority: 'medium' as TaskPriority,
    dueDate: '',
  });
  const [annForm, setAnnForm] = useState({
    title: '',
    content: '',
    priority: 'normal' as AnnouncementPriority,
  });
  const [kbForm, setKbForm] = useState({
    title: '',
    category: 'Studio Guide',
    content: '',
  });

  const canManageProjects =
    userRole === 'owner' || userRole === 'administrator' || userRole === 'manager';

  const activeProject =
    projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;

  useEffect(() => {
    if (!isFirebaseSession || !activeProject) {
      setTasks([]);
      setDiscussions([]);
      return;
    }
    const unsubTasks = subscribeProjectTasks(activeProject.id, setTasks);
    const unsubDisc = subscribeProjectDiscussions(activeProject.id, setDiscussions);
    return () => {
      unsubTasks();
      unsubDisc();
    };
  }, [isFirebaseSession, activeProject?.id]);

  const progress = computeProjectProgress(tasks);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = await createProject({
        name: projForm.name,
        description: projForm.description,
        departmentId: projForm.departmentId,
        memberIds: employees.map((emp) => emp.id),
        deadline: projForm.deadline,
      });
      setSelectedProjectId(id);
      setProjectModal(false);
      setProjForm({ name: '', description: '', departmentId: departments[0]?.id ?? 'dept_dev', deadline: '' });
      pushToast({ title: 'Project created in Firestore', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not create project',
        description: err instanceof Error ? err.message : 'Check your role permissions.',
        variant: 'danger',
      });
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    try {
      await createTask({
        projectId: activeProject.id,
        projectName: activeProject.name,
        title: taskForm.title,
        description: taskForm.description,
        assignedTo: taskForm.assignedTo || null,
        priority: taskForm.priority,
        dueDate: taskForm.dueDate,
      });
      setTaskModal(false);
      setTaskForm({ title: '', description: '', assignedTo: currentUserId, priority: 'medium', dueDate: '' });
      pushToast({ title: 'Task added', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not create task',
        description: err instanceof Error ? err.message : 'Permission denied.',
        variant: 'danger',
      });
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !discussionDraft.trim()) return;
    try {
      await postProjectDiscussion(activeProject.id, discussionDraft.trim());
      setDiscussionDraft('');
    } catch (err) {
      pushToast({
        title: 'Could not post comment',
        description: err instanceof Error ? err.message : 'Permission denied.',
        variant: 'danger',
      });
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await publishAnnouncement({
        title: annForm.title,
        content: annForm.content,
        priority: annForm.priority,
        notifyMemberIds: employees.map((emp) => emp.id),
      });
      setAnnounceModal(false);
      setAnnForm({ title: '', content: '', priority: 'normal' });
      pushToast({ title: 'Announcement published', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not publish announcement',
        description: err instanceof Error ? err.message : 'Only Owners/Admins can publish.',
        variant: 'danger',
      });
    }
  };

  const handleCreateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createKnowledgeArticle({
        title: kbForm.title,
        category: kbForm.category,
        content: kbForm.content,
      });
      setKbModal(false);
      setKbForm({ title: '', category: 'Studio Guide', content: '' });
      pushToast({ title: 'Guide added to Knowledge Hub', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not publish guide',
        description: err instanceof Error ? err.message : 'Permission denied.',
        variant: 'danger',
      });
    }
  };

  if (!isFirebaseSession) {
    return (
      <div className="max-w-[900px] mx-auto py-8">
        <Card className="p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-xl bg-[#F5DADC]/60 dark:bg-[#982D35]/20 text-[#982D35] dark:text-[#F5DADC] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold">Sign in to access Neuvo Haus Projects &amp; Hub</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] max-w-md mx-auto leading-relaxed">
            Projects, tasks, announcements, and the internal knowledge base are backed live by
            Firebase Firestore with role-based security rules. Sign in with your Neuvo Haus account
            to collaborate.
          </p>
          <Link to="/login" className="inline-block">
            <Button>Sign in with Firebase Auth</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Projects, Announcements &amp; Hub</h1>
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
            Live Neuvo Haus delivery tracking, company bulletins, and internal studio documentation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tab === 'projects' && canManageProjects && (
            <Button onClick={() => setProjectModal(true)}>
              <Plus className="w-4 h-4" /> New Project
            </Button>
          )}
          {tab === 'announcements' && isAdminOrOwner && (
            <Button onClick={() => setAnnounceModal(true)}>
              <Plus className="w-4 h-4" /> Publish Announcement
            </Button>
          )}
          {tab === 'knowledge' && canManageProjects && (
            <Button onClick={() => setKbModal(true)}>
              <Plus className="w-4 h-4" /> New Guide
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-[#E5E2DC] dark:border-[#2D302D] pb-3">
        {[
          { id: 'projects' as const, label: `Projects (${projects.length})`, icon: FolderKanban },
          { id: 'announcements' as const, label: `Announcements (${announcements.length})`, icon: Megaphone },
          { id: 'knowledge' as const, label: `Knowledge Hub (${knowledgeArticles.length})`, icon: BookOpen },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              tab === id
                ? 'bg-[#982D35] text-white'
                : 'text-[#777C78] dark:text-[#9EA39E] hover:bg-white dark:hover:bg-[#1B1D1B]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* PROJECTS TAB */}
      {tab === 'projects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2.5">
            {projects.length === 0 ? (
              <Card className="p-6">
                <EmptyState
                  icon={<FolderKanban className="w-5 h-5" />}
                  title="No projects yet"
                  description={
                    canManageProjects
                      ? 'Create the first Neuvo Haus project to start assigning tasks.'
                      : 'You will see projects here once added by a manager or admin.'
                  }
                />
              </Card>
            ) : (
              projects.map((p) => {
                const dept = departments.find((d) => d.id === p.departmentId);
                const selected = activeProject?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProjectId(p.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white dark:bg-[#1B1D1B] border-[#982D35] shadow-sm'
                        : 'bg-white dark:bg-[#1B1D1B] border-[#E5E2DC] dark:border-[#2D302D] hover:border-[#982D35]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{p.name}</span>
                      <span className="text-[11px] font-mono uppercase text-[#777C78]">
                        {p.status}
                      </span>
                    </div>
                    {p.description && (
                      <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1 line-clamp-2">
                        {p.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-[#777C78] mt-3">
                      <span>{dept?.name ?? 'Neuvo Haus'}</span>
                      <span>{p.deadline ? `Due ${p.deadline}` : `${p.memberIds.length} members`}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {activeProject ? (
              <>
                <Card className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold">{activeProject.name}</h2>
                      <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">
                        {activeProject.description || 'Active Neuvo Haus studio project.'}
                      </p>
                    </div>
                    {canManageProjects && (
                      <Button size="sm" onClick={() => setTaskModal(true)}>
                        <Plus className="w-3.5 h-3.5" /> Add Task
                      </Button>
                    )}
                  </div>

                  {/* Progress bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#777C78] dark:text-[#9EA39E]">Completion</span>
                      <span className="font-mono font-semibold">{progress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F3F1EC] dark:bg-[#242724] overflow-hidden">
                      <div
                        className="h-full bg-[#23865B] transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Task list */}
                  <div className="divide-y divide-[#E5E2DC] dark:divide-[#2D302D] pt-2">
                    {tasks.length === 0 ? (
                      <p className="text-xs text-[#777C78] py-4 text-center">
                        No tasks in this project yet.
                      </p>
                    ) : (
                      tasks.map((t) => {
                        const assignee = employees.find((e) => e.id === t.assignedTo);
                        return (
                          <div
                            key={t.id}
                            className="py-3 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p
                                  className={`text-xs font-semibold ${
                                    t.status === 'completed' ? 'line-through text-[#777C78]' : ''
                                  }`}
                                >
                                  {t.title}
                                </p>
                                <span
                                  className={`text-[10px] font-medium px-2 py-0.5 rounded ${PRIORITY_STYLE[t.priority]}`}
                                >
                                  {t.priority}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#777C78] mt-0.5">
                                {assignee ? `Assigned to ${assignee.name}` : 'Unassigned'}
                                {t.dueDate ? ` · Due ${t.dueDate}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                value={t.status}
                                onChange={(e) =>
                                  void updateTaskStatus(
                                    activeProject.id,
                                    t.id,
                                    e.target.value as TaskStatus
                                  )
                                }
                                className="text-xs rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] px-2.5 py-1"
                              >
                                {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((st) => (
                                  <option key={st} value={st}>
                                    {STATUS_LABELS[st]}
                                  </option>
                                ))}
                              </select>
                              {canManageProjects && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-[#D84A4A]"
                                  onClick={() => void deleteTask(activeProject.id, t.id)}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </Card>

                {/* Project Discussions */}
                <Card className="p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <MessageSquare className="w-4 h-4 text-[#982D35]" />
                    <span>Project Discussion</span>
                  </div>
                  <div className="space-y-2.5 max-h-56 overflow-y-auto">
                    {discussions.length === 0 ? (
                      <p className="text-xs text-[#777C78]">No comments yet.</p>
                    ) : (
                      discussions.map((d) => {
                        const author = employees.find((e) => e.id === d.authorId);
                        return (
                          <div
                            key={d.id}
                            className="p-3 rounded-lg bg-[#FAF8F4] dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">{author?.name ?? 'Team Member'}</span>
                              <span className="text-[11px] text-[#777C78]">
                                {formatRelativeTime(tsToMillis(d.createdAt))}
                              </span>
                            </div>
                            <p className="mt-1 text-[#252827] dark:text-[#F2F1ED]">{d.content}</p>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <form onSubmit={handlePostDiscussion} className="flex gap-2 pt-1">
                    <input
                      value={discussionDraft}
                      onChange={(e) => setDiscussionDraft(e.target.value)}
                      placeholder="Post a project update..."
                      className="flex-1 text-xs px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
                    />
                    <Button size="sm" type="submit">
                      <Send className="w-3.5 h-3.5" /> Post
                    </Button>
                  </form>
                </Card>
              </>
            ) : (
              <Card className="p-10">
                <EmptyState
                  icon={<FolderKanban className="w-5 h-5" />}
                  title="Select or create a project"
                  description="Track Neuvo Haus deliverables, assign tasks, and hold project discussions."
                />
              </Card>
            )}
          </div>
        </div>
      )}

      {/* ANNOUNCEMENTS TAB */}
      {tab === 'announcements' && (
        <div className="space-y-3">
          {announcements.length === 0 ? (
            <Card className="p-8">
              <EmptyState
                icon={<Megaphone className="w-5 h-5" />}
                title="No announcements yet"
                description="Company-wide updates from Neuvo Haus leadership will appear here."
              />
            </Card>
          ) : (
            announcements.map((a) => {
              const author = employees.find((e) => e.id === a.authorId);
              const isRead = a.readByIds.includes(currentUserId);
              return (
                <Card key={a.id} className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold">{a.title}</h3>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#F5DADC]/60 text-[#982D35]">
                          {a.priority}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#777C78] mt-0.5">
                        Posted by {author?.name ?? 'Leadership'} ·{' '}
                        {formatRelativeTime(tsToMillis(a.createdAt))} · Read by {a.readByIds.length}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isRead ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void markAnnouncementRead(a.id)}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark read
                        </Button>
                      ) : (
                        <span className="text-[11px] text-[#23865B] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledged
                        </span>
                      )}
                      {isAdminOrOwner && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[#D84A4A]"
                          onClick={() => void deleteAnnouncement(a.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#252827] dark:text-[#F2F1ED] whitespace-pre-wrap">
                    {a.content}
                  </p>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* KNOWLEDGE HUB TAB */}
      {tab === 'knowledge' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {knowledgeArticles.length === 0 ? (
            <Card className="p-8 md:col-span-2">
              <EmptyState
                icon={<BookOpen className="w-5 h-5" />}
                title="Knowledge Hub is empty"
                description="Document Neuvo Haus handbooks, SOPs, and engineering or creative standards here."
              />
            </Card>
          ) : (
            knowledgeArticles.map((art) => (
              <Card key={art.id} className="p-5 space-y-2">
                <span className="text-[11px] font-mono uppercase text-[#982D35] dark:text-[#F5DADC]">
                  {art.category}
                </span>
                <h3 className="text-sm font-semibold">{art.title}</h3>
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] whitespace-pre-wrap leading-relaxed">
                  {art.content}
                </p>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal open={projectModal} onClose={() => setProjectModal(false)} title="Create Project">
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">Project name</label>
            <input
              required
              value={projForm.name}
              onChange={(e) => setProjForm({ ...projForm, name: e.target.value })}
              placeholder="e.g. Neuvo HQ 3D Spatial Phase"
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Department</label>
              <select
                value={projForm.departmentId}
                onChange={(e) => setProjForm({ ...projForm, departmentId: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Target deadline</label>
              <input
                type="date"
                value={projForm.deadline}
                onChange={(e) => setProjForm({ ...projForm, deadline: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Description</label>
            <textarea
              rows={3}
              value={projForm.description}
              onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setProjectModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Project</Button>
          </div>
        </form>
      </Modal>

      {/* Create Task Modal */}
      <Modal open={taskModal} onClose={() => setTaskModal(false)} title="Assign New Task">
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">Task title</label>
            <input
              required
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="e.g. Finalize studio floor plan assets"
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Assignee</label>
              <select
                value={taskForm.assignedTo}
                onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Priority</label>
              <select
                value={taskForm.priority}
                onChange={(e) =>
                  setTaskForm({ ...taskForm, priority: e.target.value as TaskPriority })
                }
                className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Due date</label>
            <input
              type="date"
              value={taskForm.dueDate}
              onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTaskModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Task</Button>
          </div>
        </form>
      </Modal>

      {/* Announcement Modal */}
      <Modal
        open={announceModal}
        onClose={() => setAnnounceModal(false)}
        title="Publish Company Announcement"
      >
        <form onSubmit={handlePublishAnnouncement} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">Headline</label>
            <input
              required
              value={annForm.title}
              onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Priority</label>
            <select
              value={annForm.priority}
              onChange={(e) =>
                setAnnForm({ ...annForm, priority: e.target.value as AnnouncementPriority })
              }
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            >
              <option value="normal">Normal</option>
              <option value="important">Important</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Announcement body</label>
            <textarea
              required
              rows={4}
              value={annForm.content}
              onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAnnounceModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Publish</Button>
          </div>
        </form>
      </Modal>

      {/* Knowledge Article Modal */}
      <Modal open={kbModal} onClose={() => setKbModal(false)} title="Publish Knowledge Guide">
        <form onSubmit={handleCreateArticle} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">Title</label>
            <input
              required
              value={kbForm.title}
              onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Category</label>
            <input
              required
              value={kbForm.category}
              onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Content</label>
            <textarea
              required
              rows={5}
              value={kbForm.content}
              onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })}
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setKbModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Publish Guide</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
