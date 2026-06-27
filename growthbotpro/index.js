require('dotenv').config();
const express = require('express');
const path = require('path');
const { router, sessionMiddleware } = require('./src/routes');
const { startBot } = require('./src/bot');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(sessionMiddleware);
app.use(express.static(path.join(__dirname, 'public/shared')));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/', router);

app.listen(PORT, () => {
  console.log(`🌐 GrowthBot Pro running on port ${PORT}`);
});

startBot().catch(err => {
  console.error('❌ Bot failed to start:', err.message);
  process.exit(1);
});
