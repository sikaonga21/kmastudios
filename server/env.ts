// Loads settings from a .env file next to package.json, if there is one.
// Imported first so the values are in place before the database opens.
try {
  process.loadEnvFile();
} catch {
  // No .env file: defaults are used.
}
