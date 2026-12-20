/**
 * Prueba el token y comenta una liga en una publicación de la página (2026-12-20).
 *   npx tsx scripts/robot/comentar.ts <post_id> <mensaje>
 * Imprime los permisos del token (sin mostrar el token) y si el comentario salió.
 */
import { asegurarTokenDePagina } from "../../src/lib/social/tokenPagina";
import { comentarLiga } from "../../src/lib/social/publishToSocial";

async function main() {
  const [postId, mensaje] = process.argv.slice(2);
  if (!/^[0-9_]{5,40}$/.test(postId || "") || !mensaje) throw new Error("Uso: comentar.ts <post_id> <mensaje>");
  const v = process.env.GRAPH_API_VERSION || "v23.0";
  const t0 = process.env.FB_PAGE_ACCESS_TOKEN || "";
  const d = (await (await fetch(`https://graph.facebook.com/${v}/debug_token?input_token=${encodeURIComponent(t0)}&access_token=${encodeURIComponent(t0)}`)).json()) as { data?: { type?: string; scopes?: string[]; is_valid?: boolean } };
  console.log("token:", JSON.stringify({ tipo: d.data?.type, valido: d.data?.is_valid, permisos: d.data?.scopes }));
  console.log("conversión a token de página:", await asegurarTokenDePagina());
  const ok = await comentarLiga(postId, "", process.env.FB_PAGE_ACCESS_TOKEN || "", mensaje);
  console.log(ok ? "COMENTARIO PUBLICADO" : "NO SE PUDO COMENTAR");
  if (!ok) process.exit(1);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
