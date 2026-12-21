import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { build } from "esbuild";
const read = (p) => readFileSync(p, "utf8");
const b64 = (p) => readFileSync(p).toString("base64");
const n = "node_modules/",
  sf = n + "stockfish/src/stockfish-17.1-lite-single-03e3232",
  ort = n + "onnxruntime-web/dist/";
const pieces = Object.fromEntries(
  [
    ...read(n + "chessboard-element/lib/wikipedia-pieces-svg.js").matchAll(
      /(\w\w): svg `([^`]+)`/g,
    ),
  ].map(([, k, v]) => [k, v]),
);
if (Object.keys(pieces).length !== 12) throw Error("Expected 12 chess pieces");
const bundle = await build({
  entryPoints: ["ui/maia.js"],
  bundle: true,
  minify: true,
  write: false,
  plugins: [
    {
      name: "offline-ort",
      setup(build) {
        build.onLoad({ filter: /model\.web\.js$/ }, ({ path }) => ({
          contents: read(path).replace(
            'await import("onnxruntime-web")',
            "globalThis.ort",
          ),
        }));
      },
    },
  ],
});
const worker =
  read(ort + "ort.wasm.min.js") +
  "\nglobalThis.ort=ort;\n" +
  bundle.outputFiles[0].text
    .replace("MODEL64", b64(n + "maia3-js/models/maia3_5m.onnx"))
    .replace("GLUE64", b64(ort + "ort-wasm-simd-threaded.mjs"))
    .replace("ORT64", b64(ort + "ort-wasm-simd-threaded.wasm"));
const app =
  "const exports={};(()=>{" +
  read(n + "chess.js/dist/cjs/chess.js") +
  "\n})();\n" +
  read("ui/app.js")
    .replace("PIECES", () => JSON.stringify(pieces))
    .replace("JS64", b64(sf + ".js"))
    .replace("WASM64", b64(sf + ".wasm"));
const modulePath = (name) =>
  execFileSync("go", ["list", "-m", "-f", "{{.Dir}}", name], {
    encoding: "utf8",
  }).trim();
const wv = modulePath("github.com/jchv/go-webview2");
const licenses = [
  n + "chess.js/LICENSE",
  n + "chessboard-element/LICENSE.md",
  n + "maia3-js/LICENSE",
  "licenses/onnxruntime.txt",
  "licenses/AGPL-3.0.txt",
  "licenses/GPL-3.0.txt",
  join(wv, "LICENSE"),
  join(wv, "webviewloader/sdk/LICENSE.txt"),
  join(modulePath("github.com/jchv/go-winloader"), "LICENSE.md"),
  join(modulePath("golang.org/x/sys"), "LICENSE"),
  join(
    execFileSync("go", ["env", "GOROOT"], { encoding: "utf8" }).trim(),
    "LICENSE",
  ),
]
  .map(read)
  .join("\n");
const page = read("ui/index.html")
  .replace("LICENSE_TEXT", () =>
    licenses.replaceAll("&", "&amp;").replaceAll("<", "&lt;"),
  )
  .replace("WORKER_TEXT", () => worker)
  .replace("APP_TEXT", () => app);
writeFileSync("hamle.gz", gzipSync(page, { level: 5 }));
