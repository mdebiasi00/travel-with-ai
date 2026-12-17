import type { TravelConfig } from '../config.js';
import type { Logger } from '../lib/logger.js';
import type { FrankfurterProvider } from '../providers/frankfurter.js';
import type { PhotonProvider } from '../providers/photon.js';
import type { TransitousProvider } from '../providers/transitous.js';

export interface ToolDeps {
  logger: Logger;
  config: TravelConfig;
  now: () => Date;
  frankfurter: FrankfurterProvider;
  transitous: TransitousProvider;
  photon: PhotonProvider;
}

export const READ_ONLY_LOCAL = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export const READ_ONLY_REMOTE = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;
