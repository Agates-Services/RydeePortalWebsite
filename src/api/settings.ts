import { queryOptions } from '@tanstack/react-query';
import type { AdminFares, AdminSettings } from './admin-types';
import { settingsBody, toFares, toSettings } from './adapters';
import { adminRequest } from './client';
import type { AppSettings, Fares } from './types';

export type SettingsPatch = Partial<Omit<AppSettings, 'version' | 'riderAcceptMax'>>;
export type FaresInput = Omit<Fares, 'version' | 'feePct'>;

export const settingsKeys = { all: ['settings'] as const, fares: ['settings', 'fares'] as const };

export const settingsApi = {
  get: async (signal?: AbortSignal) => toSettings(await adminRequest<AdminSettings>('/settings', { signal })),
  update: async (version: number, patch: SettingsPatch) =>
    toSettings(
      await adminRequest<AdminSettings>('/settings', { method: 'PATCH', body: { version, ...settingsBody(patch) } }),
    ),
  fares: async (signal?: AbortSignal) => toFares(await adminRequest<AdminFares>('/fares', { signal })),
  saveFares: async (version: number, f: FaresInput) =>
    toFares(
      await adminRequest<AdminFares>('/fares', {
        method: 'PUT',
        body: { version, baseFare: f.baseFarePkr, perKm: f.perKmPkr, minFare: f.minFarePkr },
      }),
    ),
};

export const settingsQuery = () =>
  queryOptions({ queryKey: settingsKeys.all, queryFn: ({ signal }) => settingsApi.get(signal) });

export const faresQuery = () =>
  queryOptions({ queryKey: settingsKeys.fares, queryFn: ({ signal }) => settingsApi.fares(signal) });

// Mirrors rydee-backend src/shared/rides/fare.js: round half up to whole rupees, then the minimum.
export const fareFor = (f: FaresInput, km: number) =>
  Math.max(f.minFarePkr, Math.floor(f.baseFarePkr + f.perKmPkr * km + 0.5 + Number.EPSILON));
