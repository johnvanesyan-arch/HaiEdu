import {uiText} from './interface-locale.mjs';
import {accessTextHy} from './access-copy.hy.mjs';
import {errorTextHy,ownErrorLabel} from './interface-errors.hy.mjs';
export const MIN_PASSWORD_CHARACTERS = 6;
export const PASSWORD_HINT_HY = uiText('access.password.hint', undefined, accessTextHy);

export function newPasswordProblem(password, confirmation) {
  if (typeof password !== "string" || [...password].length < MIN_PASSWORD_CHARACTERS) {
    return uiText('access.password.tooShort', undefined, accessTextHy);
  }
  if (password !== confirmation) return uiText('access.password.mismatch', undefined, accessTextHy);
  return "";
}

const fallback = {
  mfa: errorTextHy.operationRetry,
  mfa_verify: errorTextHy.mfaVerifyFailed,
  login: errorTextHy.authLoginFailed,
  register: errorTextHy.authRegisterFailed,
  reset: errorTextHy.authResetFailed,
  password: errorTextHy.authPasswordFailed,
  email: errorTextHy.authEmailFailed,
  invitation: errorTextHy.authInvitationFailed,
};

export function authErrorMessage(error, action = "login") {
  // The shared account controller uses this sentinel to discard an old actor's reply.
  if (error?.message === "account_session_changed") return "account_session_changed";
  const code = typeof error?.code === "string" ? error.code : "";
  if (code === "over_email_send_rate_limit") {
    return uiText('access.feedback.emailRateLimit', undefined, accessTextHy);
  }
  if (code === "over_request_rate_limit" || error?.status === 429) {
    return uiText('access.feedback.rateLimit', undefined, accessTextHy);
  }
  if (code === "request_timeout" || error?.status === 504) {
    return uiText('access.feedback.timeout', undefined, accessTextHy);
  }
  if (["captcha_failed", "captcha_required", "captcha_expired"].includes(code)) {
    return uiText('access.challenge.requiredRetry', undefined, accessTextHy);
  }
  if (code === "captcha_unavailable") {
    return uiText('access.challenge.unavailable', undefined, accessTextHy);
  }
  if (code === "weak_password") {
    return uiText('access.password.weak', undefined, accessTextHy);
  }
  if (code === "same_password") {
    return uiText('access.password.same', undefined, accessTextHy);
  }
  if (["reauthentication_needed", "reauthentication_not_valid"].includes(code)) {
    return uiText('access.password.reauthenticate', undefined, accessTextHy);
  }
  if (error?.name === "AuthRetryableFetchError" || error?.name === "AbortError" ||
      error?.name === "TypeError" && /fetch|network/i.test(error.message || "")) {
    return uiText('access.feedback.network', undefined, accessTextHy);
  }
  // Provider messages may be English or contain account data. Keep fallbacks local.
  return ownErrorLabel(fallback, action) ?? fallback.login;
}
