import {uiText} from './interface-locale.mjs';
import {learnerWorkspaceTextHy} from './learner-workspace-copy.hy.mjs';
const promptEl = document.getElementById("prompt");
const nextBtn = document.getElementById("nextBtn");

let loadingTimer = null;

function armWatchdog() {
  if (!promptEl || !nextBtn) return;
  if (loadingTimer) clearTimeout(loadingTimer);
  loadingTimer = null;

  if (promptEl.textContent.trim() !== uiText("learn.workspace.session-watchdog.armWatchdog.527",undefined,learnerWorkspaceTextHy)) return;

  loadingTimer = setTimeout(() => {
    if (promptEl.textContent.trim() !== uiText("learn.workspace.session-watchdog.armWatchdog.528",undefined,learnerWorkspaceTextHy)) return;
    promptEl.textContent = uiText("learn.workspace.session-watchdog.armWatchdog.529",undefined,learnerWorkspaceTextHy);
    nextBtn.disabled = false;
    nextBtn.textContent = uiText("learn.workspace.session-watchdog.armWatchdog.530",undefined,learnerWorkspaceTextHy);
    nextBtn.dataset.action = "next";
  }, 12000);
}

const observer = new MutationObserver(armWatchdog);
observer.observe(promptEl, { childList: true, characterData: true, subtree: true });
armWatchdog();
