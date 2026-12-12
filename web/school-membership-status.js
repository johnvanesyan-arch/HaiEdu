import {uiText} from './interface-locale.mjs';
import {adminSharedTextHy} from './admin-shared-copy.hy.mjs';
const SCHOOL_MEMBERSHIP_STATES = Object.freeze({
  active: Object.freeze({ key: "active", label: uiText('admin.shared.membership.active',undefined,adminSharedTextHy) }),
  archived: Object.freeze({ key: "archived", label: uiText('admin.shared.membership.archived',undefined,adminSharedTextHy) }),
  ended: Object.freeze({ key: "ended", label: uiText('admin.shared.membership.ended',undefined,adminSharedTextHy) }),
});

export function schoolMembershipStatus(status) {
  if (status === "active") return SCHOOL_MEMBERSHIP_STATES.active;
  if (status === "archived") return SCHOOL_MEMBERSHIP_STATES.archived;
  return SCHOOL_MEMBERSHIP_STATES.ended;
}

export function schoolMembershipLabel(status) {
  return schoolMembershipStatus(status).label;
}
