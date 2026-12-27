// The same classes and tokens: they live in the light entry point, for the initial bundle of a site
export {
  FMC_LOGIN_FIELD,
  FMC_PASSWORD_CHANGE_REQUIRED,
  FmcAuthApi,
  type FmcAuthConfig,
  fmcMustChangePassword,
  type FmcLoginAnswer,
  type FmcLoginCredentials,
  type FmcLoginField,
  type FmcLoginName,
  type FmcServerPasswordRule,
  isFmcCsrfFailure,
  isFmcPasswordChangeRequired,
} from '@fmc/ui/auth-session';
export * from './forced-password-change';
export * from './login-field';
export * from './password-checklist';
export { fmcPasswordRequirements } from './password-requirements';
export {
  fmcPasswordRules,
  type FmcPasswordRule,
  type FmcPasswordRulesOptions,
} from './password-rules';
export { FMC_AUTH_TEXTS, FMC_AUTH_TEXTS_EN, type FmcAuthTexts } from '@fmc/ui/texts';
