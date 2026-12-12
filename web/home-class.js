import {rateLimitMessage} from './rate-budget-feedback.mjs';
import {learnerAccess} from './learner-access.mjs';
import {uiText} from './interface-locale.mjs';
import {escapeHtml as esc} from './text-safety.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const dashboard = document.getElementById("dashboardContent");
const access=learnerAccess(supabase);
let loading=false,version=0,timer;
function schedule(){clearTimeout(timer);timer=setTimeout(refreshClasses,0);}

function ensureCard() {
  let card = document.getElementById("homeClassCard");
  if (card || !dashboard) return card;

  card = document.createElement("section");
  card.id = "homeClassCard";
  card.className = "card home-class-card";
  card.setAttribute("aria-labelledby", "homeClassTitle");
  card.innerHTML = `
    <div class="home-class-copy">
      <span class="mode-kicker">${esc(uiText('home.class.kicker'))}</span>
      <h3 id="homeClassTitle">${esc(uiText('home.class.title'))}</h3>
      <p id="homeClassText" class="subtle">${esc(uiText('home.class.loading'))}</p>
      <div id="homeClassList" class="home-class-list hidden" aria-label="${esc(uiText('home.class.listAria'))}"></div>
    </div>
    <a id="homeClassAction" class="button-link secondary" href="./join.html">${esc(uiText('home.class.join'))}</a>`;

  const browserCard = dashboard.querySelector(".home-browser-card");
  if (browserCard) dashboard.insertBefore(card, browserCard);
  else dashboard.appendChild(card);
  return card;
}

function renderClasses(classes) {
  ensureCard();
  const title = document.getElementById("homeClassTitle");
  const text = document.getElementById("homeClassText");
  const list = document.getElementById("homeClassList");
  const action = document.getElementById("homeClassAction");
  if (!title || !text || !list || !action) return;

  list.innerHTML = "";
  if (!classes.length) {
    title.textContent = uiText('home.class.emptyTitle');
    text.textContent = uiText('home.class.emptyBody');
    list.classList.add("hidden");
    action.textContent = uiText('nav.student.joinByCode');
    action.href = "./join.html";
    return;
  }

  title.textContent = classes.length === 1 ? uiText('home.class.joinedSingle') : uiText('home.class.joinedMultiple', {count: classes.length});
  text.textContent = uiText('home.class.progressExplanation');
  list.classList.remove("hidden");

  for (const klass of classes) {
    const item = document.createElement("div");
    item.className = "home-class-item";
    const strong = document.createElement("strong");
    strong.textContent = klass.name;
    const meta = document.createElement("span");
    meta.className = "subtle small";
    meta.textContent = klass.academicYear || uiText('home.class.yearMissing');
    item.append(strong, meta);
    list.appendChild(item);
  }

  action.textContent = uiText('home.class.joinOtherByCode');
  action.href = "./join.html";
}

async function refreshClasses() {
  if (loading || !dashboard || dashboard.classList.contains("hidden")) return;
  loading = true;
  const request=++version;
  ensureCard();
  const {data,error,stale}=await access.read();
  if(stale||request!==version)return;
  loading = false;

  if(!dashboard||dashboard.classList.contains("hidden"))return;
  if (error) {
    const title = document.getElementById("homeClassTitle");
    const text = document.getElementById("homeClassText");
    if (title) title.textContent = uiText('home.class.title');
    if (text) text.textContent = (rateLimitMessage(error) ?? uiText('home.class.unavailable'));
    return;
  }

  renderClasses(Array.isArray(data?.classes) ? data.classes : []);
}

if (dashboard) {
  const observer = new MutationObserver(() => {
    if (!dashboard.classList.contains("hidden")) schedule();
  });
  observer.observe(dashboard, { attributes: true, attributeFilter: ["class"] });
}

access.subscribe(({reason})=>{clearTimeout(timer);++version;loading=false;document.getElementById('homeClassCard')?.remove();if(reason!=='pagehide')schedule();});
schedule();
