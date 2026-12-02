import { smoke } from './core/index.js';
const app = document.getElementById('app');
if (app) app.textContent = smoke();
