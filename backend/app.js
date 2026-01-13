const express = require('express');
const multer = require('multer');

const swaggerUi = require('swagger-ui-express');
const swaggerDocument = require('./swagger.json');

const helmet = require('helmet');
const path = require('path');
const cors = require('cors');

const cookieParser = require('cookie-parser');

const helpers = require('./helpers');

const coreAuthRouter = require('./routes/coreRoutes/coreAuth');
const coreApiRouter = require('./routes/coreRoutes/coreApi');
const coreDownloadRouter = require('./routes/coreRoutes/coreDownloadRouter');
const corePublicRouter = require('./routes/coreRoutes/corePublicRouter');
const { isValidAdminToken } = require('./controllers/coreControllers/authJwtController');

const errorHandlers = require('./handlers/errorHandlers');
const erpApiRouter = require('./routes/appRoutes/appApi');
const publicApiRouter = require('./routes/appRoutes/publicApi');
const auditLogger = require('./middlewares/auditLogger');

const mongoose = require('mongoose');
const AuditLog = mongoose.model('AuditLog');

// create our Express app
const app = express();

const corsOptions = {
  origin: true,
  credentials: true,
};
app.use(cors(corsOptions));

app.use(
  auditLogger({
    console: true,
    onLog: async (log) => {
      // Ví dụ: lưu DB
      await AuditLog.create(log);
      // hoặc push Kafka / RabbitMQ
    },
  })
);

// setting cors at one place for all the routes
// putting cors as first in order to avoid unneccessary requests from unallowed origins

// app.use(function (req, res, next) {
//   if (req.url.includes('/api')) {
//     cors(corsOptions)(req, res, next);
//   } else {
//     cors()(req, res, next);
//   }
// });

// serves up static files from the public folder. Anything in public/ will just be served up as the file it is

// Takes the raw requests and turns them into usable properties on req.body
app.use(
  helmet.contentSecurityPolicy({
    directives: {
      defaultSrc: ["'self'"],
      connectSrc: [
        "'self'",
        'http://192.168.160.3:8003', // Cho phép HTTP nội bộ
        'https://192.168.160.3:8003', // Và cả HTTPS nếu có
      ],
      styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
    },
  })
);

// app.use(helmet());

app.use(cookieParser());
app.use(express.json({ limit: '1024mb' }));
app.use(express.urlencoded({ limit: '1024mb', extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
// pass variables to our templates + all requests

app.use((req, res, next) => {
  res.locals.h = helpers;
  res.locals.admin = req.admin || null;
  res.locals.currentPath = req.path;
  next();
});
// Serve uploaded files (Electron will fetch update files from here)
app.use('/updates', express.static(path.join(__dirname, 'uploads')));
app.use('/updates-win7', express.static(path.join(__dirname, 'uploads_win7')));
app.use('/McTrackingEquipment', express.static(path.join(__dirname, 'McTrackingEquipment')));

// Site Url
const sitePath = path.join(__dirname, 'site');
app.use(express.static(sitePath));

// Swagger Document
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
// Here our API Routes
app.use('/api', coreAuthRouter);
app.use('/api-public', publicApiRouter);
app.use('/api', isValidAdminToken, coreApiRouter);
app.use('/api', isValidAdminToken, erpApiRouter);
app.use('/download', coreDownloadRouter);
app.use('/public', corePublicRouter);
// Config url return site path
app.get('*', (req, res) => {
  res.sendFile(path.join(sitePath, 'index.html'));
});
// If that above routes didnt work, we 404 them and forward to error handler
app.use(errorHandlers.notFound);
// Otherwise this was a really bad error we didn't expect! Shoot eh
if (app.get('env') === 'development') {
  /* Development Error Handler - Prints stack trace */
  app.use(errorHandlers.developmentErrors);
}
// production error handler
app.use(errorHandlers.productionErrors);
// done! we export it so we can start the site in start.js
module.exports = app;
