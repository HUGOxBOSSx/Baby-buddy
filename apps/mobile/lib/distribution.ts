export type DistributionChannel = 'playstore' | 'github';

export const DISTRIBUTION_CHANNEL: DistributionChannel =
  process.env.EXPO_PUBLIC_DISTRIBUTION_CHANNEL === 'playstore'
    ? 'playstore'
    : 'github';

export const IS_PLAY_STORE_BUILD = DISTRIBUTION_CHANNEL === 'playstore';

export const IS_LAUNCH_FREE_ALL = IS_PLAY_STORE_BUILD
  ? process.env.EXPO_PUBLIC_LAUNCH_FREE_ALL !== 'false'
  : process.env.EXPO_PUBLIC_LAUNCH_FREE_ALL === 'true';

export const ALLOW_APK_SELF_UPDATE = !IS_PLAY_STORE_BUILD;

export const SHOW_MONETIZATION_UI = !IS_LAUNCH_FREE_ALL;

export const SHOW_SIMULATED_ADS_UI =
  !IS_PLAY_STORE_BUILD && !IS_LAUNCH_FREE_ALL;

export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=mx.babybuddy.app';
