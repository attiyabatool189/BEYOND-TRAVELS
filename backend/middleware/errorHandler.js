const notFound = (req, res) => res.status(404).json({ error: { message: "Not found." } });

// Express 5 forwards errors thrown in async handlers here automatically.
function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message;
  let field = err.field;

  if (err.name === "ValidationError") {
    status = 400;
    const first = Object.values(err.errors)[0];
    field = first?.path;
    message = first?.message || message;
  } else if (err.name === "CastError") {
    status = 400;
    field = err.path;
    message = `Invalid value for ${err.path}.`;
  } else if (err.code === 11000) {
    status = 409;
    field = Object.keys(err.keyValue || {})[0];
    message = "That record already exists.";
  } else if (err.type === "entity.parse.failed") {
    message = "The request body is not valid JSON.";
  } else if (/MongoNetwork|MongooseServerSelection|MongoServerSelection/.test(err.name) || /before initial connection|bufferCommands/.test(message)) {
    status = 503;
    message = "The database is unavailable. Please try again shortly.";
  }

  if (status >= 500) {
    if (status === 503) console.warn("503:", message);
    else console.error(err);
    if (status === 500) message = "Something went wrong on the server.";
  }
  if (res.headersSent) return next(err);
  res.status(status).json({ error: { message, field } });
}

module.exports = { notFound, errorHandler };
