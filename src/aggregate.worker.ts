import {
  needed,
  summarize,
  type Chunk,
  type Filters,
  type Manifest,
} from "./analytics";
const cache = new Map<string, Promise<Chunk>>();
function read(url: string) {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then(async (r) => {
        if (!r.ok) throw Error("Data download failed");
        return (await r.json()) as Chunk;
      })
      .catch((e) => {
        cache.delete(url);
        throw e;
      });
    cache.set(url, p);
  }
  return p;
}
self.onmessage = async (
  e: MessageEvent<{
    id: number;
    manifest: Manifest;
    filters: Filters;
    base: string;
  }>,
) => {
  const { id, manifest, filters, base } = e.data;
  try {
    const parts = await Promise.all(
      needed(manifest, filters).map(
        async (month) =>
          [month, await read(base + manifest.months[month])] as [string, Chunk],
      ),
    );
    self.postMessage({ id, result: summarize(manifest, filters, parts) });
  } catch {
    self.postMessage({
      id,
      error: "The selected data could not be loaded. Please retry.",
    });
  }
};
