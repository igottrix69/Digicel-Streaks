"use client";

import { create } from "zustand";
import type { SectionId } from "@/lib/sections";

interface UiState {
  active: SectionId;
  sidebarOpen: boolean; // mobile drawer
  unlocked: boolean;
  setActive: (id: SectionId) => void;
  toggleSidebar: () => void;
  setSidebar: (open: boolean) => void;
  unlock: () => void;
  lock: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  active: "overview",
  sidebarOpen: false,
  unlocked: false,
  setActive: (id) => set({ active: id, sidebarOpen: false }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebar: (open) => set({ sidebarOpen: open }),
  unlock: () => set({ unlocked: true }),
  lock: () => set({ unlocked: false, active: "overview", sidebarOpen: false }),
}));
