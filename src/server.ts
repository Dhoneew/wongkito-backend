import app from './app.js';

// Entry point (npm run dev / npm start): only starts the HTTP server. The app is built in app.ts.
const PORT = Number(process.env.PORT || 4000);

app.listen(PORT, () => {
  console.log(`Backend berjalan di http://localhost:${PORT}`);
});
