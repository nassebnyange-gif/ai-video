import { create } from 'zustand';
import type { GenerationRequest, GenerationStatus, VideoGeneration } from '@/types';

interface GenerationState {
  activeGenerationId: string | null;
  status: GenerationStatus | null;
  progress: number;
  estimatedSecondsRemaining: number | null;
  lastResult: VideoGeneration | null;
  formState: Partial<GenerationRequest>;

  setFormState: (patch: Partial<GenerationRequest>) => void;
  startGeneration: (id: string) => void;
  updateProgress: (progress: number, secondsRemaining: number | null, status: GenerationStatus) => void;
  completeGeneration: (result: VideoGeneration) => void;
  reset: () => void;
}

export const useGenerationStore = create<GenerationState>((set) => ({
  activeGenerationId: null,
  status: null,
  progress: 0,
  estimatedSecondsRemaining: null,
  lastResult: null,
  formState: {
    style: 'cinematic',
    aspectRatio: '16:9',
    duration: 8,
    resolution: '1080p',
  },

  setFormState: (patch) => set((s) => ({ formState: { ...s.formState, ...patch } })),

  startGeneration: (id) =>
    set({ activeGenerationId: id, status: 'queued', progress: 0, estimatedSecondsRemaining: null, lastResult: null }),

  updateProgress: (progress, estimatedSecondsRemaining, status) =>
    set({ progress, estimatedSecondsRemaining, status }),

  completeGeneration: (result) =>
    set({ status: result.status, progress: 100, lastResult: result }),

  reset: () =>
    set({ activeGenerationId: null, status: null, progress: 0, estimatedSecondsRemaining: null, lastResult: null }),
}));
