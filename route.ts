import { NextRequest, NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { getAIProvider } from '@/lib/ai-providers';
import type { AIProviderName } from '@/types';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  const admin = createAdminClient();
  const { data: generation } = await admin
    .from('video_generations')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (!generation) return NextResponse.json({ message: 'Not found' }, { status: 404 });

  // Terminal states never change — return cached row without hitting the provider.
  if (['completed', 'failed', 'cancelled'].includes(generation.status)) {
    return NextResponse.json(generation);
  }

  if (!generation.provider_job_id) {
    return NextResponse.json(generation);
  }

  const provider = getAIProvider(generation.provider as AIProviderName);

  try {
    const result = await provider.getStatus(generation.provider_job_id);

    const updates: Record<string, unknown> = {
      status: result.status,
      progress: result.progress,
    };
    if (result.videoUrl) updates.video_url = result.videoUrl;
    if (result.thumbnailUrl) updates.thumbnail_url = result.thumbnailUrl;
    if (result.errorMessage) updates.error_message = result.errorMessage;
    if (result.status === 'completed') updates.completed_at = new Date().toISOString();

    const { data: updated } = await admin
      .from('video_generations')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (result.status === 'completed' || result.status === 'failed') {
      await admin.from('generation_logs').insert({
        generation_id: id,
        event: result.status,
        detail: result.errorMessage ?? null,
      });
    }

    return NextResponse.json(updated ?? generation);
  } catch (err) {
    return NextResponse.json(generation); // provider hiccup — client keeps polling
  }
}
