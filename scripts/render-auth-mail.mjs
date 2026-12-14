// Offline, deterministic review packet. No credentials, admin API or mail transport.
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {authMailHy, authMailFootersHy} from '../supabase/proposals/auth-mail/messages.hy.mjs';
import {escapeHtml} from '../web/text-safety.mjs';

function plain(value) {
  // Braces in translated text must never introduce a new provider expression.
  if (typeof value !== 'string' || !value.trim() || /[{}\r\n]/u.test(value) || !/[Ա-ֆ]/u.test(value)) {
    throw new TypeError('invalid_auth_mail_copy');
  }
  return value;
}

export function renderAuthMail(kind) {
  if (!Object.hasOwn(authMailHy, kind)) throw new RangeError('unknown_auth_mail');
  const item = authMailHy[kind];
  const hasLink = Object.hasOwn(item, 'button');
  const subject = 'HaiEdu — ' + plain(item.subject);
  const html = [
    '<div lang="hy" dir="ltr" style="font-family:sans-serif;line-height:1.5;overflow-wrap:anywhere">',
    '  <h1 style="font-size:1.25em">' + escapeHtml(subject) + '</h1>',
    '  <p>' + escapeHtml(plain(item.message)) + '</p>',
    ...(hasLink ? ['  <p><a href="{{ .ConfirmationURL }}">' + escapeHtml(plain(item.button)) + '</a></p>'] : []),
    '  <p>' + escapeHtml(plain(authMailFootersHy[hasLink ? 'action' : 'notice'])) + '</p>',
    '</div>',
  ].join('\n');
  return {subject, html};
}

export function authMailReview() {
  const templates = Object.fromEntries(Object.keys(authMailHy).map(kind => [kind, renderAuthMail(kind)]));
  return {language: 'hy', review: 'pending', templates};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(authMailReview(), null, 2));
}
