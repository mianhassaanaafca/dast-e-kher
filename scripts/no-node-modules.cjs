// The desktop window needs no packages of its own. Returning false tells electron-builder not to
// collect any; otherwise it scans, and bundles, everything the phone app uses.
module.exports = async () => false;
