import { isApiError } from '@/api/client';
import { errMsg } from '@/features/riders/shared';

// rydee-backend admin-auth error codes (authErrors.js) in words staff can act on.
const CODE_TEXT: Record<string, string> = {
  PHONE_EXISTS: 'Someone already uses this phone number.',
  WEAK_PASSWORD: 'That password is too short.',
  ROLE_NOT_FOUND: 'That role no longer exists.',
  CANNOT_CHANGE_OWN_ROLE: 'You cannot change your own role. Ask another admin.',
  CANNOT_MODIFY_SELF: 'You cannot do this to your own account.',
  LAST_ADMIN: 'There must always be one admin who can sign in.',
  ROLE_LOCKED: 'Built-in roles cannot be changed.',
  ROLE_NAME_EXISTS: 'A role with this name already exists.',
  ROLE_IN_USE: 'Move everyone to another role first.',
  UNKNOWN_AREA: 'The server does not know that area.',
  VERSION_CONFLICT: 'Someone else changed this. Reload and try again.',
  VALIDATION_ERROR: 'Check the details and try again.',
};

export const staffErr = (e: unknown) => (isApiError(e) ? CODE_TEXT[e.code] : undefined) ?? errMsg(e);

export const ROLE_TONE: Record<string, string> = {
  admin: 'purple',
  operator: 'blue',
  support: 'green',
  finance: 'orange',
};

export const STATUS_TONE: Record<string, string> = { active: 'green', invited: 'orange', disabled: '' };
