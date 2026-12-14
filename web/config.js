import {uiText} from './interface-locale.mjs';
import {serviceFeedbackTextHy} from './service-feedback-copy.hy.mjs';
import {ownErrorLabel} from './interface-errors.hy.mjs';
export const SUPABASE_URL = "https://xzyjvwiiibuarpotppid.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_LGAvf2LEm55ZSvSUnLK_rQ_LqXvZ8Vi";

const AUTH_ERROR_MESSAGES_HY = {
  "email rate limit exceeded": uiText('serviceFeedback.config.AUTH_ERROR_MESSAGES_HY.001', undefined, serviceFeedbackTextHy)
};

function localizeAuthMessage(node) {
  const raw = node?.textContent?.trim();
  if (!raw) return;
  const localized = ownErrorLabel(AUTH_ERROR_MESSAGES_HY,raw.toLowerCase());
  if (localized && node.textContent !== localized) node.textContent = localized;
}

if (typeof document !== "undefined") {
  const observeAuthMessage = () => {
    const node = document.getElementById("authMessage");
    if (!node) return;
    localizeAuthMessage(node);
    new MutationObserver(() => localizeAuthMessage(node)).observe(node, {
      childList: true,
      characterData: true,
      subtree: true
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", observeAuthMessage, { once: true });
  } else {
    observeAuthMessage();
  }
}
