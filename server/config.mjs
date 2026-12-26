// Everything that can be set, with its usual value. Set as environment variables; see README.md.
const E = process.env, n = (k, d, a, b) => { const v = E[k] === undefined || E[k] === '' ? d : Number(E[k]); if (!Number.isFinite(v) || v < a || v > b) { console.error(`${k} must be a number from ${a} to ${b}`); process.exit(1); } return v; }, yes = (k, d) => E[k] === undefined || E[k] === '' ? d : /^(1|yes|true|on)$/i.test(E[k]);
export const config = () => ({
  port: n('PORT', 8080, 0, 65535), host: E.HOST || '0.0.0.0', name: (E.SERVER_NAME || '').slice(0, 40), root: E.GAME_DIR || '',
  riders: n('MAX_RIDERS_PER_ROOM', 8, 2, 32), rooms: n('MAX_ROOMS', 12, 1, 1000), total: n('MAX_RIDERS', 48, 2, 2000), memory: n('MAX_MEMORY_MB', 400, 80, 64000), // riders in all rooms together
  origins: (E.ALLOWED_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean), // pages from elsewhere that may connect. The server's own page always may
  noOrigin: yes('ALLOW_NO_ORIGIN', false), // programs that are not browsers, such as the tests
  proxy: yes('TRUST_PROXY', false), // believe X-Forwarded-For, but only when the connection itself comes from this machine or a private network
  perAddress: n('MAX_PER_ADDRESS', 12, 1, 1000), perHome: n('MAX_ROOMS_PER_ADDRESS', 3, 1, 1000), // riders from one address at the same time, and rooms opened from there: a whole household has one
  world: n('MAX_WORLD_KB', 256, 8, 4096) * 1024, digs: n('MAX_DIGS', 300, 0, 5000), // a mountain somebody built, and what is shovelled while you ride
  idle: n('IDLE_MINUTES', 30, 1, 1440), away: n('KEEP_PLACE_SECONDS', 45, 1, 600), // riders who do nothing, and riders whose line broke
  rate: n('RATE_FACTOR', 1, .1, 1000), quiet: yes('QUIET', false),
});
