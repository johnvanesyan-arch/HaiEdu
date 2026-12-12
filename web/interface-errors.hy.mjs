// First shared Armenian error-feedback catalogue. These are unchanged strings
// reused from existing interfaces; human language acceptance is still deferred.
export const errorTextHy = Object.freeze({
  operationFailed: 'Գործողությունը չհաջողվեց։',
  operationRetry: 'Գործողությունը չհաջողվեց։ Ստուգեք տվյալները և կրկին փորձեք։',
  reviewHistoryLoadFailed: 'Չհաջողվեց բեռնել հարցի ստուգման պատմությունը։',
  pilotEvidenceLoadFailed: 'Չհաջողվեց բեռնել փորձնական տվյալները։',
  contentUnavailable: 'Այս բաժինը հասանելի չէ այս հաշվին կամ տվյալները ժամանակավորապես չեն բեռնվում։',
  contentRefreshFailed: 'Չհաջողվեց թարմացնել հարցերի և QA-ի տվյալները։ Սեղմեք «Թարմացնել»․ կրկին QA գործարկելու կարիք չկա, եթե հարցը չեք փոխել։',
  remediationStartFailed: 'Չհաջողվեց սկսել վարժանքը։',
  mfaVerifyFailed: 'Կոդը չի հաստատվել։ Փորձեք նորից։',
  authLoginFailed: 'Մուտքը չհաջողվեց։ Ստուգեք հասցեն և գաղտնաբառը։',
  authRegisterFailed: 'Հաշիվը չստեղծվեց։ Ստուգեք հասցեն և փորձեք կրկին։',
  authResetFailed: 'Հղումը չուղարկվեց։ Փորձեք կրկին։',
  authPasswordFailed: 'Գաղտնաբառը չպահպանվեց։ Փորձեք կրկին։',
  authEmailFailed: 'Հաստատման նամակը չուղարկվեց։ Փորձեք կրկին։',
  authInvitationFailed: 'Հրավերը չհաջողվեց ավարտել։ Փորձեք կրկին։',
});

// Backend codes select fixed copy. Never coerce a provider object or evaluate
// a dictionary getter, inherited property or function as a visible message.
export function ownErrorLabel(labels, code) {
  if (!labels || typeof labels !== 'object' || Array.isArray(labels) || typeof code !== 'string') return undefined;
  const entry = Object.getOwnPropertyDescriptor(labels, code);
  return entry && Object.hasOwn(entry, 'value') && typeof entry.value === 'string' ? entry.value : undefined;
}

export function mappedErrorLabel(labels, values, fallback=errorTextHy.operationFailed) {
  const candidates = (Array.isArray(values) ? values : [values]).filter(value => typeof value === 'string');
  // Retain existing content adapters' wrapped-code matching. This only chooses
  // presentation; state/authorization/retry decisions keep their original codes.
  for (const code of Object.keys(labels ?? {})) {
    const label=ownErrorLabel(labels, code);
    if (label !== undefined && code && candidates.some(value => value.includes(code))) return label;
  }
  // A fallback must itself be known interface copy, never an arbitrary detail.
  if (Object.values(errorTextHy).includes(fallback)) return fallback;
  if (Object.keys(labels ?? {}).some(code => ownErrorLabel(labels,code) === fallback)) return fallback;
  return errorTextHy.operationFailed;
}
