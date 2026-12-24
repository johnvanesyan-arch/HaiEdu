const redirectTo = "https://www.haiedu.am/account-access";

// Someone who opened an earlier invitation has a confirmed address, and Auth refuses to invite it again.
export const addressAlreadyConfirmed = (error) => error?.code === "email_exists";

export const emailLimitReached = (error) =>
  ["over_email_send_rate_limit", "over_request_rate_limit"].includes(error?.code);

export const sendStaffInvitation = (admin, email) => admin.auth.admin.inviteUserByEmail(email, { redirectTo });

// The same page sets the password and then accepts the invitation waiting for this account.
export const sendStaffPasswordLink = (admin, email) => admin.auth.resetPasswordForEmail(email, { redirectTo });
