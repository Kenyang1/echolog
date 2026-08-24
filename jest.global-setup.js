// Runs in the primary jest process BEFORE any worker spawns, so the TZ lands
// in every worker's environment at Node startup. Assigning process.env.TZ
// inside a worker (jest.setup.js) is not reliable on Linux — CI proved it:
// the dates.test.ts canary caught the suite running in UTC. Both layers stay;
// the canary remains the arbiter.
module.exports = () => {
  process.env.TZ = 'America/Santiago';
};
