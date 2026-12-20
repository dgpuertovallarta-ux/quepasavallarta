import { getStore } from "../storage/blobs";
import { getPool, isDatabaseConfigured } from "@/lib/db/client";
import { saveImageBlob } from "@/lib/storage/imageBlobs";
import { postEnIngles } from "@/lib/qpv/traducir";
import { usaWordPress } from "@/lib/wp/cliente";

// Con el sitio en WordPress (2026-10-27) el registro de cada video vive en el almacén del sitio.
const registro = () => getStore({ name: "qpv-huracanes", consistency: "strong" });

/**
 * Videos automáticos de ciclones (generados en GitHub Actions con datos del
 * Centro Nacional de Huracanes — ver scripts/hurricane-video/). Aquí se
 * reciben, se guardan en Netlify Blobs y se publican como reel en la
 * página de Facebook con el token que ya usa el sitio.
 *
 *   HURRICANE_VIDEO_PUBLISH=false  → recibe y guarda, pero no publica.
 */
const PARTS_STORE = "hurricane-video-parts";
const GRAPH_API_VERSION = process.env.GRAPH_API_VERSION || "v23.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

export type HurricaneVideoRow = {
  key: string;
  status: string;
  videoUrl: string | null;
  fbVideoId: string | null;
  error: string | null;
  caption: string | null;
};

let schemaReady: Promise<void> | null = null;
function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = getPool()
      .query(
        `create table if not exists hurricane_videos (
           key text primary key,
           created_at timestamptz not null default now(),
           updated_at timestamptz not null default now(),
           status text not null default 'receiving',
           caption text,
           title text,
           video_url text,
           fb_video_id text,
           error text
         )`
      )
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null;
        throw err;
      });
  }
  return schemaReady;
}

export function validKey(key: string | null): key is string {
  return !!key && /^[a-z0-9][a-z0-9-]{3,60}$/.test(key);
}

export async function getVideo(key: string): Promise<HurricaneVideoRow | null> {
  if (usaWordPress()) {
    const r = (await registro().get(key, { type: "json" })) as Record<string, string | null> | null;
    return r ? { key, status: r.status || "receiving", videoUrl: r.video_url ?? null, fbVideoId: r.fb_video_id ?? null, error: r.error ?? null, caption: r.caption ?? null } : null;
  }
  if (!isDatabaseConfigured()) return null;
  await ensureSchema();
  const { rows } = await getPool().query(
    "select key, status, video_url, fb_video_id, error, caption from hurricane_videos where key = $1",
    [key]
  );
  const r = rows[0];
  return r ? { key: r.key, status: r.status, videoUrl: r.video_url, fbVideoId: r.fb_video_id, error: r.error, caption: r.caption } : null;
}

async function upsert(key: string, fields: Partial<{ status: string; caption: string; title: string; video_url: string; fb_video_id: string; error: string | null }>) {
  if (usaWordPress()) {
    const actual = ((await registro().get(key, { type: "json" })) as Record<string, unknown> | null) ?? {};
    await registro().setJSON(key, { ...actual, ...fields, actualizado: new Date().toISOString() });
    return;
  }
  await ensureSchema();
  const cols = Object.keys(fields);
  const vals = Object.values(fields);
  const sets = cols.map((c, i) => `${c} = $${i + 2}`).join(", ");
  await getPool().query(
    `insert into hurricane_videos (key${cols.map((c) => ", " + c).join("")}) values ($1${cols.map((_, i) => `, $${i + 2}`).join("")})
     on conflict (key) do update set ${sets}${sets ? ", " : ""}updated_at = now()`,
    [key, ...vals]
  );
}

/** Guarda el MP4 completo (robot en GitHub Actions, sitio en WordPress) y devuelve su URL pública. */
export async function guardarVideo(key: string, video: Buffer, caption: string, title: string): Promise<string> {
  if (video.subarray(4, 8).toString("latin1") !== "ftyp") throw new Error("El archivo no es un MP4 válido.");
  const { url } = await saveImageBlob(video, "video/mp4");
  await upsert(key, { status: "stored", caption: caption.slice(0, 2000), title: title.slice(0, 200), video_url: url, error: null });
  return url;
}

export async function savePart(key: string, part: number, bytes: ArrayBuffer) {
  await getStore(PARTS_STORE).set(`${key}/${String(part).padStart(3, "0")}`, bytes);
  await upsert(key, { status: "receiving" });
}

/** Une las partes, guarda el MP4 público y devuelve su URL. */
export async function assemble(key: string, parts: number, caption: string, title: string): Promise<string> {
  const store = getStore(PARTS_STORE);
  const chunks: Buffer[] = [];
  for (let i = 0; i < parts; i++) {
    const p = await store.get(`${key}/${String(i).padStart(3, "0")}`, { type: "arrayBuffer" });
    if (!p) throw new Error(`Falta la parte ${i}`);
    chunks.push(Buffer.from(p));
  }
  const video = Buffer.concat(chunks);
  if (video.subarray(4, 8).toString("latin1") !== "ftyp") throw new Error("El archivo no es un MP4 válido.");
  const { url } = await saveImageBlob(video, "video/mp4");
  for (let i = 0; i < parts; i++) await store.delete(`${key}/${String(i).padStart(3, "0")}`).catch(() => undefined);
  await upsert(key, { status: "stored", caption: caption.slice(0, 2000), title: title.slice(0, 200), video_url: url, error: null });
  return url;
}

function fbConfig() {
  const pageId = process.env.FB_PAGE_ID;
  const token = process.env.FB_PAGE_ACCESS_TOKEN;
  if (!pageId || !token) throw new Error("Falta FB_PAGE_ID o FB_PAGE_ACCESS_TOKEN.");
  return { pageId, token };
}

async function graph(path: string, body: Record<string, string>) {
  const { token } = fbConfig();
  const res = await fetch(`${GRAPH}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, access_token: token }),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  if (!res.ok || json.error) throw new Error(json.error?.message || `Graph ${res.status}`);
  return json;
}

/**
 * Publica como reel (upload por URL alojada). Si la página no permite
 * reels por API, cae a video normal en la página.
 */
export async function publishToFacebook(key: string): Promise<{ id: string; kind: "reel" | "video" }> {
  const row = await getVideo(key);
  if (!row?.videoUrl) throw new Error("Video no encontrado.");
  if (row.fbVideoId) return { id: row.fbVideoId, kind: "reel" };
  if (process.env.HURRICANE_VIDEO_PUBLISH === "false") throw new Error("Publicación desactivada (HURRICANE_VIDEO_PUBLISH=false).");
  const { pageId, token } = fbConfig();
  // 2026-11-06: el mismo camino publica los videos de tráfico (key "trafico-…"):
  // esos van sin inglés ni "Source: NHC" y con el patrocinio de tráfico.
  const esTrafico = key.startsWith("trafico");
  // Texto en español y, debajo, en inglés (2026-10-24).
  const en = row.caption && !esTrafico ? await postEnIngles(row.caption.replace(/\s*Fuente: NHC \(Miami\)\.?\s*$/, "")).catch(() => null) : null;
  const { getPatrocinio, contarPublicacion } = await import("@/lib/business/patrocinios");
  const pat = esSuelto ? null : await getPatrocinio(esTrafico ? "trafico" : "huracanes").catch(() => null);
  const description = (row.caption || "") + (en ? `\n\nEN: ${en} Source: NHC (Miami).` : "") + (pat ? `\n\nPresentado por ${pat.nombre}.` : "");
  try {
    // formato "post": video normal en el muro (no reel).
    if (opts.formato === "post") throw new Error("formato post");
    const start = await graph(`/${pageId}/video_reels`, { upload_phase: "start" });
    const videoId = String(start.video_id);
    const up = await fetch(`https://rupload.facebook.com/video-upload/${GRAPH_API_VERSION}/${videoId}`, {
      method: "POST",
      headers: { Authorization: `OAuth ${token}`, file_url: row.videoUrl },
    });
    const upJson = (await up.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } };
    if (!up.ok || upJson.error) throw new Error(upJson.error?.message || `rupload ${up.status}`);
    await graph(`/${pageId}/video_reels`, { upload_phase: "finish", video_id: videoId, video_state: "PUBLISHED", description });
    await upsert(key, { status: "published", fb_video_id: videoId, error: null });
    if (pat) await contarPublicacion(pat.id, row.caption?.split(":")[0] || key);
    return { id: videoId, kind: "reel" };
  } catch (reelErr) {
    try {
      const res = await fetch(`https://graph-video.facebook.com/${GRAPH_API_VERSION}/${pageId}/videos`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ file_url: row.videoUrl, description, access_token: token }),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
      if (!res.ok || !json.id) throw new Error(json.error?.message || `videos ${res.status}`);
      await upsert(key, { status: "published", fb_video_id: json.id, error: `reel: ${(reelErr as Error).message}` });
      if (pat) await contarPublicacion(pat.id, row.caption?.split(":")[0] || key);
      return { id: json.id, kind: "video" };
    } catch (videoErr) {
      const msg = `reel: ${(reelErr as Error).message} · video: ${(videoErr as Error).message}`;
      await upsert(key, { status: "failed", error: msg.slice(0, 1000) });
      throw new Error(msg);
    }
  }
}

/**
 * 2026-11-07: el ModSecurity de HostGator rechaza (406) subir MP4 a /wp/v2/media, así que el
 * video ya no se puede alojar en WordPress. Este camino sube los bytes directo a Facebook
 * (reel por carga binaria; si falla, video normal de la página por multipart).
 */
export async function publishFileToFacebook(key: string, video: Buffer, caption: string, title: string, opts: { formato?: "reel" | "post" } = {}): Promise<{ id: string; kind: "reel" | "video" }> {
  if (video.subarray(4, 8).toString("latin1") !== "ftyp") throw new Error("El archivo no es un MP4 válido.");
  const previo = await getVideo(key).catch(() => null);
  if (previo?.fbVideoId) return { id: previo.fbVideoId, kind: "reel" };
  await upsert(key, { status: "stored", caption: caption.slice(0, 2000), title: title.slice(0, 200), error: null }).catch((e) => console.warn("registro:", (e as Error).message));
  const { pageId, token } = fbConfig();
  const esTrafico = key.startsWith("trafico");
  // 2026-12-20: los reels sueltos (reels/<carpeta>) ya traen su texto completo:
  // sin traducción automática, sin "Source: NHC" y sin patrocinio de huracanes.
  const esSuelto = key.startsWith("reel-") || key.startsWith("post-");
  const en = caption && !esTrafico && !esSuelto ? await postEnIngles(caption.replace(/\s*Fuente: NHC \(Miami\)\.?\s*$/, "")).catch(() => null) : null;
  const { getPatrocinio, contarPublicacion } = await import("@/lib/business/patrocinios");
  const pat = esSuelto ? null : await getPatrocinio(esTrafico ? "trafico" : "huracanes").catch(() => null);
  const description = (caption || "") + (en ? `\n\nEN: ${en} Source: NHC (Miami).` : "") + (pat ? `\n\nPresentado por ${pat.nombre}.` : "");
  const marcar = async (id: string, error: string | null) => {
    await upsert(key, { status: "published", fb_video_id: id, error }).catch((e) => console.warn("registro:", (e as Error).message));
    if (pat) await contarPublicacion(pat.id, caption?.split(":")[0] || key).catch(() => undefined);
  };
  try {
    // formato "post": video normal en el muro (no reel).
    if (opts.formato === "post") throw new Error("formato post");
    const start = await graph(`/${pageId}/video_reels`, { upload_phase: "start" });
    const videoId = String(start.video_id);
    const up = await fetch(`https://rupload.facebook.com/video-upload/${GRAPH_API_VERSION}/${videoId}`, {
      method: "POST",
      headers: { Authorization: `OAuth ${token}`, offset: "0", file_size: String(video.length), "Content-Type": "application/octet-stream" },
      body: new Uint8Array(video),
    });
    const upJson = (await up.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } };
    if (!up.ok || upJson.error) throw new Error(upJson.error?.message || `rupload ${up.status}`);
    await graph(`/${pageId}/video_reels`, { upload_phase: "finish", video_id: videoId, video_state: "PUBLISHED", description });
    await marcar(videoId, null);
    return { id: videoId, kind: "reel" };
  } catch (reelErr) {
    try {
      const form = new FormData();
      form.set("access_token", token);
      form.set("description", description);
      if (title) form.set("title", title.slice(0, 200));
      form.set("source", new Blob([new Uint8Array(video)], { type: "video/mp4" }), "video.mp4");
      const res = await fetch(`https://graph-video.facebook.com/${GRAPH_API_VERSION}/${pageId}/videos`, { method: "POST", body: form });
      const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
      if (!res.ok || !json.id) throw new Error(json.error?.message || `videos ${res.status}`);
      await marcar(json.id, `reel: ${(reelErr as Error).message}`);
      return { id: json.id, kind: "video" };
    } catch (videoErr) {
      const msg = `reel: ${(reelErr as Error).message} · video: ${(videoErr as Error).message}`;
      await upsert(key, { status: "failed", error: msg.slice(0, 1000) }).catch(() => undefined);
      throw new Error(msg);
    }
  }
}
