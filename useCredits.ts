'use client';

import { useEffect, useState } from 'react';

interface CreditsInfo {
  plan: 'free' | 'pro' | 'business';
  remaining: number | null; // null = unlimited
  limit: number | null;
}

export function useCredits() {
  const [credits, setCredits] = useState<CreditsInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/credits');
      if (res.ok) setCredits(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  return { credits, loading, refresh };
}
