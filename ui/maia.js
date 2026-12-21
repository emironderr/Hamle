import { Maia3 } from "maia3-js/web";
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const maia = new Maia3({
  modelBytes: bytes("MODEL64"),
  numThreads: 1,
  wasmPaths: {
    mjs: URL.createObjectURL(
      new Blob([bytes("GLUE64")], { type: "text/javascript" }),
    ),
    wasm: URL.createObjectURL(
      new Blob([bytes("ORT64")], { type: "application/wasm" }),
    ),
  },
});
const ready = maia.load();
self.onmessage = async ({ data: { id, ...q } }) => {
  try {
    await ready;
    let r = await maia.predict(q);
    postMessage({
      id,
      moves: r.candidates.slice(0, 4).map((x) => [x.uci, x.probability]),
    });
  } catch (e) {
    postMessage({ id, error: String(e) });
  }
};
