import React, { useEffect, useRef, useState } from 'react';
import { DocumentSnapshot } from 'firebase/firestore';
import { Send, Plus, MessageSquare, Users, Pencil, Trash2, Check, X } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { Avatar, Button, Card, EmptyState, Modal } from '../../components/ui';
import { formatTime } from '../../utils/helpers';
import {
  createGroupConversation,
  editMessage,
  loadOlderMessages,
  MessageDoc,
  softDeleteMessage,
  subscribeRecentMessages,
  tsToMillis,
} from '../../services/firebase';

export function MessagesPage() {
  const {
    backendMode,
    conversations,
    messages,
    employees,
    currentUserId,
    sendMessage,
    startOrOpenConversation,
    markConversationRead,
    pushToast,
  } = useAppStore();

  const myConversations = conversations
    .filter((c) => c.participantIds.includes(currentUserId))
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt);

  const [activeConvId, setActiveConvId] = useState<string | null>(myConversations[0]?.id ?? null);
  const [draft, setDraft] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);

  // Live Firestore paginated messages state
  const [liveMessages, setLiveMessages] = useState<MessageDoc[]>([]);
  const [olderMessages, setOlderMessages] = useState<MessageDoc[]>([]);
  const [cursorDoc, setCursorDoc] = useState<DocumentSnapshot | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  // Edit message state
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  // Group chat modal state
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);

  const activeConv =
    myConversations.find((c) => c.id === activeConvId) ?? myConversations[0] ?? null;

  useEffect(() => {
    if (activeConv?.id) {
      markConversationRead(activeConv.id);
    }
  }, [activeConv?.id, markConversationRead]);

  // Subscribe to bounded recent messages in Firebase mode
  useEffect(() => {
    if (backendMode !== 'firebase' || !activeConv?.id) {
      setLiveMessages([]);
      setOlderMessages([]);
      setCursorDoc(null);
      setHasMoreOlder(false);
      return;
    }
    setOlderMessages([]);
    const unsub = subscribeRecentMessages(activeConv.id, (recent, oldest) => {
      setLiveMessages(recent);
      setCursorDoc((prev) => prev ?? oldest);
      setHasMoreOlder(recent.length >= 30);
    });
    return () => unsub();
  }, [backendMode, activeConv?.id]);

  const handleLoadOlder = async () => {
    if (!activeConv?.id || !cursorDoc || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await loadOlderMessages(activeConv.id, cursorDoc);
      setOlderMessages((prev) => [...res.messages, ...prev]);
      setCursorDoc(res.nextCursor);
      setHasMoreOlder(res.messages.length >= 30);
    } catch {
      pushToast({ title: 'Could not load older messages', variant: 'danger' });
    } finally {
      setLoadingOlder(false);
    }
  };

  const displayMessages =
    backendMode === 'firebase'
      ? [...olderMessages, ...liveMessages].map((m) => ({
          id: m.id,
          senderId: m.senderId,
          text: m.content,
          createdAt: tsToMillis(m.createdAt),
          edited: Boolean(m.editedAt),
          isDeleted: m.isDeleted,
        }))
      : activeConv
      ? messages
          .filter((m) => m.conversationId === activeConv.id)
          .map((m) => ({
            id: m.id,
            senderId: m.senderId,
            text: m.text,
            createdAt: m.createdAt,
            edited: false,
            isDeleted: false,
          }))
      : [];

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayMessages.length, activeConv?.id]);

  const isGroup = activeConv?.type === 'group';
  const peerId = !isGroup
    ? activeConv?.participantIds.find((id) => id !== currentUserId)
    : undefined;
  const peer = peerId ? employees.find((e) => e.id === peerId) : undefined;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
    sendMessage(activeConv.id, draft);
    setDraft('');
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!activeConv || !editText.trim()) return;
    try {
      await editMessage(activeConv.id, msgId, editText);
      setEditingMsgId(null);
      setEditText('');
    } catch {
      pushToast({ title: 'Could not edit message', variant: 'danger' });
    }
  };

  const handleSoftDelete = async (msgId: string) => {
    if (!activeConv) return;
    try {
      await softDeleteMessage(activeConv.id, msgId);
    } catch {
      pushToast({ title: 'Could not delete message', variant: 'danger' });
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupTitle.trim() || groupMembers.length === 0) return;
    try {
      const id = await createGroupConversation({
        title: groupTitle.trim(),
        participantIds: groupMembers,
      });
      setActiveConvId(id);
      setGroupModalOpen(false);
      setGroupTitle('');
      setGroupMembers([]);
      pushToast({ title: 'Group conversation created', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Could not create group chat',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'danger',
      });
    }
  };

  return (
    <Card className="max-w-[1200px] mx-auto h-[calc(100vh-120px)] min-h-[520px] flex flex-col sm:flex-row overflow-hidden">
      {/* Conversation Sidebar */}
      <div className="w-full sm:w-72 border-b sm:border-b-0 sm:border-r border-[#E5E2DC] dark:border-[#2D302D] flex flex-col shrink-0 max-h-56 sm:max-h-none">
        <div className="p-4 border-b border-[#E5E2DC] dark:border-[#2D302D] flex items-center justify-between gap-1">
          <h1 className="text-sm font-semibold">Messages</h1>
          <div className="flex items-center gap-1">
            {backendMode === 'firebase' && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setGroupModalOpen(true)}
                title="Create group channel"
              >
                <Users className="w-3.5 h-3.5" />
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setNewChatOpen(!newChatOpen)}
              aria-label="Start new conversation"
            >
              <Plus className="w-4 h-4" /> New
            </Button>
          </div>
        </div>

        {newChatOpen && (
          <div className="p-3 border-b border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] space-y-1 max-h-48 overflow-y-auto">
            <p className="text-xs font-medium text-[#777C78] dark:text-[#9EA39E] mb-1.5">
              Select colleague
            </p>
            {employees
              .filter((e) => e.id !== currentUserId)
              .map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => {
                    const id = startOrOpenConversation(e.id);
                    setActiveConvId(id);
                    setNewChatOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-md text-xs hover:bg-[#FFFFFF] dark:hover:bg-[#1B1D1B] flex items-center gap-2 cursor-pointer"
                >
                  <Avatar
                    src={e.avatarUrl}
                    alt={e.name}
                    initials={e.initials}
                    color={e.avatarColor}
                    status={e.status}
                    size="xs"
                  />
                  <span className="truncate">{e.name}</span>
                </button>
              ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-[#E5E2DC] dark:divide-[#2D302D]">
          {myConversations.map((c) => {
            const convIsGroup = c.type === 'group';
            const otherId = !convIsGroup
              ? c.participantIds.find((id) => id !== currentUserId)
              : undefined;
            const other = otherId ? employees.find((e) => e.id === otherId) : undefined;
            const localLast = messages.filter((m) => m.conversationId === c.id).slice(-1)[0];
            const preview = c.lastMessage || localLast?.text || 'Start a conversation';
            if (!convIsGroup && !other) return null;

            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveConvId(c.id)}
                className={`w-full p-3.5 text-left flex items-center gap-3 hover:bg-[#FAF8F4] dark:hover:bg-[#242724] cursor-pointer transition-colors ${
                  activeConv?.id === c.id ? 'bg-[#F5DADC]/35 dark:bg-[#982D35]/15' : ''
                }`}
              >
                {convIsGroup ? (
                  <div className="w-8 h-8 rounded-full bg-[#982D35]/15 text-[#982D35] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                ) : (
                  <Avatar
                    src={other?.avatarUrl}
                    alt={other?.name ?? 'Colleague'}
                    initials={other?.initials ?? 'NH'}
                    color={other?.avatarColor ?? '#982D35'}
                    status={other?.status ?? 'offline'}
                    size="sm"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {convIsGroup ? c.title || 'Studio Group' : other?.name}
                    </span>
                    {c.unreadCount > 0 && (
                      <span className="text-[11px] font-mono font-semibold text-[#982D35]">
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#777C78] dark:text-[#9EA39E] truncate mt-0.5">
                    {preview}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Thread */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {activeConv && (isGroup || peer) ? (
          <>
            <div className="px-5 py-3.5 border-b border-[#E5E2DC] dark:border-[#2D302D] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {isGroup ? (
                  <div className="w-8 h-8 rounded-full bg-[#982D35]/15 text-[#982D35] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                ) : (
                  <Avatar
                    src={peer?.avatarUrl}
                    alt={peer?.name ?? ''}
                    initials={peer?.initials ?? 'NH'}
                    color={peer?.avatarColor ?? '#982D35'}
                    status={peer?.status ?? 'offline'}
                    size="sm"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {isGroup ? activeConv.title || 'Studio Group' : peer?.name}
                  </p>
                  <p className="text-xs text-[#777C78] dark:text-[#9EA39E] truncate">
                    {isGroup
                      ? `${activeConv.participantIds.length} participants`
                      : peer?.title}
                  </p>
                </div>
              </div>
              <span className="text-xs text-[#777C78] dark:text-[#9EA39E] whitespace-nowrap">
                {backendMode === 'firebase' ? 'Live Firestore' : 'Saved locally'}
              </span>
            </div>

            <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-[#FAF8F4] dark:bg-[#141514]">
              {backendMode === 'firebase' && hasMoreOlder && (
                <div className="text-center">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={loadingOlder}
                    onClick={handleLoadOlder}
                  >
                    {loadingOlder ? 'Loading...' : 'Load older messages'}
                  </Button>
                </div>
              )}

              {displayMessages.length === 0 ? (
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] text-center py-8">
                  No messages yet. Say hello.
                </p>
              ) : (
                displayMessages.map((m) => {
                  const mine = m.senderId === currentUserId;
                  const sender = employees.find((e) => e.id === m.senderId);
                  const isEditing = editingMsgId === m.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`group max-w-md px-4 py-2.5 rounded-xl text-xs leading-relaxed ${
                          mine
                            ? 'bg-[#982D35] text-white'
                            : 'bg-[#FFFFFF] dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D]'
                        }`}
                      >
                        {isGroup && !mine && (
                          <p className="text-[10px] font-semibold text-[#982D35] dark:text-[#F5DADC] mb-0.5">
                            {sender?.name ?? 'Colleague'}
                          </p>
                        )}
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              className="text-xs px-2 py-1 rounded bg-white text-[#252827] flex-1"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveEdit(m.id)}
                              className="p-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="p-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p className={m.isDeleted ? 'italic opacity-75' : ''}>{m.text}</p>
                        )}
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <p
                            className={`text-[10px] font-mono tabular-nums ${
                              mine ? 'text-white/75' : 'text-[#777C78] dark:text-[#9EA39E]'
                            }`}
                          >
                            {formatTime(m.createdAt)}
                            {m.edited && !m.isDeleted ? ' · edited' : ''}
                          </p>
                          {backendMode === 'firebase' && mine && !m.isDeleted && !isEditing && (
                            <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(m.id);
                                  setEditText(m.text);
                                }}
                                className="p-0.5 text-white/80 hover:text-white cursor-pointer"
                                title="Edit message"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSoftDelete(m.id)}
                                className="p-0.5 text-white/80 hover:text-white cursor-pointer"
                                title="Delete message"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={threadEndRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="p-3.5 border-t border-[#E5E2DC] dark:border-[#2D302D] flex gap-2 bg-[#FFFFFF] dark:bg-[#1B1D1B]"
            >
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message ${isGroup ? activeConv.title || 'group' : peer?.name}...`}
                className="flex-1 text-sm px-3.5 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514] focus:outline-none focus:border-[#982D35]"
              />
              <Button type="submit">
                <Send className="w-4 h-4" /> Send
              </Button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <EmptyState
              icon={<MessageSquare className="w-5 h-5" />}
              title="Select a conversation"
              description="Choose a colleague from the sidebar or start a new conversation."
            />
          </div>
        )}
      </div>

      {/* Create Group Modal */}
      <Modal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        title="New Group Conversation"
      >
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">Channel / Group name</label>
            <input
              required
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="e.g. Creative Studio Sync"
              className="w-full text-sm px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2D302D] bg-[#FAF8F4] dark:bg-[#141514]"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5">Select colleagues</label>
            <div className="max-h-44 overflow-y-auto space-y-1 border border-[#E5E2DC] dark:border-[#2D302D] rounded-lg p-2">
              {employees
                .filter((e) => e.id !== currentUserId)
                .map((e) => {
                  const checked = groupMembers.includes(e.id);
                  return (
                    <label
                      key={e.id}
                      className="flex items-center gap-2 text-xs px-2 py-1.5 rounded hover:bg-[#FAF8F4] dark:hover:bg-[#242724] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setGroupMembers((prev) =>
                            checked ? prev.filter((id) => id !== e.id) : [...prev, e.id]
                          )
                        }
                      />
                      <span>{e.name}</span>
                      <span className="text-[#777C78]">· {e.title}</span>
                    </label>
                  );
                })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGroupModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={groupMembers.length === 0}>
              Create Group
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
