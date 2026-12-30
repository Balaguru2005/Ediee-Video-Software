import base from './playwright.config';

// Real models are CPU-heavy, so these run one at a time. Test processes inherit this variable.
process.env.AI = '1';
export default { ...base, testMatch: 'ai.spec.ts', workers: 1, outputDir: 'test-results-ai' };
