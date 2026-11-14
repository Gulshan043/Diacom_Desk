/**
 * Browser stand-in for Node built-ins. Cornerstone's Emscripten codec glue
 * contains `require("fs")` inside a branch that only runs under Node; the
 * bundler still has to resolve it for the browser build.
 */
const emptyModule = {};
export default emptyModule;
