import { app } from './app.mjs';

const port = Number(process.env.API_PORT || (process.env.NODE_ENV === 'production' && process.env.PORT)) || 4000;
app.listen(port, (error) => {
  if (error) throw error;
  console.log(`Invoice API running on port ${port}`);
});
