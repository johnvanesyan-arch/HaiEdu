// Review candidates only. Supabase Auth owns delivery, links, recipients and settings.
// No role, school, account identifier or membership claim belongs in these messages.
import {terminologyHy as terms} from '../../../web/terminology.hy.mjs';
import {staticTextHy} from '../../../web/static-interface.hy.mjs';

const action = (subject, message, button) => Object.freeze({subject, message, button});
const notice = (subject, message) => Object.freeze({subject, message});

export const authMailHy = Object.freeze({
  confirmation: action(
    terms['account.confirmEmail'],
    'Գրանցումն ավարտելու համար հաստատեք ձեր էլ. հասցեն։',
    terms['account.confirmEmail'],
  ),
  invite: action(
    terms['account.invitation'],
    staticTextHy['html.account-access.span'],
    terms['account.setPassword'],
  ),
  magic_link: action(
    terms['account.signIn'],
    'Այս հղումով կարող եք մուտք գործել ձեր հաշիվ։',
    terms['account.signIn'],
  ),
  recovery: action(
    terms['account.recoverPassword'],
    'Հղումով սահմանեք նոր գաղտնաբառ։',
    terms['account.recoverPassword'],
  ),
  email_change: action(
    terms['account.changeEmail'],
    'Հաստատեք ձեր հաշվի էլ. հասցեի փոփոխությունը։',
    terms['account.confirmChange'],
  ),

  // Conditional security notifications. Preparing the text does not turn these on.
  password_changed_notification: notice(
    'Գաղտնաբառի փոփոխություն',
    'Ձեր հաշվի գաղտնաբառը փոխվել է։',
  ),
  email_changed_notification: notice(
    'Էլ. հասցեի փոփոխություն',
    'Ձեր հաշվի մուտքի էլ. հասցեն փոխվել է։',
  ),
  mfa_factor_enrolled_notification: notice(
    'Հաստատման նոր գործոն',
    'Ձեր հաշվին ավելացվել է մուտքի հաստատման նոր գործոն։',
  ),
  mfa_factor_unenrolled_notification: notice(
    'Հաստատման գործոնի հեռացում',
    'Ձեր հաշվից հեռացվել է մուտքի հաստատման գործոն։',
  ),
});

export const authMailFootersHy = Object.freeze({
  action: 'Եթե այս նամակին չէիք սպասում, մի՛ բացեք հղումը։',
  notice: 'Եթե այս փոփոխությունը դուք չեք կատարել, անմիջապես կապվեք ձեր ադմինիստրատորի հետ։',
});
