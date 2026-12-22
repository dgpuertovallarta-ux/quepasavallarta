/**
 * Tarjetas de publicación QPV (1080 × 1350) — reemplazan a las imágenes
 * generadas con IA en Facebook/Instagram (decisión 2026-10: las fotos de IA
 * restaban credibilidad y Facebook marcaba cada post como "AI content").
 *
 * Imagen de la tarjeta, en este orden:
 *   1. La foto de la fuente si es una institución oficial (con su crédito).
 *   2. Si no: postal de color QPV (tarjeta tipográfica), sin foto de relleno.
 */
import { ImageResponse } from "next/og";
import { readFile } from "fs/promises";
import path from "path";
import { Tarjeta, ANCHO, ALTO, type DatosTarjeta, type Plantilla } from "@/components/social/Tarjeta";
import { PromoReporte } from "@/components/social/PromoReporte";
import { ReporteVial, ResumenVial, type DatosReporteVial, type DatosResumenVial } from "@/components/social/TarjetaVial";
import { clasificar } from "./clasificar";
import { creditoOficial } from "./oficiales";
import { saveImageBlob, siteUrl } from "../storage/imageBlobs";
import { fotoFondo, fotoDeArchivo, fotoIlustrativaDelicada, temaIlustrativo, fotoDeTemaFijo, fotoDelLugar } from "./fotoArchivo";
import { usaWordPress, wp } from "../wp/cliente";
import { fotoDelTema } from "./fotoTema";
import { titularEnIngles } from "./traducir";
import { llevaIngles } from "../social/publishToSocial";
import { CATEGORY_IMAGES } from "../photos";
import { titularPortada, lugarDeLaNota } from "./titularPortada";
import { fotoCorresponde } from "./fotoCorresponde";

/** Foto de ambiente para la tarjeta sin foto: muy difuminada y oscura (con sharp). */
export async function fondoDifuminado(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const sharp = (await import("sharp")).default;
    const out = await sharp(Buffer.from(await r.arrayBuffer()))
      .resize(540, 675, { fit: "cover" })
      .blur(3.5)
      .modulate({ brightness: 0.95, saturation: 1.05 })
      .jpeg({ quality: 70 })
      .toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    return null;
  }
}

const UA = "Mozilla/5.0 (compatible; QuePasaVallartaBot/1.0; +https://quepasavta.com)";

/**
 * Tratamiento "portada" de la foto (2026-12-19, pedido del propietario: foto impactante):
 * recorte inteligente al cuadro 4:5 enfocado en lo más llamativo de la foto (personas,
 * vehículos, contraste), más contraste y color, y nitidez. La foto sigue siendo real:
 * solo se encuadra y se corrige el color, nunca se agrega nada.
 */
export async function fotoImpactante(dataUri: string): Promise<string> {
  try {
    const m = dataUri.match(/^data:[^;]+;base64,(.+)$/);
    if (!m) return dataUri;
    const sharp = (await import("sharp")).default;
    const out = await sharp(Buffer.from(m[1], "base64"))
      .rotate()
      .resize(1080, 1350, { fit: "cover", position: sharp.strategy.attention })
      .modulate({ saturation: 1.2, brightness: 1.03 })
      .linear(1.12, -14)
      .sharpen({ sigma: 0.8 })
      .jpeg({ quality: 88 })
      .toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    return dataUri;
  }
}

/** Archivos de /public: se leen del disco si están en la función; si no, del propio sitio. */
async function asset(rel: string): Promise<Buffer | null> {
  try {
    return await readFile(path.join(process.cwd(), "public", rel));
  } catch {
    try {
      const r = await fetch(`${siteUrl()}/${rel}`, { signal: AbortSignal.timeout(8000) });
      return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
    } catch {
      return null;
    }
  }
}

let fuentesCache: Awaited<ReturnType<typeof cargarFuentes>> | null = null;
async function cargarFuentes() {
  const f = async (n: string) => {
    const b = await asset(`fonts/${n}`);
    if (!b) throw new Error(`Falta la fuente ${n}`);
    return b;
  };
  return [
    { name: "Archivo Narrow", data: await f("archivo-narrow-latin-700-normal.woff"), weight: 700 as const, style: "normal" as const },
    { name: "Archivo", data: await f("archivo-latin-500-normal.woff"), weight: 500 as const, style: "normal" as const },
    { name: "Archivo", data: await f("archivo-latin-800-normal.woff"), weight: 800 as const, style: "normal" as const },
    { name: "Archivo", data: await f("archivo-latin-900-normal.woff"), weight: 900 as const, style: "normal" as const },
  ];
}

async function dataUriDeAsset(rel: string, tipo: string): Promise<string | undefined> {
  const b = await asset(rel);
  return b ? `data:${tipo};base64,${b.toString("base64")}` : undefined;
}

/** Descarga una imagen remota y la devuelve como data URI (máx. 6 MB). */
export async function imagenComoDataUri(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const tipo = r.headers.get("content-type") || "";
    if (!tipo.startsWith("image/") || tipo.includes("svg")) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.byteLength > 6 * 1024 * 1024) return null;
    return `data:${tipo};base64,${b.toString("base64")}`;
  } catch {
    return null;
  }
}

export type NotaTarjeta = {
  titulo: string;
  categoria: string;
  /** Para elegir la foto ilustrativa de forma estable (slug o título). */
  clave: string;
  /** Foto real de la nota (la de su fuente, ya guardada en el sitio). */
  fotoFuente?: string;
  /** Última opción si no hay foto que corresponda: la foto de la nota en el sitio (de la fuente, con crédito). */
  fotoRespaldo?: string;
  creditoRespaldo?: string;
  /** Crédito de esa foto ("Ayuntamiento de PV", nombre del medio…). */
  creditoFoto?: string;
  urlFuente?: string;
  detalle?: string;
  /** Resumen de la nota: se muestra solo en la tarjeta sin foto. */
  resumen?: string;
  /** Texto de abajo en la tarjeta sin foto. */
  llamado?: string;
  /** Patrocinador de la sección ("Presentado por"): nombre y URL del logo. */
  patrocinio?: { nombre: string; logo: string } | null;
  /** Etiqueta de sección fija (si no, se calcula del titular). */
  etiqueta?: string;
  /** true = sin la traducción al inglés debajo del titular. */
  sinIngles?: boolean;
  plantilla?: Plantilla;
};

const DELICADA = /\b(desaparec|desaparici|b[uú]squeda de|ficha de b[uú]squeda|privaci[oó]n de la libertad|secuestr|v[ií]ctima|sin vida|cad[aá]ver|fosa|homicid|asesin|feminicid|violaci|abuso|menor de edad|lesionad|herid|muert|falleci)/i;

/**
 * Fotos propias para las imágenes ilustrativas (2026-10-31): el propietario sube
 * a Medios de WordPress fotos de Policía, Bomberos, Protección Civil, Cruz Roja…
 * de Vallarta con el nombre "qpv-ilustrativa-<tema>-<número>" (p. ej.
 * qpv-ilustrativa-bomberos-1). En "Leyenda" pone el crédito (p. ej. "Bomberos de
 * Puerto Vallarta"). Se elige una al azar; si no hay, se usa el banco genérico.
 */
const cacheMedios = new Map<string, { url: string; credito: string }[]>();
async function fotoPropiaDeMedios(tema: string): Promise<{ url: string; credito: string } | null> {
  if (!usaWordPress()) return null;
  try {
    if (!cacheMedios.has(tema)) {
      const xs = await wp<{ source_url: string; slug: string; title?: { rendered?: string }; caption?: { rendered?: string }; mime_type: string }[]>(
        `/wp/v2/media?search=${encodeURIComponent("qpv-ilustrativa-" + tema)}&per_page=30&media_type=image&_fields=source_url,slug,title,caption,mime_type`
      );
      const clave = new RegExp(`^qpv-ilustrativa-${tema}(-|$)`, "i");
      cacheMedios.set(
        tema,
        (xs ?? [])
          .filter((m) => /jpe?g|png|webp/.test(m.mime_type) && (clave.test(m.slug) || clave.test((m.title?.rendered ?? "").trim())))
          .map((m) => {
            const leyenda = (m.caption?.rendered ?? "").replace(/<[^>]+>/g, "").trim();
            return { url: m.source_url, credito: `Imagen ilustrativa${leyenda ? ` · ${leyenda.slice(0, 40)}` : ""}` };
          })
      );
    }
    const lista = cacheMedios.get(tema) ?? [];
    return lista.length ? lista[Math.floor(Math.random() * lista.length)] : null;
  } catch {
    return null;
  }
}

/**
 * Fotos que SÍ tienen que ver con la nota, en orden de preferencia (2026-11-02).
 * Sirve para la postal de Facebook y para la foto de la nota en el sitio.
 *  - Nota roja, accidentes, desapariciones: foto propia de Medios del tema
 *    (qpv-ilustrativa-…) o imagen ilustrativa del banco (patrulla de Vallarta,
 *    ambulancia, bomberos, veladoras…). Nunca una foto de archivo bonita.
 *  - Lo demás: foto propia del tema → foto del tema (IA + Wikimedia) → foto de
 *    archivo del lugar del titular → imagen ilustrativa si el tema la tiene.
 *  - Nunca la foto genérica de la sección (salía un delfín en desaparecidos).
 */
const LOCAL = /vallarta|pitillal|ixtapa|las juntas|mismaloya|zona rom[aá]ntica|coapinole|mojoneras|r[ií]o cuale|bah[ií]a de banderas|bucer[ií]as|sayulita|punta de? mita|san pancho|nuevo vallarta|valle de banderas|mezcales|jarretaderas|cabo corrientes|el tuito|yelapa|seapal|oromapas/i;

export async function fotosQueCorresponden(titulo: string, resumen = ""): Promise<{ url: string; credito: string }[]> {
  const c = clasificar(titulo, resumen);
  const delicada = c.tipo === "seguridad" || c.tipo === "accidente" || c.requiereRevision || DELICADA.test(`${titulo} ${resumen}`);
  const tema = temaIlustrativo(titulo, resumen);
  const propia = tema ? await fotoPropiaDeMedios(tema) : null;
  const ilustrativa = fotoIlustrativaDelicada(titulo, resumen);
  // 2026-11-02: primero lo que no depende de la IA (sin cuota de Gemini salían postales sin foto).
  const lista = delicada
    ? [propia, ilustrativa, fotoDeTemaFijo(titulo, resumen, true)]
    : [
        propia,
        fotoDeArchivo(titulo, ""),
        fotoDeTemaFijo(titulo, resumen),
        ilustrativa,
        await fotoDelTema(titulo, resumen).catch(() => null),
        // La vista de Vallarta o la bahía solo si la nota es de aquí (no en notas de otros países).
        LOCAL.test(`${titulo} ${resumen}`) ? fotoDelLugar(titulo, resumen) : null,
      ];
  return lista.filter(Boolean) as { url: string; credito: string }[];
}

/** La nota no tiene foto real: no se arma postal (y no sale a Facebook). */
export class SinFotoReal extends Error {
  constructor() {
    super("sin foto real de la nota");
  }
}

export async function datosTarjeta(n: NotaTarjeta): Promise<DatosTarjeta> {
  const c = clasificar(n.titulo);
  const credOficial = creditoOficial(n.urlFuente) ?? creditoOficial(n.fotoFuente);

  let foto: string | null = null;
  let credito: string | undefined;
  if (n.fotoFuente) {
    foto = await imagenComoDataUri(n.fotoFuente);
    if (foto) credito = `Foto: ${n.creditoFoto || credOficial || "fuente original"}`;
  }

  // 2026-10-31: TODAS las postales de notas salen en el estilo "impacto" (foto
  // completa, etiqueta roja y lugar resaltado), también las alertas. Sin foto
  // oficial se usa una foto de archivo del tema o del lugar, sin difuminar.
  // 2026-12-19: estilo "portada" (titular corto enorme con parte en amarillo y bajada).
  // QPV_PLANTILLA_NOTAS=impacto vuelve a la postal anterior.
  let plantilla: Plantilla = n.plantilla ?? ((process.env.QPV_PLANTILLA_NOTAS as Plantilla) || "portada");
  // 2026-12-21 (propietario: "todas las fotos reales, si no se pierde la esencia"):
  // la postal de una nota SOLO sale con la foto real oficial de la nota. Sin ella no hay
  // postal y la nota no va a Facebook (se queda en el sitio). QPV_SOLO_FOTO_REAL=0 regresa
  // a buscar fotos de archivo revisadas por la IA.
  if ((plantilla === "impacto" || plantilla === "portada") && !foto && process.env.QPV_SOLO_FOTO_REAL !== "0") {
    // 2026-12-22 (propietario, opción 1): sin foto oficial, la foto REAL de la nota que trae
    // el medio original (con su crédito chico en la barra). Nunca de archivo ni ilustrativa.
    const deArchivo = /archivo|ilustrativa|wikimedia|cc by|cc0|public domain/i.test(n.creditoRespaldo || "") || /wikimedia\.org/i.test(n.fotoRespaldo || "");
    if (n.fotoRespaldo && !deArchivo) {
      const real = await imagenComoDataUri(n.fotoRespaldo);
      if (real && (await fotoCorresponde(real, n.titulo, n.resumen ?? "")) !== false) {
        foto = real;
        credito = `Foto: ${n.creditoRespaldo || "fuente original"}`;
      }
    }
    if (!foto) throw new SinFotoReal();
  }
  if ((plantilla === "impacto" || plantilla === "portada") && !foto) {
    // 2026-12-21 (pedido del propietario: "la foto real, no cosas que nada que ver"):
    // 1) (arriba) la foto real de fuente oficial, con su crédito;
    // 2) foto de archivo / ilustrativa / Wikimedia SOLO si la IA la mira y dice que sí corresponde;
    // 3) la foto de la nota en el sitio (puede ser de otro medio: 2026-11-02 "solo que tengan foto"),
    //    si la IA no dice que no; si es de archivo, tiene que decir que sí;
    // 4) si nada pasa la revisión: postal sin foto (fondo QPV), nunca una foto que confunda.
    const resumen = n.resumen ?? "";
    const candidatos = (await fotosQueCorresponden(n.titulo, resumen)).slice(0, 4);
    for (const f of candidatos) {
      const uri = await imagenComoDataUri(f.url);
      if (!uri) continue;
      if ((await fotoCorresponde(uri, n.titulo, resumen)) !== true) continue;
      foto = uri;
      credito = f.credito.replace(/^(Fondo:\s*)?foto de archivo/i, "Foto de archivo");
      break;
    }
    if (!foto && n.fotoRespaldo) {
      const real = await imagenComoDataUri(n.fotoRespaldo);
      const deArchivo = /archivo|ilustrativa|wikimedia|cc by|cc0/i.test(n.creditoRespaldo || "");
      const veredicto = real ? await fotoCorresponde(real, n.titulo, resumen) : false;
      if (real && (deArchivo ? veredicto === true : veredicto !== false)) {
        foto = real;
        credito = `Foto: ${n.creditoRespaldo || "fuente original"}`;
      }
    }
    // Sin ninguna foto que corresponda: misma postal con fondo oscuro QPV.
  }
  if (!foto && plantilla === "foto") plantilla = "tarjeta";

  // Sin foto propia: foto de ARCHIVO de lo que trata la nota (si es un choque,
  // un choque; si es San Pancho, San Pancho), un poco difuminada de fondo.
  // Orden: búsqueda por tema con IA en Wikimedia → lugar del titular en el
  // banco propio → foto de la sección.
  let fondo: string | undefined;
  let creditoFondo: string | undefined;
  if (!foto && (plantilla === "tarjeta" || plantilla === "alerta")) {
    const candidatos = [
      await fotoDelTema(n.titulo, n.resumen ?? ""),
      fotoDeArchivo(n.titulo, ""),
      fotoFondo(n.titulo, n.resumen ?? "", c.etiqueta, CATEGORY_IMAGES, n.categoria),
    ].filter(Boolean) as { url: string; credito: string }[];
    for (const f of candidatos) {
      fondo = (await fondoDifuminado(f.url)) ?? undefined;
      if (fondo) {
        creditoFondo = f.credito.replace(/^Foto de archivo/, "Fondo: foto de archivo");
        break;
      }
    }
  }

  if (plantilla === "portada" && foto) foto = await fotoImpactante(foto);
  const portada = plantilla === "portada" ? await titularPortada(n.titulo.replace(/^(reporte|denuncia) ciudadan[oa]:\s*/i, ""), n.resumen ?? "") : null;

  return {
    plantilla,
    ...(portada ? { kicker: portada.kicker, resaltado: portada.resaltado, bajada: portada.bajada, zona: lugarDeLaNota(n.titulo, n.resumen ?? "") } : {}),
    // En reportes ciudadanos la etiqueta ya lo dice: el titular va sin el prefijo.
    titulo: n.titulo.replace(/^(reporte|denuncia) ciudadan[oa]:\s*/i, "").replace(/^./, (x) => x.toUpperCase()),
    etiqueta: n.etiqueta ?? c.etiqueta,
    llamado: n.llamado,
    patrocinio: n.patrocinio ? { nombre: n.patrocinio.nombre, logo: (await imagenComoDataUri(n.patrocinio.logo)) ?? undefined } : undefined,
    credito: credito ?? (credOficial ? `Fuente: ${credOficial}` : creditoFondo),
    fondo,
    tituloEn: (plantilla === "tarjeta" || plantilla === "foto" || plantilla === "impacto" || plantilla === "alerta") && !n.sinIngles && llevaIngles({ title: n.titulo, excerpt: n.resumen ?? "", articleUrl: "" }) ? (await titularEnIngles(n.titulo)) ?? undefined : undefined,
    foto: foto ?? undefined,
    detalle: n.detalle ?? (plantilla === "tarjeta" ? n.resumen : undefined),
    accion: c.tipo === "alerta" ? "Emergencias: 911" : undefined,
    logo: await dataUriDeAsset("qpv-logo-blanco.png", "image/png"),
    logoAzul: await dataUriDeAsset("qpv-logo-azul.png", "image/png"),
  };
}

async function renderElemento(el: React.ReactElement): Promise<Buffer> {
  fuentesCache ??= await cargarFuentes();
  const res = new ImageResponse(el, { width: ANCHO, height: ALTO, fonts: fuentesCache });
  return Buffer.from(await res.arrayBuffer());
}

export async function renderTarjeta(d: DatosTarjeta): Promise<Buffer> {
  return renderElemento(<Tarjeta {...d} />);
}

export function horaLocal(fecha = new Date()): string {
  return fecha.toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", hour12: false });
}

/** Anuncio "Manda tu reporte ciudadano" (pieza de campaña para Facebook). Nunca lanza. */
export async function crearPromoReporte(pat?: { nombre: string; logo: string } | null): Promise<string | null> {
  try {
    const QR = (await import("qrcode")).default;
    const qr = await QR.toDataURL(`${siteUrl()}/reporte`, { margin: 0, width: 300, color: { dark: "#0A1F3A", light: "#FFFFFF" } });
    const f = fotoFondo("calle colonia Vallarta", "", "COMUNIDAD", CATEGORY_IMAGES, "comunidad");
    const foto = (await fondoDifuminado(f.url)) ?? undefined;
    const patrocinio = pat ? { nombre: pat.nombre, logo: (await imagenComoDataUri(pat.logo)) ?? undefined } : undefined;
    const png = await renderElemento(<PromoReporte logo={await dataUriDeAsset("qpv-logo-blanco.png", "image/png")} qr={qr} foto={foto} patrocinio={patrocinio} />);
    return (await saveImageBlob(png, "image/png")).url;
  } catch (err) {
    console.error("[crearPromoReporte] Falló:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Postal amarilla de QPV al Volante (un incidente o una vialidad cargada). Nunca lanza. */
export async function crearReporteVial(d: Omit<DatosReporteVial, "logoAzul">): Promise<string | null> {
  try {
    const png = await renderElemento(<ReporteVial {...d} logoAzul={await dataUriDeAsset("qpv-logo-azul.png", "image/png")} />);
    return (await saveImageBlob(png, "image/png")).url;
  } catch (err) {
    console.error("[crearReporteVial] Falló:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Postal azul con el semáforo de las vialidades. Nunca lanza. */
export async function crearResumenVial(d: Omit<DatosResumenVial, "logo" | "patrocinio">, pat?: { nombre: string; logo: string } | null): Promise<string | null> {
  try {
    const patrocinio = pat ? { nombre: pat.nombre, logo: (await imagenComoDataUri(pat.logo)) ?? undefined } : undefined;
    const png = await renderElemento(<ResumenVial {...d} patrocinio={patrocinio} logo={await dataUriDeAsset("qpv-logo-blanco.png", "image/png")} />);
    return (await saveImageBlob(png, "image/png")).url;
  } catch (err) {
    console.error("[crearResumenVial] Falló:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Genera la tarjeta de una nota, la guarda en Netlify Blobs y devuelve su URL pública (/api/image/…). Nunca lanza. */
export async function crearTarjeta(n: NotaTarjeta): Promise<string | null> {
  // Regla (2026-10): nunca foto de otro medio. Sin foto propia (oficial o de
  // archivo que sí corresponde) sale la tarjeta tipográfica QPV, sin foto.
  try {
    const datos = await datosTarjeta(n);
    const png = await renderTarjeta(datos);
    const { url } = await saveImageBlob(png, "image/png");
    return url;
  } catch (err) {
    if (err instanceof SinFotoReal) {
      console.log(`[crearTarjeta] sin foto real, no sale a Facebook: ${n.titulo.slice(0, 80)}`);
      return null;
    }
    console.error("[crearTarjeta] Falló:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Tarjeta de mapa (QPV al Volante): punto en el mapa + titular + dato de retraso. Nunca lanza. */
export async function crearTarjetaMapa(n: { titulo: string; lugar: string; detalle?: string; lat: number; lon: number; etiqueta?: string; zoom?: number; patrocinio?: { nombre: string; logo: string } | null }): Promise<string | null> {
  try {
    const { armarMapa } = await import("./mapa");
    const mapa = await armarMapa(n.lat, n.lon, n.zoom ?? 15, { trafico: true });
    if (!mapa.tiles.length) return null; // sin mapa no hay imagen
    const png = await renderTarjeta({
      plantilla: "mapa",
      titulo: n.titulo,
      etiqueta: n.etiqueta ?? "QPV AL VOLANTE",
      lugar: n.lugar,
      detalle: n.detalle,
      credito: process.env.TOMTOM_API_KEY ? "Mapa y tráfico: © TomTom" : "Mapa: © OpenStreetMap",
      mapa,
      logo: await dataUriDeAsset("qpv-logo-blanco.png", "image/png"),
      patrocinio: n.patrocinio ? { nombre: n.patrocinio.nombre, logo: (await imagenComoDataUri(n.patrocinio.logo)) ?? undefined } : undefined,
    });
    return (await saveImageBlob(png, "image/png")).url;
  } catch (err) {
    console.error("[crearTarjetaMapa] Falló:", err instanceof Error ? err.message : err);
    return null;
  }
}
