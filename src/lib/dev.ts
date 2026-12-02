// Dev-only test mode: DEV_SKIP_REGISTRATION=true in .env.local gives every browser a test pass for all nights,
// so the game, merch and song requests can be tried without going through OTP. Never active in production builds.
/** Optional GP number to use as the test player (DEV_TEST_GP), instead of a random one. */
export const devTestGp = () => process.env.DEV_TEST_GP || '';

export const devSkipRegistration = () => process.env.NODE_ENV !== 'production' && process.env.DEV_SKIP_REGISTRATION === 'true';
