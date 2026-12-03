import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ENV_LOCAL = path.join(ROOT, ".env.local");
const ENV_SUPABASE = path.join(ROOT, ".env.supabase.local");
const PENDIENTE_PATH = path.join(ROOT, "PENDIENTE.sql");

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

function getProjectRef() {
  const env = parseEnvFile(ENV_LOCAL);
  const url = env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const match = url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/i);
  if (!match) {
    throw new Error(
      `Could not extract Supabase project ref from VITE_SUPABASE_URL in ${ENV_LOCAL}`
    );
  }
  return match[1];
}

function getAccessToken() {
  const fromEnv = (process.env.SUPABASE_ACCESS_TOKEN || "").trim();
  if (fromEnv) return fromEnv;
  const fromFile = (parseEnvFile(ENV_SUPABASE).SUPABASE_ACCESS_TOKEN || "").trim();
  if (fromFile) return fromFile;
  throw new Error(
    `Missing SUPABASE_ACCESS_TOKEN. Paste a Supabase Personal Access Token into .env.supabase.local (never commit or paste it in chat).`
  );
}

function extractBloque(bloqueNumber) {
  if (!fs.existsSync(PENDIENTE_PATH)) {
    throw new Error(`PENDIENTE.sql not found at ${PENDIENTE_PATH}`);
  }
  const text = fs.readFileSync(PENDIENTE_PATH, "utf8");
  const lines = text.split(/\r?\n/);
  const targetRe = new RegExp(`^--\\s*BLOQUE\\s+${bloqueNumber}\\b`, "i");
  const anyBloqueRe = /^--\s*BLOQUE\s+\d+\b/i;
  const sepRe = /^--\s*=+\s*$/;

  const headerIdx = lines.findIndex((l) => targetRe.test(l));
  if (headerIdx === -1) {
    throw new Error(`BLOQUE ${bloqueNumber} not found in PENDIENTE.sql`);
  }

  let startIdx = headerIdx;
  if (startIdx > 0 && sepRe.test(lines[startIdx - 1])) {
    startIdx -= 1;
  }

  let endIdx = lines.length;
  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (anyBloqueRe.test(lines[i])) {
      endIdx = i > 0 && sepRe.test(lines[i - 1]) ? i - 1 : i;
      break;
    }
  }

  const sql = lines.slice(startIdx, endIdx).join("\n").trim();
  if (!sql) {
    throw new Error(`BLOQUE ${bloqueNumber} is empty`);
  }
  return sql;
}

function parseArgs(argv) {
  const opts = { dryRun: false, bloque: null, file: null, query: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--bloque" && argv[i + 1]) {
      opts.bloque = argv[++i];
    } else if (arg === "--file" && argv[i + 1]) {
      opts.file = argv[++i];
    } else if (arg === "--query" && argv[i + 1]) {
      opts.query = argv[++i];
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage:",
          "  node scripts/supabase-sql.mjs --bloque <N> [--dry-run]",
          "  node scripts/supabase-sql.mjs --file <path.sql> [--dry-run]",
          '  node scripts/supabase-sql.mjs --query "SELECT 1;" [--dry-run]',
        ].join("\n")
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const sources = [opts.bloque, opts.file, opts.query].filter((v) => v !== null);
  if (sources.length !== 1) {
    throw new Error("Specify exactly one of --bloque <N>, --file <path>, or --query <sql>.");
  }

  const ref = getProjectRef();
  let sql = "";
  if (opts.bloque !== null) {
    if (!/^\d+$/.test(opts.bloque)) {
      throw new Error(`Invalid --bloque value "${opts.bloque}". Expected an integer.`);
    }
    sql = extractBloque(opts.bloque);
  } else if (opts.file !== null) {
    const filePath = path.resolve(ROOT, opts.file);
    sql = fs.readFileSync(filePath, "utf8").trim();
  } else {
    sql = opts.query.trim();
  }

  if (opts.dryRun) {
    const lines = sql.split("\n");
    console.log(`Target project ref: ${ref}`);
    console.log(`SQL length: ${sql.length} chars (${lines.length} lines)`);
    console.log("First lines:");
    console.log(lines.slice(0, 6).join("\n"));
    console.log("...");
    console.log("Last lines:");
    console.log(lines.slice(-4).join("\n"));
    return;
  }

  const token = getAccessToken();
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${ref}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: sql }),
    }
  );

  const text = await response.text();
  if (!response.ok) {
    let detail = text;
    try {
      const parsed = JSON.parse(text);
      detail = parsed.message || parsed.error || text;
    } catch {
      // keep raw text
    }
    throw new Error(`Supabase Management API error (${response.status}): ${detail}`);
  }

  console.log(`Executed SQL on project ${ref} successfully.`);
  if (text.trim()) {
    try {
      console.log(JSON.stringify(JSON.parse(text), null, 2));
    } catch {
      console.log(text);
    }
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
