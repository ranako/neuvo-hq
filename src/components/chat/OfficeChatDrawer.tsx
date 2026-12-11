import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Maximize2, MessageSquare, Send, Users, X } from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { useChatDrawerStore } from '../../stores/useChatDrawerStore';
import { useCallStore } from '../../stores/useCallStore';
import { Avatar } from '../ui';
import { formatTime } from '../../utils/helpers';
import {
  createOrOpenDirectConversation,
  ensureTeamConversationJoined,
  MessageDoc,
  subscribeRecentMessages,
  TEAM_CONVERSATION_ID,
  tsToMillis,
} from '../../services/firebase';

export function OfficeChatDrawer() {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    backendMode,
    conversations,
    messages: localMessages,
    employees,
    currentUserId,
    notifications,
    sendMessage,
    startOrOpenConversation,
    markNotificationRead,
    pushToast,
  } = useAppStore();

  const {
    isOpen,
    activeConversationId,
    pendingDirectUserId,
    openDrawer,
    setActiveConversationId,
    clearPendingDirectUser,
    closeDrawer,
  } = useChatDrawerStore();

  const videoStageOpen = useCallStore((s) => s.callMode === 'video' && Boolean(s.roomId));

  const [liveMessages, setLiveMessages] = useState<MessageDoc[]>([]);
  const [draft, setDraft] = useState('');
  const [openingThread, setOpeningThread] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const colleagues = useMemo(
    () => employees.filter((e) => e.id !== currentUserId),
    [employees, currentUserId]
  );

  const unreadMessageNotifs = useMemo(
    () =>
      notifications.filter(
        (n) => !n.read && n.type === 'message' && (n.userId === currentUserId || n.userId === 'all')
      ),
    [notifications, currentUserId]
  );

  // Resolve pending 1-to-1 DM open requests (e.g. from clicking "Chat" on a colleague's cabin)
  useEffect(() => {
    if (!pendingDirectUserId) return;
    let cancelled = false;

    const openDm = async () => {
      setOpeningThread(true);
      try {
        if (backendMode === 'firebase') {
          const convId = await createOrOpenDirectConversation(pendingDirectUserId);
          if (!cancelled) setActiveConversationId(convId);
        } else {
          const convId = startOrOpenConversation(pendingDirectUserId);
          if (!cancelled) setActiveConversationId(convId);
        }
      } catch (err) {
        if (!cancelled) {
          pushToast({
            title: 'Could not open direct chat',
            description: err instanceof Error ? err.message : 'Please try again.',
            variant: 'danger',
          });
        }
      } finally {
        if (!cancelled) {
          setOpeningThread(false);
          clearPendingDirectUser();
        }
      }
    };

    void openDm();
    return () => {
      cancelled = true;
    };
  }, [
    pendingDirectUserId,
    backendMode,
    setActiveConversationId,
    clearPendingDirectUser,
    startOrOpenConversation,
    pushToast,
  ]);

  // Default to the shared Neuvo Haus Team channel when opening the drawer with no thread selected
  useEffect(() => {
    if (!isOpen || activeConversationId || pendingDirectUserId) return;
    const teamConv = conversations.find((c) => c.id === TEAM_CONVERSATION_ID);
    if (teamConv) {
      setActiveConversationId(teamConv.id);
      return;
    }
    if (backendMode === 'firebase') {
      void ensureTeamConversationJoined()
        .then((id) => setActiveConversationId(id))
        .catch(() => {
          if (conversations[0]) setActiveConversationId(conversations[0].id);
        });
    } else if (conversations[0]) {
      setActiveConversationId(conversations[0].id);
    }
  }, [
    isOpen,
    activeConversationId,
    pendingDirectUserId,
    conversations,
    backendMode,
    setActiveConversationId,
  ]);

  // Mark unread message notifications read when drawer opens
  useEffect(() => {
    if (!isOpen || unreadMessageNotifs.length === 0) return;
    unreadMessageNotifs.forEach((n) => markNotificationRead(n.id));
  }, [isOpen, unreadMessageNotifs, markNotificationRead]);

  // Live Firestore message listener for the active drawer thread (zero reload)
  useEffect(() => {
    if (!isOpen || backendMode !== 'firebase' || !activeConversationId) {
      setLiveMessages([]);
      return;
    }
    const unsub = subscribeRecentMessages(activeConversationId, (recent) => {
      setLiveMessages(recent);
    });
    return () => unsub();
  }, [isOpen, backendMode, activeConversationId]);

  const activeConv = conversations.find((c) => c.id === activeConversationId) ?? null;

  const displayMessages = useMemo(() => {
    if (!activeConversationId) return [];
    if (backendMode === 'firebase') {
      return liveMessages.map((m) => ({
        id: m.id,
        senderId: m.senderId,
        text: m.content,
        createdAt: tsToMillis(m.createdAt),
        isDeleted: m.isDeleted,
      }));
    }
    return localMessages
      .filter((m) => m.conversationId === activeConversationId)
      .map((m) => ({
        id: m.id,
        senderId: m.senderId,
        text: m.text,
        createdAt: m.createdAt,
        isDeleted: false,
      }));
  }, [activeConversationId, backendMode, liveMessages, localMessages]);

  // Auto-scroll to newest live message
  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, displayMessages.length, activeConversationId]);

  // Hide floating chat button when on full Messages page or inside full-screen Video Call Stage
  if (location.pathname.startsWith('/app/messages') || videoStageOpen) {
    return null;
  }

  const isTeamChannel =
    activeConversationId === TEAM_CONVERSATION_ID || activeConv?.type === 'group';
  const peerId = !isTeamChannel
    ? activeConv?.participantIds.find((id) => id !== currentUserId)
    : undefined;
  const peer = peerId ? employees.find((e) => e.id === peerId) : undefined;

  const handleSelectTeam = async () => {
    if (backendMode === 'firebase') {
      setOpeningThread(true);
      try {
        const id = await ensureTeamConversationJoined();
        setActiveConversationId(id);
      } catch {
        setActiveConversationId(TEAM_CONVERSATION_ID);
      } finally {
        setOpeningThread(false);
      }
    } else {
      setActiveConversationId(TEAM_CONVERSATION_ID);
    }
  };

  const handleSelectColleague = async (colleagueId: string) => {
    if (backendMode === 'firebase') {
      setOpeningThread(true);
      try {
        const convId = await createOrOpenDirectConversation(colleagueId);
        setActiveConversationId(convId);
      } catch (err) {
        pushToast({
          title: 'Could not open chat',
          description: err instanceof Error ? err.message : 'Check connection.',
          variant: 'danger',
        });
      } finally {
        setOpeningThread(false);
      }
    } else {
      const convId = startOrOpenConversation(colleagueId);
      setActiveConversationId(convId);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversationId || !draft.trim()) return;
    sendMessage(activeConversationId, draft);
    setDraft('');
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => openDrawer()}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#191919] dark:bg-[#F5F5F2] text-[#F5F5F2] dark:text-[#191919] border border-[#2E312E] dark:border-[#E5E2DC] shadow-arch-float hover:opacity-95 transition-opacity cursor-pointer"
        aria-label="Open live office chat"
      >
        <MessageSquare className="w-4 h-4 text-[#F09BA1] dark:text-[#982D35]" />
        <span className="text-xs font-semibold">Office Chat</span>
        {unreadMessageNotifs.length > 0 && (
          <span className="px-1.5 py-0.5 rounded-md bg-[#982D35] text-white text-[10px] font-mono tabular-nums font-semibold">
            {unreadMessageNotifs.length}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 w-[360px] sm:w-[392px] max-w-[calc(100vw-2rem)] h-[520px] max-h-[calc(100vh-5rem)] rounded-2xl bg-white dark:bg-[#191B19] border border-[#E5E2DC] dark:border-[#2E312E] shadow-arch-float flex flex-col overflow-hidden text-[#191919] dark:text-[#F5F5F2]">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#E5E2DC] dark:border-[#2E312E] flex items-center justify-between gap-2 bg-[#FAF8F4] dark:bg-[#141514]">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-[#982D35] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">Neuvo Haus Live Chat</p>
            <p className="text-[10px] text-[#23865B] dark:text-[#4BB884]">
              Instant real-time sync
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              closeDrawer();
              navigate('/app/messages');
            }}
            className="p-1.5 rounded-lg text-[#777C78] hover:text-[#191919] dark:hover:text-[#F5F5F2] hover:bg-[#E5E2DC]/60 dark:hover:bg-[#242724] cursor-pointer"
            title="Open full Messages view"
            aria-label="Open full Messages view"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={closeDrawer}
            className="p-1.5 rounded-lg text-[#777C78] hover:text-[#191919] dark:hover:text-[#F5F5F2] hover:bg-[#E5E2DC]/60 dark:hover:bg-[#242724] cursor-pointer"
            title="Close chat"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Team + 4-Admin Quick Switcher Strip */}
      <div className="px-3 py-2 border-b border-[#E5E2DC] dark:border-[#2E312E] flex items-center gap-1.5 overflow-x-auto bg-white dark:bg-[#191B19]">
        <button
          type="button"
          onClick={() => void handleSelectTeam()}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
            activeConversationId === TEAM_CONVERSATION_ID
              ? 'bg-[#982D35] text-white'
              : 'bg-[#F3F1EC] dark:bg-[#222522] text-[#555] dark:text-[#B5B9B5] hover:text-[#191919] dark:hover:text-[#F5F5F2]'
          }`}
        >
          <Users className="w-3 h-3" /> Team
        </button>

        {colleagues.map((col) => {
          const isOnline = col.status !== 'offline';
          const isSelected = !isTeamChannel && peerId === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => void handleSelectColleague(col.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                isSelected
                  ? 'bg-[#191919] dark:bg-[#F5F5F2] text-[#F5F5F2] dark:text-[#191919]'
                  : 'bg-[#F3F1EC] dark:bg-[#222522] text-[#555] dark:text-[#B5B9B5] hover:text-[#191919] dark:hover:text-[#F5F5F2]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isOnline ? 'bg-[#23865B]' : 'bg-[#A0A0A0]'
                }`}
              />
              <span>{col.name.split(' ')[0]}</span>
            </button>
          );
        })}
      </div>

      {/* Active Thread Subheader */}
      <div className="px-4 py-2 border-b border-[#E5E2DC] dark:border-[#2E312E] flex items-center justify-between gap-2 text-xs">
        {isTeamChannel ? (
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-3.5 h-3.5 text-[#982D35] shrink-0" />
            <span className="font-semibold truncate">
              {activeConv?.title || 'Neuvo Haus Team'}
            </span>
          </div>
        ) : peer ? (
          <div className="flex items-center gap-2 min-w-0">
            <Avatar
              src={peer.avatarUrl}
              alt={peer.name}
              initials={peer.initials}
              color={peer.avatarColor}
              status={peer.status}
              size="xs"
            />
            <span className="font-semibold truncate">{peer.name}</span>
          </div>
        ) : (
          <span className="text-[#777C78]">Select a channel</span>
        )}
        <span className="text-[11px] text-[#777C78] dark:text-[#9EA39E] shrink-0">
          {isTeamChannel
            ? `${employees.length} admins`
            : peer
            ? peer.status === 'offline'
              ? 'Offline'
              : 'Online'
            : ''}
        </span>
      </div>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#FAF8F4] dark:bg-[#141514]">
        {openingThread ? (
          <p className="text-xs text-[#777C78] text-center py-8">Connecting thread...</p>
        ) : displayMessages.length === 0 ? (
          <p className="text-xs text-[#777C78] dark:text-[#9EA39E] text-center py-10">
            {isTeamChannel
              ? 'Start chatting with Niloy, Kenil, Shivam, and Aatmaja live.'
              : `No messages with ${peer?.name ?? 'this colleague'} yet. Say hello.`}
          </p>
        ) : (
          displayMessages.map((m) => {
            const mine = m.senderId === currentUserId;
            const sender = employees.find((e) => e.id === m.senderId);
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                    mine
                      ? 'bg-[#982D35] text-white'
                      : 'bg-white dark:bg-[#1E201E] border border-[#E5E2DC] dark:border-[#2E312E] text-[#191919] dark:text-[#F5F5F2]'
                  }`}
                >
                  {isTeamChannel && !mine && (
                    <p className="text-[10px] font-semibold text-[#982D35] dark:text-[#F09BA1] mb-0.5">
                      {sender?.name ?? 'Admin'}
                    </p>
                  )}
                  <p className={m.isDeleted ? 'italic opacity-75' : 'break-words'}>{m.text}</p>
                  <p
                    className={`text-[10px] font-mono tabular-nums mt-1 ${
                      mine ? 'text-white/75' : 'text-[#777C78] dark:text-[#9EA39E]'
                    }`}
                  >
                    {formatTime(m.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="p-2.5 border-t border-[#E5E2DC] dark:border-[#2E312E] bg-white dark:bg-[#191B19] flex items-center gap-2"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={!activeConversationId || openingThread}
          placeholder={
            isTeamChannel
              ? 'Message Neuvo Haus Team...'
              : `Message ${peer?.name.split(' ')[0] ?? 'colleague'}...`
          }
          className="flex-1 text-xs px-3 py-2 rounded-lg border border-[#E5E2DC] dark:border-[#2E312E] bg-[#FAF8F4] dark:bg-[#141514] text-[#191919] dark:text-[#F5F5F2] focus:outline-none focus:border-[#982D35]"
        />
        <button
          type="submit"
          disabled={!activeConversationId || !draft.trim() || openingThread}
          className="p-2 rounded-lg bg-[#982D35] text-white hover:bg-[#7F242B] disabled:opacity-40 cursor-pointer shrink-0"
          aria-label="Send message"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
