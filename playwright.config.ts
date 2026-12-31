import { defineConfig, devices } from '@playwright/test';

// E2E gegen dieselbe DB wie `pnpm dev`: das Dev-Projekt aus .env.development.local, sonst das lokale aus .env.development.
// Eigener Port, damit ein laufendes `pnpm dev` nicht stört.
const PORT = 5180;

export default defineConfig({
    testDir: 'e2e',
    timeout: 60_000,
    expect: { timeout: 10_000 },
    retries: process.env.CI ? 1 : 0,
    fullyParallel: true,
    workers: process.env.CI ? 4 : undefined,   // die Tests warten meist aufeinander, nicht auf die CPU
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure',
        ...devices['Pixel 7'],   // die App wird auf Handys gespielt
    },
    webServer: {
        command: `pnpm exec vite --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
    },
});
