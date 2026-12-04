import { defineConfig } from 'vitest/config';
// Ab Node 22 gibt es ein eigenes localStorage, das (ab Node 25 eingeschaltet) das von jsdom verdeckt.
const ohneNodeWebstorage = Number(process.versions.node.split('.')[0]) >= 22 ? ['--no-experimental-webstorage'] : [];
export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    environment: 'node',
    env: { TZ: 'Europe/Berlin' },
    poolOptions: { forks: { execArgv: ohneNodeWebstorage }, threads: { execArgv: ohneNodeWebstorage } },
  },
});
