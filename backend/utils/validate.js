// Small, explicit request validators. Each returns a clean value or throws a 400.
const HttpError = require("./httpError");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const bad = (field, message) => new HttpError(400, message, field);

function str(value, field, { min = 0, max = 200, required = min > 0 } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) throw bad(field, `${field} is required.`);
    return "";
  }
  if (typeof value !== "string") throw bad(field, `${field} must be text.`);
  const v = value.trim();
  if (v.length < min) throw bad(field, `${field} must be at least ${min} characters.`);
  if (v.length > max) throw bad(field, `${field} must be at most ${max} characters.`);
  return v;
}

function email(value, field = "email") {
  const v = str(value, field, { min: 3, max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(v)) throw bad(field, "Enter a valid email address.");
  return v;
}

function password(value) {
  if (typeof value !== "string" || value.length < 8) throw bad("password", "Use at least 8 characters.");
  // bcrypt only reads the first 72 bytes, so longer passwords are refused rather than silently cut.
  if (Buffer.byteLength(value) > 72) throw bad("password", "Use at most 72 characters.");
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) throw bad("password", "Include at least one letter and one number.");
  return value;
}

function phone(value, field = "phone", required = true) {
  const v = str(value, field, { max: 30, required });
  if (!v) return "";
  const digits = v.replace(/\D/g, "");
  if (!/^\+?[0-9\s\-().]+$/.test(v) || digits.length < 7 || digits.length > 15) {
    throw bad(field, "Enter a valid phone number (7-15 digits, optional +).");
  }
  return v;
}

function int(value, field, { min, max }) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) throw bad(field, `${field} must be a whole number from ${min} to ${max}.`);
  return n;
}

function oneOf(value, field, allowed, fallback) {
  if ((value === undefined || value === "") && fallback !== undefined) return fallback;
  if (!allowed.includes(value)) throw bad(field, `${field} must be one of: ${allowed.join(", ")}.`);
  return value;
}

function date(value, field, { required = true, notPast = false } = {}) {
  const v = str(value, field, { max: 10, required });
  if (!v) return "";
  const parsed = new Date(v + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== v) {
    throw bad(field, `${field} must be a valid date (YYYY-MM-DD).`);
  }
  // one day of slack so visitors in other time zones can still choose their "today"
  if (notPast && v < new Date(Date.now() - 86400000).toISOString().slice(0, 10)) throw bad(field, `${field} cannot be in the past.`);
  return v;
}

function stringList(value, field, { maxItems = 50, maxLength = 200 } = {}) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > maxItems) throw bad(field, `${field} must be a list of at most ${maxItems} items.`);
  return value.map((item) => str(item, field, { min: 1, max: maxLength }));
}

module.exports = { str, email, password, phone, int, oneOf, date, stringList, bad };
