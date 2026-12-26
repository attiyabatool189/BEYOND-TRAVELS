const crypto = require("crypto");

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion

/** Same format as the frontend used: HTL-2026-XXXXXX / TRP-2026-XXXXXX */
function makeReference(type) {
  const code = Array.from({ length: 6 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
  return `${type === "hotel" ? "HTL" : "TRP"}-${new Date().getFullYear()}-${code}`;
}

module.exports = { makeReference };
