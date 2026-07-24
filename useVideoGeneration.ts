'use client';

import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useGenerationStore } from '@/store/generation-store';
import type { GenerationRequest, VideoGeneration } from '@/types';

const POLL_INTERVAL_MS = 2000;

export function useVideoGeneration() {
  const store = useGenerationStore();
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  const poll = useCallback(
    (generationId: string) => {
      stopPolling();
      pollTimer.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/generate/${generationId}/status`);
          if (!res.ok) throw new Error('Status check failed');
          const data: VideoGeneration = await res.json();

          store.updateProgress(data.progress, null, data.status);

          if (data.status === 'completed' || data.status === 'failed' || data.status === 'cancelled') {
            stopPolling();
            store.completeGeneration(data);
            if (data.status === 'completed') toast.success('Your video is ready.');
            if (data.status === 'failed') toast.error(data.error_message ?? 'Generation failed.');
          }
        } catch {
          // transient network hiccup — keep polling, next tick may succeed
        }
      }, POLL_INTERVAL_MS);
    },
    [store, stopPolling]
  );

  const generate = useCallback(
    async (request: GenerationRequest) => {
      try {
        const res = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        });

        if (res.status === 429) {
          toast.error('Daily video limit reached. Upgrade to Pro for unlimited generations.');
          return;
        }

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          toast.error(err.message ?? 'Could not start generation.');
          return;
        }

        const data: VideoGeneration = await res.json();
        store.startGeneration(data.id);
        poll(data.id);
      } catch {
        toast.error('Network error — please try again.');
      }
    },
    [poll, store]
  );

  const cancel = useCallback(async () => {
    if (!store.activeGenerationId) return;
    stopPolling();
    await fetch(`/api/generate/${store.activeGenerationId}/cancel`, { method: 'POST' }).catch(() => null);
    store.reset();
    toast.info('Generation cancelled.');
  }, [store, stopPolling]);

  useEffect(() => stopPolling, [stopPolling]);

  return { generate, cancel, ...store };
}
