import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { hasActiveLiveSession } from '../_shared/auth.ts';
import { createStudentHistoryHandler } from '../_shared/student-history-handler.mjs';

Deno.serve(createStudentHistoryHandler({
  createAdmin: (url: string, key: string) => createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
  hasActiveLiveSession,
  rateBudgetRoute: 'get-student-history',
  env: { url: Deno.env.get('SUPABASE_URL'), key: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') },
}));
