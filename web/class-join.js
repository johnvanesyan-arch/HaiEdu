import {uiText} from './interface-locale.mjs';
import {joinTextHy} from './join-copy.hy.mjs';
import {escapeHtml} from './text-safety.mjs';
import {invokeRateAware,rateLimitMessage} from './rate-budget-feedback.mjs';
import { createClient } from "./supabase-browser.bundle.mjs";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = window.__haieduSupabaseClient ||= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let mounted = false;

function mount() {
  if (mounted) return;
  const dashboard = document.getElementById("dashboardContent");
  if (!dashboard) return;
  mounted = true;
  const card = document.createElement("section");
  card.className = "card";
  card.style.marginTop = "20px";
  card.innerHTML = `
    <span class="mode-kicker">${escapeHtml(uiText('join.card.kicker', undefined, joinTextHy))}</span>
    <h3>${escapeHtml(uiText('join.card.heading', undefined, joinTextHy))}</h3>
    <p class="subtle">${escapeHtml(uiText('join.card.hint', undefined, joinTextHy))}</p>
    <div class="row">
      <input id="joinClassCode" maxlength="8" autocomplete="off" placeholder="${escapeHtml(uiText('join.card.placeholder', undefined, joinTextHy))}" style="text-transform:uppercase;max-width:260px" />
      <button id="joinClassBtn" type="button">${escapeHtml(uiText('join.card.submit', undefined, joinTextHy))}</button>
    </div>
    <p id="joinClassMessage" class="message"></p>`;
  dashboard.appendChild(card);

  const button = document.getElementById("joinClassBtn");
  button.addEventListener("click", async () => {
    const input = document.getElementById("joinClassCode");
    const message = document.getElementById("joinClassMessage");
    const joinCode = input.value.trim().toUpperCase();
    if (!joinCode) {
      message.textContent = uiText('join.requiredLegacy', undefined, joinTextHy);
      message.style.color = "#8a3342";
      return;
    }
    button.disabled = true;
    message.textContent = uiText('join.pending', undefined, joinTextHy);
    message.style.color = "#64748b";
    const { data, error } = await invokeRateAware(supabase,"join-class", { body: { joinCode } });
    button.disabled = false;
    if (error) {
      message.textContent = (rateLimitMessage(error) ?? (uiText('join.failedLegacy', undefined, joinTextHy)));
      message.style.color = "#8a3342";
      return;
    }
    input.value = "";
    message.textContent = data.alreadyMember
      ? uiText('join.alreadyMember', {className: String(data.class.name)}, joinTextHy)
      : uiText('join.success', {className: String(data.class.name)}, joinTextHy);
    message.style.color = "#356246";
  });
}

const observer = new MutationObserver(() => {
  const dashboard = document.getElementById("dashboardContent");
  if (dashboard && !dashboard.classList.contains("hidden")) mount();
});
const dashboard = document.getElementById("dashboardContent");
if (dashboard) observer.observe(dashboard, { attributes: true, attributeFilter: ["class"] });
mount();
