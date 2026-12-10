const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Serve public static assets only (avoid exposing server/config/dotfiles)
const noCacheStatic = {
  setHeaders: (res) => {
    res.setHeader('Cache-Control', 'no-cache');
  }
};
app.use('/js', express.static(path.join(__dirname, 'js'), noCacheStatic));
app.use('/icons', express.static(path.join(__dirname, 'icons'), noCacheStatic));
app.use('/vendor', express.static(path.join(__dirname, 'vendor'), noCacheStatic));

app.get('/manifest.json', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'manifest.json'));
});

app.get('/sw.js', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'sw.js'));
});

app.get(['/', '/index.html'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Otimiza Férias dev server running at http://${HOST}:${PORT}`);
});
