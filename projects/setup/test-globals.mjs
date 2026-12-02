// Vitest globalSetup: runs once in the main process before any spec file.
export const setup = () => {
  process.env.TZ = 'UTC';
};
