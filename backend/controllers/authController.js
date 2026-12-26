const bcrypt = require("bcryptjs");
const User = require("../models/User");
const HttpError = require("../utils/httpError");
const v = require("../utils/validate");

const ROUNDS = 12;
// Compared against when the email is unknown, so both failures take about the same time.
const DUMMY_HASH = bcrypt.hashSync("no-such-account", ROUNDS);

/** A fresh session id on every sign-in prevents session fixation. */
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user.id;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

async function register(req, res) {
  const name = v.str(req.body.name, "name", { min: 2, max: 80 });
  const email = v.email(req.body.email);
  const password = v.password(req.body.password);
  if (await User.exists({ email })) throw new HttpError(409, "An account with this email already exists. Try signing in instead.", "email");

  let user;
  try {
    // only these fields are copied: a "role" sent by the client is ignored
    user = await User.create({ name, email, password: await bcrypt.hash(password, ROUNDS) });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, "An account with this email already exists. Try signing in instead.", "email");
    throw err;
  }
  await startSession(req, user);
  res.status(201).json({ user: user.toClient() });
}

async function login(req, res) {
  const email = v.email(req.body.email);
  const password = v.str(req.body.password, "password", { min: 1, max: 200 }) && req.body.password;
  const user = await User.findOne({ email }).select("+password");
  const ok = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, "Incorrect email or password. Please check your details and try again.");
  await startSession(req, user);
  res.json({ user: user.toClient() });
}

function logout(cookieName, cookieOptions) {
  return (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie(cookieName, cookieOptions);
      res.json({ message: "You have signed out successfully." });
    });
  };
}

/** Returns { user: null } for visitors, so the page can ask without producing an error. */
async function me(req, res) {
  const user = req.session.userId ? await User.findById(req.session.userId) : null;
  res.json({ user: user ? user.toClient() : null });
}

module.exports = { register, login, logout, me };
