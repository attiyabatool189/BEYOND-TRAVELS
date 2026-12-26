// Reuses the frontend's own files on the server so there is one source of truth.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..", "..");

/** Runs js/config.js and js/data.js in an isolated context and returns their data (used by the seed). */
function loadFrontendData() {
  // as in a browser, "window" is the global object, so a bare "BT" resolves too
  const context = vm.createContext({ encodeURIComponent });
  vm.runInContext("var window = this;", context);
  for (const file of ["js/config.js", "js/data.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), "utf8"), context, { filename: file });
  }
  // convert to plain objects of this Node context
  const { destinations, packages, hotels, promotions, hotelRegions, images } = context.window.BT;
  return JSON.parse(JSON.stringify({ destinations, packages, hotels, promotions, hotelRegions, images }));
}

module.exports = { ROOT, loadFrontendData };
