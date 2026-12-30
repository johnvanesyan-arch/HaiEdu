// What a person reads when an account-deletion request is rejected. The rejection window quotes the same reason.
// The address in web/privacy.html stands between "next" and "after", so "after" begins with the full stop.
const reasons = Object.freeze({
  not_verified: Object.freeze({
    reason: "Չկարողացանք հաստատել, որ հարցումն ուղարկել եք դուք։",
    next: "Դիմեք ձեր դպրոցին կամ գրեք մեզ՝",
    after: "։ Երբ հաստատենք, որ հաշիվը ձերն է, նորից ուղարկեք հարցումը։",
  }),
  legal_hold: Object.freeze({
    reason: "Օրենքով պահանջվում է, որ ձեր տվյալները դեռ պահպանվեն։",
    next: "Հարցերի դեպքում դիմեք ձեր դպրոցին կամ գրեք մեզ՝",
    after: "։",
  }),
  staff_offboarding_required: Object.freeze({
    reason: "Նախ պետք է ձեր դասարաններն ու նյութերը փոխանցել մեկ այլ աշխատակցի։",
    next: "Դիմեք ձեր դպրոցի ադմինիստրատորին կամ գրեք մեզ՝",
    after: "։",
  }),
});
// A code without its own sentence shows no reason, only whom to ask.
const unexplained = Object.freeze({ reason: "", next: reasons.legal_hold.next, after: "։" });

export function deletionRejection(code) {
  return Object.hasOwn(reasons, code ?? "") ? reasons[code] : unexplained;
}
