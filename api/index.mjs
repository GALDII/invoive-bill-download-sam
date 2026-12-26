// Vercel runs the API as a function; everywhere else server/index.mjs starts it.
export { app as default } from '../server/app.mjs';
