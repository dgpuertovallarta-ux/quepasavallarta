/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- se dibuja con next/og (satori), no en el navegador */
// Plantillas de publicación QPV (1080 × 1350) para Facebook/Instagram.
// Compatible con next/og (satori): solo flexbox y estilos en línea — ver node_modules/next/dist/docs/01-app/03-api-reference/04-functions/image-response.md
import React from "react";

export const COLORES = { navy: "#0A1F3A", teal: "#14B8B0", red: "#D7262E", amber: "#FFC21A", white: "#FFFFFF" };
export const ANCHO = 1080;
export const ALTO = 1350;

export type Plantilla = "estandar" | "ultimahora" | "tarjeta" | "alerta" | "mapa" | "explicador" | "marco" | "foto" | "impacto" | "portada";

export type MapaTiles = {
  tiles: { src: string; x: number; y: number }[]; // posiciones en px dentro del área del mapa
  tamTile: number;
  pin: { x: number; y: number };
  overlay?: { src: string; x: number; y: number }[]; // capa de tráfico (TomTom), opcional
};

export type DatosTarjeta = {
  plantilla: Plantilla;
  titulo: string;
  etiqueta: string;          // "SEGURIDAD", "QPV AL VOLANTE", ...
  credito?: string;          // "Foto: SEAPAL Vallarta" / "Imagen de archivo"
  foto?: string;             // url o data URI
  fotoCirculo?: string;      // segundo ángulo para ÚLTIMA HORA
  detalle?: string;          // línea secundaria (tarjeta/alerta/mapa): horario, colonias, retraso
  accion?: string;           // alerta: "Emergencias: 911"
  lugar?: string;            // mapa: "Puente del Ameca"
  mapa?: MapaTiles;
  logo?: string;             // data URI del logo QPV en blanco; si falta, se usa el texto
  texto?: string;            // explicador: párrafo corto; las palabras entre **asteriscos** se resaltan
  lamina?: string;           // explicador: "1/5" para carruseles
  logoAzul?: string;         // explicador (fondo claro): logo QPV en azul
  fondo?: string;            // tarjeta sin foto: foto de archivo ya difuminada (data URI)
  tituloEn?: string;         // traducción del titular al inglés (va en chico debajo)
  llamado?: string;          // tarjeta sin foto: texto de abajo (por omisión "NOTA COMPLETA EN QUEPASAVTA.COM")
  patrocinio?: { nombre: string; logo?: string }; // "Presentado por" (data URI del logo)
  // portada (estilo "CAE «EL RUSO»"): titular corto, parte en amarillo y bajada.
  kicker?: string;           // "CAE “EL RUSO”"
  resaltado?: string;        // "“EL RUSO”"
  bajada?: string;           // "Lo vinculan con extorsiones y violencia en Puerto Vallarta"
  zona?: string;             // "PUERTO VALLARTA" (va en la etiqueta: "SEGURIDAD | PUERTO VALLARTA")
};

/** Palabras del kicker que caen dentro del texto resaltado (sin importar mayúsculas). */
export function indicesResaltado(kicker: string, resaltado?: string): Set<number> {
  const out = new Set<number>();
  if (!resaltado) return out;
  const K = kicker.toLocaleUpperCase("es-MX");
  const ini = K.indexOf(resaltado.toLocaleUpperCase("es-MX").trim());
  if (ini < 0) return out;
  const fin = ini + resaltado.trim().length;
  let pos = 0;
  kicker.split(/\s+/).forEach((w, i) => {
    const a = K.indexOf(w.toLocaleUpperCase("es-MX"), pos);
    const b = a + w.length;
    if (a < fin && b > ini) out.add(i);
    pos = b;
  });
  return out;
}

/** Tamaño de letra del kicker según su largo (siempre cabe en 2–3 renglones). */
export function tamKicker(t: string): number {
  const n = t.length;
  if (n <= 12) return 176;
  if (n <= 18) return 150;
  if (n <= 26) return 126;
  if (n <= 36) return 106;
  if (n <= 60) return 86;
  return 70;
}

/** Sello "Presentado por [logo]" del patrocinador de la sección. */
export function SelloPatrocinio({ p, top = 40, right = 40, maxLogo = 220, alto = 56 }: { p?: { nombre: string; logo?: string }; top?: number; right?: number; maxLogo?: number; alto?: number }) {
  if (!p) return null;
  return (
    <div style={{ position: "absolute", top, right, display: "flex", alignItems: "center", gap: 14, background: "#fff", borderRadius: 14, padding: "10px 16px", boxShadow: "0 6px 20px rgba(0,0,0,0.25)" }}>
      <div style={{ display: "flex", flexDirection: "column", color: "#0A1F3A", fontFamily: "Archivo", fontWeight: 800, fontSize: 15, letterSpacing: 1.5, lineHeight: 1.1 }}>
        <span>PRESENTADO</span>
        <span>POR</span>
      </div>
      {p.logo ? (
        <img src={p.logo} height={alto} style={{ height: alto, maxWidth: maxLogo, objectFit: "contain" }} />
      ) : (
        <div style={{ display: "flex", color: "#0A1F3A", fontFamily: "Archivo", fontWeight: 800, fontSize: 26 }}>{p.nombre}</div>
      )}
    </div>
  );
}

const F = { titular: "Archivo Narrow", base: "Archivo" };

// Color de acento por sección para la tarjeta sin foto.
const ACENTOS: Record<string, string> = {
  SEGURIDAD: COLORES.red,
  ACCIDENTE: "#F26B1D",
  "PROTECCIÓN CIVIL": COLORES.amber,
  "QPV AL VOLANTE": COLORES.amber,
  SERVICIOS: "#2E8BFF",
  GOBIERNO: "#8B6CFF",
  COMUNIDAD: COLORES.teal,
  "DENUNCIA CIUDADANA": COLORES.red,
  "REPORTE CIUDADANO": COLORES.red,
  "PUERTO VALLARTA": COLORES.teal,
  NOTICIAS: COLORES.teal,
};

function fechaCorta() {
  return new Date()
    .toLocaleDateString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", year: "numeric" })
    .replace(/\./g, "")
    .toUpperCase();
}

function recortar(t: string, max: number) {
  const s = t.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const corte = s.slice(0, max);
  return corte.slice(0, corte.lastIndexOf(" ")).replace(/[,;:.\s]+$/, "") + "…";
}

// Logo QPV (public/qpv-logo-blanco.png, proporción 900×383). Si no se pasa, se usa el texto.
function Logo({ logo, size = 40 }: { logo?: string; size?: number }) {
  if (logo) {
    const h = size * 1.5;
    return <img src={logo} width={Math.round((h * 900) / 383)} height={h} style={{ width: Math.round((h * 900) / 383), height: h }} />;
  }
  return (
    <div style={{ display: "flex", color: COLORES.white, fontFamily: F.titular, fontWeight: 700, fontSize: size * 1.05, letterSpacing: 0.5 }}>QPV</div>
  );
}

function Etiqueta({ texto, fondo = COLORES.teal, color = COLORES.white }: { texto: string; fondo?: string; color?: string }) {
  return (
    <div style={{ display: "flex", alignSelf: "flex-start", background: fondo, color, fontFamily: F.base, fontWeight: 800, fontSize: 28, letterSpacing: 3, padding: "10px 18px" }}>
      {texto}
    </div>
  );
}

// El tamaño del titular se ajusta al largo para que siempre quepa.
function tamTitular(t: string, base: number) {
  const n = t.length;
  if (n <= 50) return base * 1.12;
  if (n <= 75) return base;
  if (n <= 100) return base * 0.85;
  return base * 0.72;
}

// Titular en inglés: chico y proporcionado al español, en color más suave.
function TitularEn({ texto, size = 34 }: { texto?: string; size?: number }) {
  if (!texto) return null;
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 14, color: "rgba(255,255,255,0.78)", fontFamily: F.base, fontWeight: 500, fontSize: size, lineHeight: 1.25 }}>
      <div style={{ display: "flex", flexShrink: 0, marginTop: size * 0.18, background: "rgba(255,255,255,0.16)", color: "rgba(255,255,255,0.9)", fontWeight: 800, fontSize: size * 0.55, letterSpacing: 2, padding: "3px 8px" }}>EN</div>
      <div style={{ display: "flex" }}>{texto}</div>
    </div>
  );
}

/**
 * Palabras del titular que van resaltadas en rojo (plantilla "impacto"):
 * el primer nombre propio de lugar o institución (palabras con mayúscula
 * seguidas, sin contar la primera palabra) o, si no hay, la primera cifra.
 */
export function palabrasResaltadas(titulo: string): Set<number> {
  const ws = titulo.split(/\s+/);
  const conectores = /^(de|del|la|las|los|el|y)$/i;
  const mayus = (w: string) => /^[A-ZÁÉÍÓÚÑ¿¡"“]/.test(w) && !/^[A-ZÁÉÍÓÚÑ]{1,2}[.:]?$/.test(w);
  // Si el titular arranca con un nombre propio ("Protección Civil …"), ese no cuenta.
  let desde = 1;
  if (mayus(ws[0])) while (desde < ws.length && mayus(ws[desde])) desde++;
  for (let i = desde; i < ws.length; i++) {
    if (!mayus(ws[i])) continue;
    let j = i;
    // incluye "El Pitillal", "Bahía de Banderas", "Protección Civil"
    while (j + 1 < ws.length && (mayus(ws[j + 1]) || (conectores.test(ws[j + 1]) && j + 2 < ws.length && mayus(ws[j + 2])))) j++;
    if (j - i > 3) j = i + 3;
    return new Set(Array.from({ length: j - i + 1 }, (_, k) => i + k));
  }
  const n = ws.findIndex((w) => /\d/.test(w));
  return n >= 0 ? new Set([n]) : new Set();
}

function TitularResaltado({ texto, size }: { texto: string; size: number }) {
  const marcadas = palabrasResaltadas(texto);
  // Las palabras resaltadas van juntas (que "El Pitillal" no se parta en dos renglones).
  const trozos: { t: string; rojo: boolean }[] = [];
  texto.split(/\s+/).forEach((w, i) => {
    const rojo = marcadas.has(i);
    const ult = trozos[trozos.length - 1];
    if (rojo && ult?.rojo) ult.t += " " + w;
    else trozos.push({ t: w, rojo });
  });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", fontFamily: F.titular, fontWeight: 700, fontSize: size, lineHeight: 1.04, letterSpacing: -0.5 }}>
      {trozos.map((x, i) => (
        <span key={i} style={{ color: x.rojo ? "#FF3B45" : COLORES.white, marginRight: size * 0.24 }}>{x.t}</span>
      ))}
    </div>
  );
}

function Titular({ texto, base = 92 }: { texto: string; base?: number }) {
  return (
    <div style={{ display: "flex", color: COLORES.white, fontFamily: F.titular, fontWeight: 700, fontSize: tamTitular(texto, base), lineHeight: 1.02, letterSpacing: -0.5 }}>
      {texto}
    </div>
  );
}

const Credito = ({ t, style = {} }: { t?: string; style?: React.CSSProperties }) =>
  t ? <div style={{ display: "flex", color: "rgba(255,255,255,0.72)", fontFamily: F.base, fontWeight: 500, fontSize: 22, letterSpacing: 1, ...style }}>{t}</div> : null;

const Pie = ({ logo, barra = COLORES.teal, credito }: { logo?: string; barra?: string; credito?: string }) => (
  <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, display: "flex", flexDirection: "column" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", padding: "0 64px 36px 64px" }}>
      <Logo logo={logo} />
      <Credito t={credito ?? "quepasavta.com"} style={{ fontSize: 24 }} />
    </div>
    <div style={{ display: "flex", height: 8, background: barra }} />
  </div>
);

// Texto con palabras resaltadas tipo marcatextos: "La **TSA cobra 45 dólares** si no..."
function Resaltado({ texto, size, color, peso, fondo, colorResalte = COLORES.navy, familia = F.base }: { texto: string; size: number; color: string; peso: number; fondo: string; colorResalte?: string; familia?: string }) {
  const partes: { w: string; on: boolean }[] = [];
  texto.split("**").forEach((seg, i) => {
    const on = i % 2 === 1;
    seg.split(/\s+/).filter(Boolean).forEach((w, j) => {
      // la puntuación pegada (¿?.,:) se une a la palabra anterior para que nunca empiece renglón
      if (j === 0 && !on && /^[?.,:;!)]+$/.test(w) && partes.length) partes[partes.length - 1].w += w;
      else if (j === 0 && !on && /^[?.,:;!)]/.test(w) && partes.length) {
        const m = w.match(/^[?.,:;!)]+/)![0];
        partes[partes.length - 1].w += m;
        partes.push({ w: w.slice(m.length), on });
      } else partes.push({ w, on });
    });
  });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", fontFamily: familia, fontWeight: peso, fontSize: size, lineHeight: 1.15 }}>
      {partes.map((p, i) => (
        <span key={i} style={{ display: "flex", color: p.on ? colorResalte : color, background: p.on ? fondo : "transparent", padding: p.on ? `0 ${size * 0.14}px` : "0", marginRight: p.on && partes[i + 1]?.on ? 0 : size * 0.26, marginBottom: 6 }}>{p.w}</span>
      ))}
    </div>
  );
}

export function Tarjeta(d: DatosTarjeta) {
  const base: React.CSSProperties = { width: ANCHO, height: ALTO, display: "flex", position: "relative", background: COLORES.navy, overflow: "hidden" };

  if (d.plantilla === "estandar") {
    return (
      <div style={base}>
        {d.foto && <img src={d.foto} width={ANCHO} height={ALTO} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, objectFit: "cover" }} />}
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(6,16,32,0) 35%, rgba(6,16,32,0.8) 62%, rgba(6,16,32,0.97) 100%)" }} />
        <div style={{ position: "absolute", left: 64, right: 64, bottom: 160, display: "flex", flexDirection: "column", gap: 24 }}>
          <Etiqueta texto={d.etiqueta} />
          <Titular texto={d.titulo} />
          <Credito t={d.credito} />
        </div>
        <Pie logo={d.logo} />
      </div>
    );
  }

  if (d.plantilla === "ultimahora") {
    const altoFoto = 830;
    return (
      <div style={{ ...base, background: "#111" }}>
        {d.foto && <img src={d.foto} width={ANCHO} height={altoFoto} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: altoFoto, objectFit: "cover" }} />}
        <div style={{ position: "absolute", left: 0, right: 0, top: altoFoto, height: 8, display: "flex", background: COLORES.red }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: altoFoto + 8, bottom: 0, display: "flex", background: COLORES.navy }} />
        {d.fotoCirculo && (
          <div style={{ position: "absolute", right: 56, top: altoFoto - 330, width: 300, height: 300, borderRadius: 150, overflow: "hidden", border: "10px solid #fff", display: "flex" }}>
            <img src={d.fotoCirculo} width={300} height={300} style={{ width: 300, height: 300, objectFit: "cover" }} />
          </div>
        )}
        <div style={{ position: "absolute", left: 64, top: 40, display: "flex" }}><Logo logo={d.logo} size={34} /></div>
        <div style={{ position: "absolute", left: 64, right: 64, top: altoFoto + 48, display: "flex", flexDirection: "column", gap: 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            <div style={{ display: "flex", width: 70, height: 6, background: COLORES.red }} />
            <div style={{ display: "flex", color: COLORES.white, fontFamily: F.base, fontWeight: 900, fontSize: 44, letterSpacing: 4 }}>ÚLTIMA HORA</div>
            <div style={{ display: "flex", flexGrow: 1, height: 6, background: COLORES.red }} />
          </div>
          <Titular texto={d.titulo} base={70} />
        </div>
        <Credito t={d.credito} style={{ position: "absolute", right: 64, bottom: 34 }} />
      </div>
    );
  }

  if (d.plantilla === "tarjeta") {
    // Tarjeta tipográfica (nota sin foto propia, 2026-10): nunca foto de otro medio.
    // Color de acento según la sección, titular grande y el dato clave abajo.
    const acento = ACENTOS[d.etiqueta] ?? COLORES.teal;
    const detalle = d.detalle ? recortar(d.detalle, 170) : "";
    return (
      <div style={{ ...base, backgroundImage: `radial-gradient(circle at 90% 8%, ${acento}40, rgba(10,31,58,0) 50%), radial-gradient(circle at 0% 100%, rgba(20,184,176,0.18), rgba(10,31,58,0) 45%)` }}>
        {d.fondo && <img src={d.fondo} width={ANCHO} height={ALTO} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, objectFit: "cover" }} />}
        {d.fondo && (
          <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", backgroundImage: `linear-gradient(180deg, rgba(10,31,58,0.25) 0%, rgba(10,31,58,0.55) 30%, rgba(10,31,58,0.82) 60%, rgba(10,31,58,0.95) 100%), radial-gradient(circle at 90% 8%, ${acento}55, rgba(10,31,58,0) 50%)` }} />
        )}
        <div style={{ position: "absolute", left: 0, top: 0, width: 22, height: ALTO, display: "flex", background: acento }} />
        <div style={{ position: "absolute", left: 92, right: 72, top: 84, display: "flex", alignItems: "center", gap: 22 }}>
          <Etiqueta texto={d.etiqueta} fondo={acento} color={acento === COLORES.amber ? COLORES.navy : COLORES.white} />
          <div style={{ display: "flex", color: "rgba(255,255,255,0.6)", fontFamily: F.base, fontWeight: 800, fontSize: 26, letterSpacing: 3 }}>{fechaCorta()}</div>
        </div>
        <div style={{ position: "absolute", left: 92, right: 72, top: 200, bottom: 190, display: "flex", flexDirection: "column", justifyContent: "center", gap: 46 }}>
          <div style={{ display: "flex", width: 120, height: 10, background: acento }} />
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <Titular texto={d.titulo} base={d.tituloEn ? 100 : 110} />
            <TitularEn texto={d.tituloEn} size={d.titulo.length > 90 ? 32 : 38} />
          </div>
          {detalle && !(d.tituloEn && d.titulo.length > 95) && (
            <div style={{ display: "flex", borderLeft: `6px solid ${acento}`, paddingLeft: 28, color: "rgba(255,255,255,0.88)", fontFamily: F.base, fontWeight: 500, fontSize: 36, lineHeight: 1.35 }}>
              {detalle}
            </div>
          )}
        </div>
        <div style={{ position: "absolute", left: 92, bottom: 128, display: "flex", color: COLORES.white, fontFamily: F.base, fontWeight: 800, fontSize: 26, letterSpacing: 2 }}>
          {d.llamado ?? "NOTA COMPLETA EN QUEPASAVTA.COM"}
        </div>
        <Pie logo={d.logo} barra={acento} credito={d.credito ?? " "} />
        <SelloPatrocinio p={d.patrocinio} top={1150} right={60} maxLogo={160} alto={50} />
      </div>
    );
  }

  if (d.plantilla === "alerta") {
    return (
      <div style={base}>
        {(d.foto || d.fondo) && <img src={d.foto ?? d.fondo} width={ANCHO} height={ALTO} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, objectFit: "cover" }} />}
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(6,16,32,0.1) 20%, rgba(6,16,32,0.85) 60%, rgba(6,16,32,0.97) 100%)" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 110, display: "flex", alignItems: "center", gap: 22, padding: "0 64px", background: COLORES.amber }}>
          <svg width="58" height="52" viewBox="0 0 58 52"><path d="M29 2 L56 50 H2 Z" fill={COLORES.navy} /><rect x="26" y="18" width="6" height="17" fill={COLORES.amber} /><rect x="26" y="39" width="6" height="6" fill={COLORES.amber} /></svg>
          <div style={{ display: "flex", color: COLORES.navy, fontFamily: F.base, fontWeight: 900, fontSize: 42, letterSpacing: 3 }}>ALERTA · {d.etiqueta}</div>
        </div>
        <div style={{ position: "absolute", left: 64, right: 64, bottom: 160, display: "flex", flexDirection: "column", gap: 26 }}>
          <Titular texto={d.titulo} base={94} />
          <TitularEn texto={d.tituloEn} size={34} />
          {d.detalle && <div style={{ display: "flex", color: COLORES.white, fontFamily: F.base, fontWeight: 500, fontSize: 32 }}>{d.detalle}</div>}
          {d.accion && <div style={{ display: "flex", alignSelf: "flex-start", background: COLORES.amber, color: COLORES.navy, fontFamily: F.base, fontWeight: 800, fontSize: 30, padding: "10px 18px" }}>{d.accion}</div>}
        </div>
        <Pie logo={d.logo} barra={COLORES.amber} credito={d.credito} />
      </div>
    );
  }

  if (d.plantilla === "explicador") {
    // Estilo explicador (referencia AJ+): fondo claro, foto encuadrada y palabras clave resaltadas. Ideal para carruseles.
    const crema = "#F4EFE4";
    return (
      <div style={{ ...base, background: crema }}>
        <div style={{ position: "absolute", left: 64, right: 64, top: 64, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", background: COLORES.navy, color: COLORES.white, fontFamily: F.base, fontWeight: 800, fontSize: 26, letterSpacing: 3, padding: "8px 16px" }}>{d.etiqueta}</div>
          {d.lamina && <div style={{ display: "flex", color: COLORES.navy, fontFamily: F.base, fontWeight: 800, fontSize: 28 }}>{d.lamina}</div>}
        </div>
        <div style={{ position: "absolute", left: 64, right: 64, top: 150, display: "flex" }}>
          <Resaltado texto={d.titulo} size={tamTitular(d.titulo.replace(/\*/g, ""), 76)} color={COLORES.navy} peso={700} fondo={COLORES.amber} familia={F.titular} />
        </div>
        {d.foto && (
          <div style={{ position: "absolute", left: 64, right: 64, top: 520, height: 470, display: "flex", overflow: "hidden", border: `6px solid ${COLORES.navy}` }}>
            <img src={d.foto} width={940} height={460} style={{ width: 940, height: 460, objectFit: "cover" }} />
          </div>
        )}
        {d.texto && (
          <div style={{ position: "absolute", left: 64, right: 64, top: d.foto ? 1020 : 560, display: "flex" }}>
            <Resaltado texto={d.texto} size={34} color={COLORES.navy} peso={500} fondo={COLORES.amber} />
          </div>
        )}
        <div style={{ position: "absolute", left: 64, right: 64, bottom: 40, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          {d.logoAzul ? <img src={d.logoAzul} width={141} height={60} style={{ width: 141, height: 60 }} /> : <div style={{ display: "flex", color: COLORES.navy, fontFamily: F.titular, fontWeight: 700, fontSize: 36 }}>QPV</div>}
          {d.credito && <div style={{ display: "flex", color: "rgba(10,31,58,0.6)", fontFamily: F.base, fontWeight: 500, fontSize: 22 }}>{d.credito}</div>}
        </div>
      </div>
    );
  }

  if (d.plantilla === "impacto") {
    // Estilo "noticiero en redes" (2026-10-31): foto a todo el cuadro, degradado
    // oscuro, etiqueta roja, titular grande con el lugar resaltado en rojo.
    const tam = tamTitular(d.titulo, d.tituloEn ? 70 : 80);
    const rojo = COLORES.red;
    return (
      <div style={base}>
        {d.foto ? (
          <img src={d.foto} width={ANCHO} height={ALTO} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, objectFit: "cover" }} />
        ) : (
          // Sin foto que corresponda a la nota: fondo oscuro liso con un brillo rojo tenue.
          <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", background: "#0B1626", backgroundImage: "radial-gradient(circle at 85% 18%, rgba(215,38,46,0.28), rgba(11,22,38,0) 55%), radial-gradient(circle at 10% 95%, rgba(20,184,176,0.14), rgba(11,22,38,0) 50%)" }} />
        )}
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: 260, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(6,16,32,0.7), rgba(6,16,32,0))" }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(6,16,32,0) 32%, rgba(6,16,32,0.78) 56%, rgba(6,16,32,0.97) 78%, #061020 100%)" }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: 16, height: ALTO, display: "flex", background: rojo }} />
        <div style={{ position: "absolute", left: 60, top: 48, display: "flex" }}><Logo logo={d.logo} size={38} /></div>
        {!d.patrocinio && (
          <div style={{ position: "absolute", right: 48, top: 58, display: "flex", color: "rgba(255,255,255,0.9)", fontFamily: F.base, fontWeight: 800, fontSize: 22, letterSpacing: 2, border: "2px solid rgba(255,255,255,0.55)", padding: "8px 14px" }}>{fechaCorta()}</div>
        )}
        <div style={{ position: "absolute", left: 64, right: 64, bottom: 170, display: "flex", flexDirection: "column", gap: 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
            <div style={{ display: "flex", background: rojo, color: COLORES.white, fontFamily: F.base, fontWeight: 900, fontSize: 30, letterSpacing: 3, padding: "12px 22px" }}>{d.etiqueta}</div>
            <div style={{ display: "flex", width: 14, height: 58, background: COLORES.white }} />
          </div>
          <TitularResaltado texto={d.titulo} size={tam} />
          <TitularEn texto={d.tituloEn} size={d.titulo.length > 80 ? 26 : 30} />
        </div>
        <div style={{ position: "absolute", left: 64, right: 64, bottom: 118, height: 3, display: "flex", background: "rgba(255,255,255,0.22)" }} />
        <div style={{ position: "absolute", left: 64, right: 64, bottom: 48, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ display: "flex", background: COLORES.white, color: COLORES.navy, fontFamily: F.base, fontWeight: 900, fontSize: 22, letterSpacing: 2, padding: "8px 14px" }}>NOTA COMPLETA</div>
            <div style={{ display: "flex", color: COLORES.white, fontFamily: F.base, fontWeight: 800, fontSize: 28 }}>quepasavta.com</div>
          </div>
          {d.credito && <div style={{ display: "flex", color: "rgba(255,255,255,0.62)", fontFamily: F.base, fontWeight: 500, fontSize: 19 }}>{d.credito.replace(/\s*·\s*CC[^·]*|\s*·\s*Wikimedia/gi, "").slice(0, 34)}</div>}
        </div>
        <SelloPatrocinio p={d.patrocinio} top={40} right={40} />
      </div>
    );
  }

  if (d.plantilla === "portada") {
    // Estilo portada de noticiero (2026-12-19, referencia "CAE «EL RUSO»"):
    // foto real a todo el cuadro, etiqueta roja "SECCIÓN | LUGAR", titular corto
    // enorme en mayúsculas con la parte clave en amarillo, bajada blanca y barra
    // azul abajo con el logo QPV. La foto siempre es real (con su crédito).
    const kicker = (d.kicker || d.titulo).toLocaleUpperCase("es-MX");
    const tam = tamKicker(kicker);
    const marcadas = indicesResaltado(kicker, d.resaltado);
    const sombra = "0 4px 22px rgba(0,0,0,0.65)";
    const altoBarra = 132;
    const bajada = d.bajada ? recortar(d.bajada, 95) : "";
    const tamBajada = bajada.length > 60 ? 50 : 58;
    // Las palabras resaltadas van juntas para que no se partan en dos renglones.
    const trozos: { t: string; on: boolean }[] = [];
    kicker.split(/\s+/).forEach((w, i) => {
      const on = marcadas.has(i);
      const ult = trozos[trozos.length - 1];
      if (on && ult?.on) ult.t += " " + w;
      else trozos.push({ t: w, on });
    });
    return (
      <div style={base}>
        {d.foto ? (
          <img src={d.foto} width={ANCHO} height={ALTO} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, objectFit: "cover" }} />
        ) : (
          <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", background: "#0B1626", backgroundImage: "radial-gradient(circle at 80% 75%, rgba(215,38,46,0.30), rgba(11,22,38,0) 55%), radial-gradient(circle at 10% 10%, rgba(20,184,176,0.14), rgba(11,22,38,0) 50%)" }} />
        )}
        {/* Sombra arriba (para el texto) y abajo (para la barra) */}
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(6,16,32,0.92) 0%, rgba(6,16,32,0.78) 26%, rgba(6,16,32,0.35) 46%, rgba(6,16,32,0) 60%, rgba(6,16,32,0) 78%, rgba(6,16,32,0.55) 100%)" }} />
        <div style={{ position: "absolute", left: 64, right: 64, top: 120, display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ display: "flex", alignSelf: "flex-start", background: COLORES.red, color: COLORES.white, fontFamily: F.titular, fontWeight: 700, fontSize: 38, letterSpacing: 1, padding: "8px 18px 6px", boxShadow: "0 4px 14px rgba(0,0,0,0.35)" }}>
            {d.zona && d.zona !== d.etiqueta ? `${d.etiqueta} | ${d.zona}` : d.etiqueta}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", fontFamily: F.titular, fontWeight: 700, fontSize: tam, lineHeight: 0.96, letterSpacing: -1, textShadow: sombra }}>
            {trozos.map((x, i) => (
              <span key={i} style={{ color: x.on ? COLORES.amber : COLORES.white, marginRight: tam * 0.22 }}>{x.t}</span>
            ))}
          </div>
          {bajada && (
            <div style={{ display: "flex", color: COLORES.white, fontFamily: F.titular, fontWeight: 700, fontSize: tamBajada, lineHeight: 1.1, textShadow: sombra, maxWidth: 900 }}>{bajada}</div>
          )}
        </div>
        {/* Barra azul con el logo */}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: altoBarra, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 56px", background: "rgba(10,31,58,0.88)", borderTop: `5px solid ${COLORES.red}` }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 560 }}>
            <div style={{ display: "flex", color: COLORES.white, fontFamily: F.base, fontWeight: 800, fontSize: 24, letterSpacing: 2 }}>{fechaCorta()}</div>
            {d.credito && <div style={{ display: "flex", color: "rgba(255,255,255,0.7)", fontFamily: F.base, fontWeight: 500, fontSize: 20 }}>{d.credito.replace(/\s*·\s*CC[^·]*|\s*·\s*Wikimedia/gi, "").slice(0, 48)}</div>}
          </div>
          <Logo logo={d.logo} size={46} />
        </div>
        <SelloPatrocinio p={d.patrocinio} top={40} right={40} />
      </div>
    );
  }

  if (d.plantilla === "foto") {
    // Foto real arriba y franja azul QPV abajo con sección y titular (2026-10).
    const altoFoto = 860;
    const colorSeccion = d.etiqueta === "DENUNCIA CIUDADANA" || d.etiqueta === "REPORTE CIUDADANO" || d.etiqueta === "SEGURIDAD" || d.etiqueta === "ALERTA" || d.etiqueta === "ÚLTIMA HORA" ? COLORES.red : d.etiqueta === "QPV AL VOLANTE" || d.etiqueta === "TRÁNSITO" ? COLORES.amber : COLORES.teal;
    const texto = colorSeccion === COLORES.amber ? COLORES.navy : COLORES.white;
    return (
      <div style={base}>
        {d.foto && <img src={d.foto} width={ANCHO} height={altoFoto} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: altoFoto, objectFit: "cover" }} />}
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: 220, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(6,16,32,0.55), rgba(6,16,32,0))" }} />
        <div style={{ position: "absolute", left: 56, top: 44, display: "flex" }}><Logo logo={d.logo} size={40} /></div>
        {d.credito && (
          <div style={{ position: "absolute", right: 24, top: altoFoto - 44, display: "flex", background: "rgba(6,16,32,0.6)", color: "rgba(255,255,255,0.85)", fontFamily: F.base, fontWeight: 500, fontSize: 20, padding: "5px 12px" }}>{d.credito}</div>
        )}
        <div style={{ position: "absolute", left: 0, right: 0, top: altoFoto, height: 10, display: "flex", background: colorSeccion }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: altoFoto + 10, bottom: 0, display: "flex", background: COLORES.navy, backgroundImage: "radial-gradient(circle at 92% 110%, rgba(20,184,176,0.22), rgba(10,31,58,0) 55%)" }} />
        <div style={{ position: "absolute", left: 64, right: 64, top: altoFoto + 44, display: "flex", flexDirection: "column", gap: 22 }}>
          <Etiqueta texto={d.etiqueta} fondo={colorSeccion} color={texto} />
          <Titular texto={d.titulo} base={d.tituloEn ? 68 : 78} />
          <TitularEn texto={d.tituloEn} size={d.titulo.length > 80 ? 26 : 30} />
        </div>
        <div style={{ position: "absolute", right: 64, bottom: 40, display: "flex", color: "rgba(255,255,255,0.7)", fontFamily: F.base, fontWeight: 800, fontSize: 24, letterSpacing: 1 }}>quepasavta.com</div>
        <SelloPatrocinio p={d.patrocinio} top={36} right={36} />
      </div>
    );
  }

  if (d.plantilla === "marco") {
    // Estilo marco (referencia Uno TV): foto completa, marco blanco fino, franja de color lateral, titular en mayúsculas.
    return (
      <div style={base}>
        {d.foto && <img src={d.foto} width={ANCHO} height={ALTO} style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, objectFit: "cover" }} />}
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: ALTO, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(6,16,32,0) 45%, rgba(6,16,32,0.88) 78%)" }} />
        <div style={{ position: "absolute", left: 40, top: 40, right: 76, bottom: 40, display: "flex", border: "3px solid rgba(255,255,255,0.9)" }} />
        <div style={{ position: "absolute", right: 0, top: 0, width: 36, height: ALTO, display: "flex", background: COLORES.teal }} />
        <div style={{ position: "absolute", left: 88, right: 130, bottom: 150, display: "flex", color: COLORES.white, fontFamily: F.titular, fontWeight: 700, fontSize: tamTitular(d.titulo, 78), lineHeight: 1.02, textTransform: "uppercase" }}>{d.titulo}</div>
        <div style={{ position: "absolute", left: 88, bottom: 76, display: "flex" }}><Logo logo={d.logo} size={30} /></div>
        <Credito t={d.credito} style={{ position: "absolute", right: 130, bottom: 84 }} />
      </div>
    );
  }

  // mapa
  const altoMapa = 760;
  const m = d.mapa;
  return (
    <div style={base}>
      <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: altoMapa, display: "flex", overflow: "hidden", background: "#dfe3e8" }}>
        {m?.tiles.map((t, i) => (
          <img key={"t" + i} src={t.src} width={m.tamTile} height={m.tamTile} style={{ position: "absolute", left: t.x, top: t.y, width: m.tamTile, height: m.tamTile }} />
        ))}
        {m?.overlay?.map((t, i) => (
          <img key={"o" + i} src={t.src} width={m.tamTile} height={m.tamTile} style={{ position: "absolute", left: t.x, top: t.y, width: m.tamTile, height: m.tamTile }} />
        ))}
        <div style={{ position: "absolute", left: 0, top: 0, width: ANCHO, height: altoMapa, display: "flex", background: "rgba(10,31,58,0.12)" }} />
        {m && (
          <div style={{ position: "absolute", left: m.pin.x - 60, top: m.pin.y - 60, width: 120, height: 120, borderRadius: 60, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(215,38,46,0.25)" }}>
            <div style={{ width: 44, height: 44, borderRadius: 22, display: "flex", background: COLORES.red, border: "8px solid #fff" }} />
          </div>
        )}
        {d.lugar && (
          <div style={{ position: "absolute", left: 64, top: 56, display: "flex", background: COLORES.white, color: COLORES.navy, fontFamily: F.base, fontWeight: 800, fontSize: 30, padding: "12px 20px" }}>
            {d.lugar}
          </div>
        )}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: altoMapa, height: 8, display: "flex", background: COLORES.red }} />
      <div style={{ position: "absolute", left: 64, right: 64, top: altoMapa + 50, display: "flex", flexDirection: "column", gap: 22 }}>
        <Etiqueta texto={d.etiqueta} fondo={d.etiqueta === "QPV AL VOLANTE" ? COLORES.amber : COLORES.teal} color={d.etiqueta === "QPV AL VOLANTE" ? COLORES.navy : COLORES.white} />
        <Titular texto={d.titulo} base={72} />
        {d.detalle && <div style={{ display: "flex", color: COLORES.teal, fontFamily: F.base, fontWeight: 800, fontSize: 32 }}>{d.detalle}</div>}
      </div>
      <Pie logo={d.logo} credito={d.credito} />
      <SelloPatrocinio p={d.patrocinio} top={50} right={40} />
    </div>
  );
}
