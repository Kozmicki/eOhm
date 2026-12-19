const session = require("express-session");
const MongoStore = require("connect-mongo").MongoStore;

function createSessionMiddleware({ mongoUri, secret, secure }) {
  return session({
    name: "elektro.sid",
    secret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: mongoUri,
      collectionName: "sessions",
      ttl: 60 * 60 * 8,
      touchAfter: 24 * 3600,
    }),
    cookie: {
      httpOnly: true,
      sameSite: "strict",
      secure,
      maxAge: 1000 * 60 * 60 * 8,
    },
  });
}

module.exports = { createSessionMiddleware };
