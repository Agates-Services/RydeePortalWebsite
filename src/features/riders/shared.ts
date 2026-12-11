import type { DocumentType } from '@/api/types';

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

export const DOC_LABEL: Record<DocumentType, string> = {
  cnic_front: 'CNIC (ID card)',
  cnic_back: 'CNIC (back)',
  driving_license: 'Driving licence',
  bike_registration: 'E-bike registration',
  profile_photo: 'Profile photo',
  utility_bill: 'Utility bill',
  other: 'Other document',
};

export const DOC_SHORT: Record<DocumentType, string> = {
  cnic_front: 'CNIC',
  cnic_back: 'CNIC (back)',
  driving_license: 'Licence',
  bike_registration: 'Registration',
  profile_photo: 'Photo',
  utility_bill: 'Utility bill',
  other: 'Other',
};

export const REQUIRED_DOCS: DocumentType[] = [
  'cnic_front',
  'driving_license',
  'bike_registration',
  'profile_photo',
  'utility_bill',
];

export const EXTRA_DOCS: DocumentType[] = ['cnic_back'];

export const NOW_STATE: Record<string, string> = {
  idle: 'waiting',
  dispatching: 'in_progress',
  arriving: 'arrived',
};
