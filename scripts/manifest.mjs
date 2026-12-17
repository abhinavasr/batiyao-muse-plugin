// Copies the tool list from src/tool-defs.js into batiyao-plugin.json and
// keeps the manifest's version in step with package.json.
import { readFileSync, writeFileSync } from "node:fs";
import { TOOL_DEFS } from "../src/tool-defs.js";

const path = new URL("../batiyao-plugin.json", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const m = JSON.parse(readFileSync(path, "utf8"));
m.version = pkg.version;
m.tools = TOOL_DEFS;
writeFileSync(path, JSON.stringify(m, null, 2) + "\n");
console.log(`batiyao-plugin.json: ${TOOL_DEFS.length} tools, version ${m.version}`);
