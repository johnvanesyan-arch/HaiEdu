import {createClient} from 'npm:@supabase/supabase-js@2.118.0';
import {readSummaryWithRetry} from '../_shared/client-failure-summary.mjs';
import {createBuildRegistrationHandler} from '../_shared/client-build-registration.mjs';
// Called by the monitoring job, not by a signed-in person. Deploy with
// verify_jwt=false only because the handler checks the dedicated capability.
// The only possible write is one page build number and its 30-day expiry.
Deno.serve(createBuildRegistrationHandler({
  mode:()=>Deno.env.get('HAIEDU_CLIENT_FAILURE_REPORTS_MODE')??'off',
  secret:()=>Deno.env.get('HAIEDU_CLIENT_FAILURE_SUMMARY_KEY')??'',
  // Registering the same build twice has the same result, so a second try is safe.
  register:(build:string)=>readSummaryWithRetry(async signal=>{
    const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{
      auth:{persistSession:false,autoRefreshToken:false},
      global:{fetch:(input:RequestInfo|URL,init?:RequestInit)=>fetch(input,{...init,signal,redirect:'error'})},
    });
    const {data,error}=await client.rpc('service_register_client_failure_build',{p_build:build});
    if(error)throw Error('registration_unavailable');return data;
  }),
}));
