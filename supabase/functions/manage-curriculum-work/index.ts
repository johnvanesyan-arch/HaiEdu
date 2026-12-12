import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { hasActiveLiveSession } from '../_shared/auth.ts';
import { createCurriculumWorkHandler } from '../_shared/curriculum-work-handler.mjs';

Deno.serve(createCurriculumWorkHandler({
  createAdmin: (url: string, key: string) => createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
  hasActiveLiveSession,
  rateBudgetRoute: 'manage-curriculum-work',
  env: { url: Deno.env.get('SUPABASE_URL'), key: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') },
}));
