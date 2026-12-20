/**
 * Videos de ciclón con el sitio en WordPress (2026-10-27).
 *   npx tsx scripts/robot/huracan.ts existe <key>      → imprime {"exists":true|false}
 *   npx tsx scripts/robot/huracan.ts publicar <dir>    → sube out/video.mp4 directo a Facebook como reel
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getVideo, publishFileToFacebook, validKey } from "../../src/lib/hurricane/videos";
import { asegurarTokenDePagina } from "../../src/lib/social/tokenPagina";
import { comentarLiga } from "../../src/lib/social/publishToSocial";

async function main() {
  const [orden, arg] = process.argv.slice(2);
  if (orden === "existe") {
    if (!validKey(arg ?? null)) throw new Error("key inválida");
    const v = await getVideo(arg!);
    console.log(JSON.stringify({ exists: !!v, status: v?.status ?? null, published: v?.status === "published" }));
    return;
  }
  if (orden === "publicar") {
    console.log("token de Facebook:", await asegurarTokenDePagina());
    const dir = arg || "out";
    const story = JSON.parse(await readFile(path.join(dir, "story.json"), "utf8")) as { key: string; caption: string; title: string; liga?: string; comentario?: string; formato?: "reel" | "post" };
    if (process.env.HURRICANE_VIDEO_PUBLISH === "false") return console.log("publicación desactivada");
    // 2026-11-07: sube el MP4 directo a Facebook (HostGator bloquea MP4 en la biblioteca de WordPress).
    const video = await readFile(path.join(dir, "video.mp4"));
    const r = await publishFileToFacebook(story.key, video, story.caption || "", story.title || "", { formato: story.formato });
    console.log(JSON.stringify(r));
    // 2026-12-19: en los reels de tráfico la liga va en el primer comentario.
    // Facebook tarda en procesar el reel: se reintenta unas veces.
    // 2026-12-20: los reels sueltos (reels/<carpeta>/story.json) traen su propia liga y comentario.
    if ((story.key.startsWith("trafico") || story.liga) && process.env.FB_PAGE_ACCESS_TOKEN) {
      const site = process.env.QPV_SITE_URL || "https://quepasavta.com";
      const msg = story.comentario || (story.liga ? `📰 Lee la nota completa: ${story.liga}` : `🚦 Tráfico en vivo: ${site}/trafico\n📷 ¿Ves algo en el camino? Repórtalo: ${site}/reporte`);
      for (let i = 0; i < 4; i++) {
        await new Promise((ok) => setTimeout(ok, 20_000));
        if (await comentarLiga(r.id, story.liga || `${site}/trafico`, process.env.FB_PAGE_ACCESS_TOKEN, msg)) { console.log("liga comentada"); break; }
      }
    }
    return;
  }
  throw new Error("Uso: huracan.ts existe <key> | publicar <dir>");
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
