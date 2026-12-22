/**
 * ¿La foto corresponde a la nota? (2026-12-21, pedido del propietario)
 *
 * Salían postales con fotos que no tenían nada que ver (una ambulancia para la
 * revisión de un puente, un señor dormido en una lancha para una posada de
 * abuelitos). Antes de usar una foto de archivo / ilustrativa / de Wikimedia,
 * Gemini la MIRA junto con el titular y dice si de verdad la ilustra.
 *
 * Si no hay IA (sin llave o sin cuota) se responde "no se pudo revisar" (null):
 * quien llama decide (las fotos de archivo sin revisar NO se usan).
 */
import { GoogleGenAI } from "@google/genai";
import { conGemini, cuotaAgotada } from "./cuotaGemini";

const SISTEMA = `Eres editor de fotografía de "Qué Pasa Vallarta", un noticiero local de Puerto Vallarta, México.
Te doy el TITULAR y RESUMEN de una nota y una FOTO candidata para ilustrarla en Facebook.
Responde "SI" solo si la foto muestra claramente lo mismo de lo que trata la nota: el mismo tipo de lugar, obra, objeto, servicio o hecho
(ej. un puente para una nota de un puente; adultos mayores o una posada para una posada de abuelitos; una calle inundada para una inundación).
Responde "NO" si:
- muestra algo distinto o solo relacionado de lejos (ej. una ambulancia para una nota de un puente; una lancha en una playa para un evento social),
- muestra personas en una situación que no es la de la nota o que podría confundirse con una víctima o con los protagonistas,
- es claramente de otro país o región que no se parece a Vallarta cuando la nota habla de un lugar de Vallarta,
- es una foto de mala calidad, un mapa, un logotipo, un documento o una imagen con mucho texto.
En la duda, "NO": es mejor publicar sin foto que con una foto que confunda.
Responde solo SI o NO.`;

const cache = new Map<string, boolean | null>();

/** true = sí corresponde · false = no corresponde · null = no se pudo revisar. */
export async function fotoCorresponde(dataUri: string, titulo: string, resumen = ""): Promise<boolean | null> {
  const clave = `${titulo}\n${dataUri.length}:${dataUri.slice(-80)}`;
  if (cache.has(clave)) return cache.get(clave)!;
  if (!process.env.GEMINI_API_KEY || cuotaAgotada()) return null;
  const m = dataUri.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  try {
    // Foto chica para la revisión (rápido y barato).
    const sharp = (await import("sharp")).default;
    const chica = await sharp(Buffer.from(m[2], "base64")).rotate().resize(640, 640, { fit: "inside" }).jpeg({ quality: 78 }).toBuffer();
    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const { valor: res } = await conGemini((model) =>
      Promise.race([
        client.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                { text: `TITULAR: ${titulo}\nRESUMEN: ${resumen || "(sin resumen)"}` },
                { inlineData: { mimeType: "image/jpeg", data: chica.toString("base64") } },
              ],
            },
          ],
          config: { systemInstruction: SISTEMA, maxOutputTokens: 1024, temperature: 0 },
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("tiempo agotado")), 30000)),
      ])
    );
    const r = (res.text || "").trim().toUpperCase();
    const ok = r.startsWith("SI") || r.startsWith("SÍ") ? true : r.startsWith("NO") ? false : null;
    cache.set(clave, ok);
    console.log(`[fotoCorresponde] ${ok === true ? "SÍ" : ok === false ? "NO" : "?"} · ${titulo.slice(0, 70)}`);
    return ok;
  } catch (err) {
    console.error("[fotoCorresponde] no se pudo revisar:", err instanceof Error ? err.message : err);
    return null;
  }
}
