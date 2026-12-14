import {uiText} from './interface-locale.mjs';
import {dashboardTextHy} from './dashboard-copy.hy.mjs';
import {createClient} from './supabase-browser.bundle.mjs';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js';
import {mountResourceLibrary} from './supplementary-resources.mjs';
const client=window.__haieduSupabaseClient ||= createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
mountResourceLibrary({root:document.getElementById('resourceRoot'),client,staff:document.body.dataset.resourceStaff==='true',onRole:role=>{
 const back=document.getElementById('resourceStaffBack');if(back){back.href=role==='teacher'?'./teacher.html':'./content.html';back.textContent=role==='teacher'?uiText('dashboard.materials-page.view.001', undefined, dashboardTextHy):uiText('dashboard.materials-page.view.002', undefined, dashboardTextHy);}
}});
