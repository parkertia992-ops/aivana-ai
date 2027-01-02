
const fs = require("node:fs");
const path = require("node:path");
const JavaScriptObfuscator = require("javascript-obfuscator");

const root = __dirname;
const output = path.join(root, "dist");
const htmlFile = path.join(root, "app.html");

if (!fs.existsSync(htmlFile)) {
  throw new Error("app.html was not found.");
}

if (fs.existsSync(output)) {
  fs.rmSync(output, { recursive: true, force: true });
}

fs.mkdirSync(output, { recursive: true });

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  const name = entry.name;

  if (
    name === ".git" ||
    name === ".github" ||
    name === "node_modules" ||
    name === "dist" ||
    name === ".wrangler"
  ) continue;

  if (
    name === ".env" ||
    name === ".dev.vars" ||
    name.endsWith(".pem")
  ) continue;

  const source = path.join(root, name);
  const destination = path.join(output, name);

  fs.cpSync(source, destination, {
    recursive: true,
    filter: currentPath => {
      const relative = path.relative(root, currentPath);

      if (
        relative === ".env" ||
        relative === ".dev.vars" ||
        relative.endsWith(".pem")
      ) return false;

      return true;
    }
  });
}

const html = fs.readFileSync(htmlFile, "utf8");

const scripts = [...html.matchAll(
  /<script\b([^>]*?)\bsrc=(["'])([^"']+)\2([^>]*)><\/script>/gi
)];

const processed = new Set();

for (const match of scripts) {
  const source = match[3];

  if (/^(?:[a-z]+:)?\/\//i.test(source) || source.startsWith("/")) {
    continue;
  }

  const cleanSource = decodeURIComponent(source.split(/[?#]/)[0]);

  if (!cleanSource.endsWith(".js")) {
    continue;
  }

  const original = path.resolve(root, cleanSource);
  const destination = path.resolve(output, cleanSource);

  if (!original.startsWith(root + path.sep)) {
    continue;
  }

  if (!fs.existsSync(original) || processed.has(cleanSource)) {
    continue;
  }

  processed.add(cleanSource);

   const code = fs.readFileSync(original, "utf8");

  process.stdout.write(
    "\nIniciando obfuscación de: " + cleanSource + "\n"
  );

  const result = JavaScriptObfuscator.obfuscate(code, {
    compact: true,
    simplify: true,
    identifierNamesGenerator: "hexadecimal",
    renameGlobals: false,
    stringArray: true,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    stringArrayThreshold: 0.75,
    transformObjectKeys: true,
    numbersToExpressions: true,
    unicodeEscapeSequence: false,
    controlFlowFlattening: false,
    deadCodeInjection: false,
    selfDefending: false,
    debugProtection: false,
    disableConsoleOutput: false
  });

  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, result.getObfuscatedCode(), "utf8");

  process.stdout.write("Processed: " + cleanSource + "\n");
}

if (processed.size === 0) {
  throw new Error("No local JavaScript files were processed.");
}

process.stdout.write(
  "Obfuscation completed. Files processed: " + processed.size + "\n"
);
