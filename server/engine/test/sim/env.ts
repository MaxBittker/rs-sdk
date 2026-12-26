// Settings for Sim.ts. Imported first, because Environment reads process.env once when it loads.
const defaults: Record<string, string> = {
    GE_ENABLED: 'false',
    GE_DATABASE: ':memory:', // else a player of the same name in this tree's own database would replace the test's
    LOGIN_SERVER: 'false',
    FRIEND_SERVER: 'false',
    LOGGER_SERVER: 'false',
    BUILD_LIVE_RELOAD: 'false',
    NODE_RANDOM_EVENTS: 'false',
    NODE_XPRATE: '1',
    NODE_DEBUG: 'true' // "No trigger for ..." tells you what has no script
};
for (const [key, value] of Object.entries(defaults)) process.env[key] ??= value;
