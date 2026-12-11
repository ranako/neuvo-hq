import { create } from 'zustand';

interface ChatDrawerState {
  isOpen: boolean;
  activeConversationId: string | null;
  pendingDirectUserId: string | null;
  openDrawer: (conversationId?: string | null) => void;
  openDirectChat: (otherUserId: string) => void;
  setActiveConversationId: (conversationId: string | null) => void;
  clearPendingDirectUser: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
}

export const useChatDrawerStore = create<ChatDrawerState>((set) => ({
  isOpen: false,
  activeConversationId: null,
  pendingDirectUserId: null,

  openDrawer: (conversationId) =>
    set((s) => ({
      isOpen: true,
      activeConversationId:
        conversationId !== undefined ? conversationId : s.activeConversationId,
    })),

  openDirectChat: (otherUserId) =>
    set({
      isOpen: true,
      pendingDirectUserId: otherUserId,
    }),

  setActiveConversationId: (conversationId) =>
    set({ activeConversationId: conversationId }),

  clearPendingDirectUser: () => set({ pendingDirectUserId: null }),

  closeDrawer: () => set({ isOpen: false }),

  toggleDrawer: () => set((s) => ({ isOpen: !s.isOpen })),
}));
