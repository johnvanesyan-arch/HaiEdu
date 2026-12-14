import {uiText} from './interface-locale.mjs';
import {joinTextHy} from './join-copy.hy.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import {learnerAccess} from './learner-access.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const access=learnerAccess(supabase);
let version=0,joining=false,redirectTimer,actorId=null;
const joinBtn = document.getElementById("joinBtn");
const joinCode = document.getElementById("joinCode");
const message = document.getElementById("message");
const loginLink = document.getElementById("joinLoginLink");
const registerLink = document.getElementById("joinRegisterLink");

function updateAuthLinks() {
  const code = joinCode.value.trim().toUpperCase();
  const suffix = /^[A-Z0-9]{8}$/.test(code) ? `&code=${code}` : "";
  loginLink.href = `./account-access?next=join${suffix}`;
  registerLink.href = `./account-access?view=register&next=join${suffix}`;
}

function setMessage(text, bad = false) {
  message.textContent = text;
  message.style.color = bad ? "#8a3342" : "#356246";
}

const inviteCode = new URLSearchParams(window.location.search).get("code")?.trim().toUpperCase() ?? "";
if (/^[A-Z0-9]{8}$/.test(inviteCode)) {
  joinCode.value = inviteCode;
}
joinCode.addEventListener("input", updateAuthLinks);
updateAuthLinks();

function authState(session){
 actorId=session?.user?.id??null;joinBtn.disabled=!actorId||joining;
 document.getElementById('joinAuthLinks').classList.toggle('hidden',Boolean(actorId));
 if(!actorId)setMessage(uiText('join.signIn', undefined, joinTextHy));
}
access.subscribe(({reason,session})=>{
 if(!['SIGNED_OUT','SIGNED_IN','session','USER_UPDATED','TOKEN_REFRESHED','pagehide'].includes(reason))return;
 if(reason==='TOKEN_REFRESHED'&&actorId===session?.user?.id)return;
 ++version;clearTimeout(redirectTimer);redirectTimer=null;joining=false;setMessage('');authState(session);
});
const initialVersion=version;
const {data:sessionData}=await supabase.auth.getSession();
if(initialVersion===version){authState(sessionData.session);if(actorId&&inviteCode)setMessage(uiText('join.prefilled', undefined, joinTextHy));}

joinBtn.addEventListener("click", async () => {
  if(joining||!actorId)return;
  const code = joinCode.value.trim().toUpperCase();
  if (!code) return setMessage(uiText('join.required', undefined, joinTextHy), true);

  const joiningActor=actorId;
  const request=++version;joining=true;joinBtn.disabled = true;
  const valid=()=>request===version;
  setMessage(uiText('join.pending', undefined, joinTextHy));
  try {

  const {data:auth,error:authError}=await supabase.auth.getSession();
  if(!valid())return;
  if(authError||!auth?.session||!access.matchesSession(auth.session))return setMessage((rateLimitMessage(authError) ?? (uiText('join.sessionFailed', undefined, joinTextHy))),true);
  const { data, error } = await invokeRateAware(supabase,"join-class", { body: { joinCode: code } });
  if(!valid())return;
  if (error || !data?.joined || !data?.class?.id) {
    joinBtn.disabled = false;
    return setMessage((rateLimitMessage(error) ?? (uiText('join.unconfirmed', undefined, joinTextHy))), true);
  }

  // Double-check through the read endpoint used by the course gate. A learner
  // should never see a success message for a membership that the dashboard
  // cannot resolve immediately afterwards.
  access.invalidate("join");
  const {data:classData,error:classError,stale}=await access.read();
  if(!valid())return;
  if(stale)return setMessage(uiText('join.stale', undefined, joinTextHy),true);
  const classes = Array.isArray(classData?.classes) ? classData.classes : [];
  const verified = !classError && classes.some((klass) => String(klass.id) === String(data.class.id));
  if (!verified) {
    joinBtn.disabled = false;
    return setMessage(uiText('join.pendingMembership', undefined, joinTextHy), true);
  }

  joinCode.value = "";
  const courseName = data.course?.subjectNameHy && data.course?.gradeLabelHy
    ? `${data.course.subjectNameHy} · ${data.course.gradeLabelHy}`
    : uiText('join.course', undefined, joinTextHy);
  const hasLearningContext = Array.isArray(classData?.contexts) && classData.contexts.some(context => context.classId === data.class.id);
  const destination = hasLearningContext ? uiText('join.opening', {courseName}, joinTextHy) : '';
  setMessage((data.alreadyMember
    ? uiText('join.alreadyMember', {className: String(data.class.name)}, joinTextHy)
    : uiText('join.success', {className: String(data.class.name)}, joinTextHy)) + destination);

  // A class is only a navigation hint. Home resolves it against fresh authorized
  // contexts; no release or unit is inferred from the join receipt.
  const handoff = new URLSearchParams({joined:'1',joinedClass:String(data.class.id),joinedActor:joiningActor});
  redirectTimer=setTimeout(()=>{if(valid())window.location.replace("./index.html?"+handoff);},500);
  }catch(rateError){if(valid())setMessage((rateLimitMessage(rateError) ?? (uiText('join.checkList', undefined, joinTextHy))),true);}
  finally{if(valid()&&!redirectTimer){joining=false;joinBtn.disabled=!actorId;}}
});
