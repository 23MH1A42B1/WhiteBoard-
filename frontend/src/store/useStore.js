import { create } from 'zustand';

export const useStore = create((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  activeTool: 'pen', 
  setActiveTool: (activeTool) => set({ activeTool }),
}));
