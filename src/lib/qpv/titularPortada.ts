/**
 * Titular de portada para la postal "portada" (2026-12-19, estilo "CAE «EL RUSO»"):
 *   - kicker:    titular corto y contundente, en mayúsculas (máx. ~32 caracteres)
 *   - resaltado: la parte del kicker que va en amarillo (nombre, lugar o cifra)
 *   - bajada:    una línea que completa la idea (máx. ~75 caracteres)
 *
 * Lo arma Gemini SOLO con el titular y el resumen de la nota (nunca agrega datos).
 * Si no hay IA o la respuesta no sirve, se arma con reglas simples. Nunca lanza.
 */
import { GoogleGenAI } from "@google/genai";
import { conGemini, cuotaAgotada, CuotaAgotadaError } from "./cuotaGemini";
import { palabrasResaltadas } from "@/components/social/Tarjeta";

export type TitularPortada = { kicker: string; resaltado?: string; bajada?: string };

const cache = new Map<string, TitularPortada>();

const MAX_KICKER = 34;
const MAX_BAJADA = 80;

const SISTEMA = `Eres editor de portada de "Qué Pasa Vallarta", un medio local de Puerto Vallarta.
Con el TITULAR y el RESUMEN de una nota, escribe el texto de la imagen para Facebook, al estilo de un noticiero:
El objetivo es que la gente se detenga al ver la imagen en su feed: el kicker tiene que pegar como portada de periódico,
con el hecho más fuerte y concreto de la nota (quién, qué o cuánto), nunca algo genérico como "NUEVA INFORMACIÓN" o "IMPORTANTE AVISO".
- "kicker": titular corto y contundente en español, de 2 a 5 palabras, MÁXIMO ${MAX_KICKER} caracteres. Verbo en presente ("CAE", "CIERRAN", "SUBE", "LLEGA"). Sin punto final.
- "resaltado": copia EXACTA de una parte del kicker que va en amarillo: el alias o nombre entre comillas, el lugar o la cifra clave. Si nada destaca, cadena vacía.
- "bajada": una sola línea que completa la idea, MÁXIMO ${MAX_BAJADA} caracteres, en minúsculas normales (no todo en mayúsculas), con el lugar si cabe.
Reglas estrictas:
- Usa SOLO hechos que estén en el titular o el resumen. No inventes nombres, cifras, lugares ni motivos.
- En detenciones o delitos nunca afirmes culpabilidad: usa "lo vinculan", "presunto", "señalado por", como diga la fuente.
- Nada de signos de exclamación, emojis ni adjetivos sensacionalistas ("brutal", "terrible").
- En notas de víctimas, menores o muertes: tono sobrio, sin resaltado.
Responde SOLO con JSON: {"kicker":"...","resaltado":"...","bajada":"..."}`;

/** Respaldo sin IA: lo que va antes de ":" es el kicker y lo de después la bajada. */
export function titularPortadaSimple(titulo: string): TitularPortada {
  const t = titulo.replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "");
  const m = t.match(/^(.{4,40}?):\s+(.{10,})$/);
  if (m) {
    const kicker = m[1];
    return { kicker, resaltado: resaltadoPorReglas(kicker), bajada: recortarBajada(m[2]) };
  }
  // Sin dos partes: todo el titular va como kicker (la plantilla achica la letra).
  return { kicker: t, resaltado: resaltadoPorReglas(t) };
}

function resaltadoPorReglas(t: string): string | undefined {
  const comillas = t.match(/["“«][^"”»]{2,24}["”»]/);
  if (comillas) return comillas[0];
  const ws = t.split(/\s+/);
  const idx = [...palabrasResaltadas(t)].sort((a, b) => a - b);
  return idx.length ? idx.map((i) => ws[i]).join(" ") : undefined;
}

function recortarBajada(s: string): string {
  const b = s.replace(/\s+/g, " ").trim();
  if (b.length <= MAX_BAJADA) return b.charAt(0).toUpperCase() + b.slice(1);
  const corte = b.slice(0, MAX_BAJADA);
  return (corte.slice(0, corte.lastIndexOf(" ")).replace(/[,;:\s]+$/, "") + "…").replace(/^./, (x) => x.toUpperCase());
}

/** Revisa que la respuesta de la IA cumpla las reglas; si no, null. */
export function validarPortada(x: unknown, titulo: string, resumen: string): TitularPortada | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const kicker = typeof o.kicker === "string" ? o.kicker.replace(/\s+/g, " ").trim().replace(/[.!¡]+/g, "") : "";
  if (!kicker || kicker.length > MAX_KICKER + 4) return null;
  let resaltado = typeof o.resaltado === "string" ? o.resaltado.trim() : "";
  if (resaltado && !kicker.toLocaleUpperCase("es-MX").includes(resaltado.toLocaleUpperCase("es-MX"))) resaltado = "";
  let bajada = typeof o.bajada === "string" ? o.bajada.replace(/\s+/g, " ").trim().replace(/[!¡]+/g, "") : "";
  if (bajada.length > MAX_BAJADA + 10) bajada = recortarBajada(bajada);
  // Las cifras del kicker y la bajada tienen que venir de la nota (no se inventan datos).
  const fuente = `${titulo} ${resumen}`;
  const cifras = `${kicker} ${bajada}`.match(/\d[\d.,]*/g) ?? [];
  if (cifras.some((n) => !fuente.includes(n.replace(/[.,]$/, "")))) return null;
  return { kicker, resaltado: resaltado || undefined, bajada: bajada || undefined };
}

export async function titularPortada(titulo: string, resumen = ""): Promise<TitularPortada> {
  const clave = `${titulo}\n${resumen}`;
  if (cache.has(clave)) return cache.get(clave)!;
  const simple = titularPortadaSimple(titulo);
  if (!process.env.GEMINI_API_KEY || cuotaAgotada()) return simple;
  try {
    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const { valor: res } = await conGemini((model) =>
      Promise.race([
        client.models.generateContent({
          model,
          contents: `TITULAR: ${titulo}\nRESUMEN: ${resumen || "(sin resumen)"}`,
          config: { systemInstruction: SISTEMA, maxOutputTokens: 4096, temperature: 0.3, responseMimeType: "application/json" },
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("tiempo agotado")), 15000)),
      ])
    );
    const texto = (res.text || "").trim().replace(/^```(json)?|```$/g, "");
    const ok = validarPortada(JSON.parse(texto), titulo, resumen);
    const out = ok ?? simple;
    cache.set(clave, out);
    return out;
  } catch (err) {
    if (!(err instanceof CuotaAgotadaError)) console.error("[titularPortada] falló, uso el respaldo:", err instanceof Error ? err.message : err);
    return simple;
  }
}

/** Lugar para la etiqueta "SEGURIDAD | PUERTO VALLARTA" según de dónde es la nota. */
export function lugarDeLaNota(titulo: string, resumen = ""): string {
  const t = `${titulo} ${resumen}`;
  if (/bucer[ií]as|nuevo vallarta|valle de banderas|mezcales|jarretaderas|san jos[eé] del valle|punta de? mita|sayulita|san pancho|bah[ií]a de banderas|nayarit/i.test(t)) return "BAHÍA DE BANDERAS";
  if (/cabo corrientes|el tuito|yelapa/i.test(t)) return "CABO CORRIENTES";
  if (/\bjalisco\b/i.test(t) && !/vallarta/i.test(t)) return "JALISCO";
  return "PUERTO VALLARTA";
}
