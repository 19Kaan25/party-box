// Läuft vor jeder Testdatei (vite.config.js → test.setupFiles).
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Ohne globale Test-APIs räumt Testing Library nicht selbst auf.
afterEach(() => cleanup());

// jsdom kennt kein Scrollen.
Element.prototype.scrollIntoView = () => {};
