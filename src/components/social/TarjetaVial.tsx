/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- se dibuja con next/og (satori), no en el navegador */
// QPV al Volante — postales de tráfico (1080 × 1350) para Facebook/Instagram.
//   - ReporteVial: postal amarilla de un incidente o vialidad cargada, al momento.
//   - ResumenVial: postal azul con el semáforo de las vialidades (8:00, 14:00, 18:00).
// Compatible con next/og (satori): solo flexbox y estilos en línea.
import React from "react";
import { ANCHO, ALTO, COLORES, SelloPatrocinio } from "./Tarjeta";

const F = { titular: "Archivo Narrow", base: "Archivo" };
// La fuente no trae la flecha "→": se escribe con palabras.
const txt = (t: string) => t.replace(/\s*→\s*/g, " hacia ");
const SEMAFORO = { rojo: COLORES.red, ambar: COLORES.amber, verde: "#1E9E5A" } as const;
export type Semaforo = keyof typeof SEMAFORO;

export type DatosReporteVial = {
  hora: string; // "17:20"
  tipo: string; // "CHOQUE", "TRÁFICO PESADO", "CIERRE"…
  tipoColor?: Semaforo;
  titulo: string;
  lugar?: string;
  datos: { k: string; v: string }[]; // hasta 4
  fuente: string; // "Monitor QPV al Volante · TomTom"
  logoAzul?: string;
};

export type DatosResumenVial = {
  hora: string;
  titulo: string;
  sub: string;
  items: { hora?: string; sem: Semaforo; t: string; d?: string }[]; // hasta 4
  fuente: string;
  logo?: string;
  patrocinio?: { nombre: string; logo?: string };
};

function Logo({ src, color, alto = 90 }: { src?: string; color: string; alto?: number }) {
  const h = alto;
  const w = Math.round((h * 900) / 383);
  if (src) return <img src={src} width={w} height={h} style={{ width: w, height: h }} />;
  return <div style={{ display: "flex", color, fontFamily: F.titular, fontWeight: 700, fontSize: 64 }}>QPV</div>;
}

function tamTitular(t: string) {
  const n = t.length;
  if (n <= 32) return 100;
  if (n <= 50) return 88;
  if (n <= 70) return 74;
  return 62;
}

function Ola({ color }: { color: string }) {
  return <div style={{ position: "absolute", right: -160, bottom: -260, width: 900, height: 600, borderRadius: 450, background: color, display: "flex" }} />;
}

export function ReporteVial(d: DatosReporteVial) {
  const navy = COLORES.navy;
  return (
    <div style={{ width: ANCHO, height: ALTO, display: "flex", flexDirection: "column", position: "relative", overflow: "hidden", background: COLORES.amber, color: navy, padding: 72, fontFamily: F.base }}>
      <Ola color="rgba(10,31,58,0.07)" />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", background: navy, color: COLORES.amber, fontFamily: F.titular, fontWeight: 700, fontSize: 34, letterSpacing: 2, padding: "12px 22px" }}>QPV AL VOLANTE · REPORTE VIAL</div>
        <div style={{ display: "flex", fontWeight: 900, fontSize: 58 }}>{d.hora}</div>
      </div>
      <div style={{ display: "flex", alignSelf: "flex-start", alignItems: "center", marginTop: 60, background: SEMAFORO[d.tipoColor ?? "rojo"], color: d.tipoColor === "ambar" ? navy : "#fff", fontWeight: 900, fontSize: 40, letterSpacing: 1.5, padding: "12px 26px" }}>
        <div style={{ display: "flex", width: 18, height: 18, borderRadius: 9, background: d.tipoColor === "ambar" ? navy : "#fff", marginRight: 16 }} />
        {d.tipo}
      </div>
      <div style={{ display: "flex", marginTop: 34, fontWeight: 900, fontSize: tamTitular(d.titulo), lineHeight: 0.98, textTransform: "uppercase" }}>{txt(d.titulo)}</div>
      {d.lugar && (
        <div style={{ display: "flex", marginTop: 30, fontWeight: 800, fontSize: 40, lineHeight: 1.15 }}>
          <div style={{ display: "flex", width: 30, height: 30, borderRadius: 15, background: navy, marginTop: 8, marginRight: 18, flexShrink: 0 }} />
          <div style={{ display: "flex" }}>{txt(d.lugar)}</div>
        </div>
      )}
      {d.datos.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", marginTop: 36, borderTop: `5px solid ${navy}`, paddingTop: 22 }}>
          {d.datos.slice(0, 4).map((x) => (
            <div key={x.k} style={{ display: "flex", flexDirection: "column", width: "50%", paddingRight: 30, marginTop: 14 }}>
              <div style={{ display: "flex", fontFamily: F.titular, fontWeight: 700, fontSize: 28, letterSpacing: 2, opacity: 0.75 }}>{x.k.toUpperCase()}</div>
              <div style={{ display: "flex", fontWeight: 900, fontSize: 38, marginTop: 4 }}>{x.v}</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ position: "absolute", left: 72, right: 72, bottom: 64, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <Logo src={d.logoAzul} color={navy} />
        <div style={{ display: "flex", maxWidth: 560, textAlign: "right", fontWeight: 800, fontSize: 28, lineHeight: 1.35 }}>{d.fuente}</div>
      </div>
    </div>
  );
}

/** "Accidente en Av. México" → ["ACCIDENTE EN", "AV. MÉXICO"] (lo segundo va en amarillo). */
export function partirTitularVial(t: string): [string, string] {
  const x = txt(t).toLocaleUpperCase("es-MX");
  const dos = x.indexOf(": ");
  if (dos > 0) return [x.slice(0, dos + 1), x.slice(dos + 2)];
  const en = x.indexOf(" EN ");
  if (en > 0) return [x.slice(0, en + 3), x.slice(en + 4)];
  return [x, ""];
}

const PALABRA_SEM: Record<Semaforo, string> = { rojo: "CARGADO", ambar: "LENTO", verde: "FLUIDO" };

export function ResumenVial(d: DatosResumenVial) {
  // 2026-12-19: mismo estilo que las postales de noticias (etiqueta roja, titular
  // enorme con la calle en amarillo, barra azul con el logo). Hasta 6 renglones.
  const items = d.items.slice(0, 6);
  const compacto = items.length > 4;
  const [a, b] = partirTitularVial(d.titulo);
  const n = (a + b).length;
  const tamTit = n <= 22 ? 124 : n <= 34 ? 104 : n <= 48 ? 88 : 74;
  const altoBarra = 132;
  return (
    <div style={{ width: ANCHO, height: ALTO, display: "flex", flexDirection: "column", position: "relative", overflow: "hidden", background: COLORES.navy, backgroundImage: "radial-gradient(circle at 95% 0%, rgba(215,38,46,0.22), rgba(10,31,58,0) 45%), radial-gradient(circle at 0% 100%, rgba(255,194,26,0.10), rgba(10,31,58,0) 45%)", color: "#fff", padding: "64px 64px 0", fontFamily: F.base }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", background: COLORES.red, color: "#fff", fontFamily: F.titular, fontWeight: 700, fontSize: 36, letterSpacing: 1, padding: "8px 18px 6px" }}>QPV AL VOLANTE | PUERTO VALLARTA</div>
        <div style={{ display: "flex", fontFamily: F.titular, fontWeight: 700, fontSize: 64, color: COLORES.amber }}>{d.hora}</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", marginTop: compacto ? 30 : 44, fontFamily: F.titular, fontWeight: 700, fontSize: tamTit, lineHeight: 0.96, letterSpacing: -1 }}>
        {a.split(/\s+/).map((w, i) => <span key={"a" + i} style={{ color: "#fff", marginRight: tamTit * 0.22 }}>{w}</span>)}
        {b && <span style={{ color: COLORES.amber }}>{b}</span>}
      </div>
      <div style={{ display: "flex", marginTop: 16, fontFamily: F.titular, fontWeight: 700, fontSize: 40, color: "rgba(255,255,255,0.85)" }}>{d.sub}</div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: compacto ? 18 : 30 }}>
        {items.map((x, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", padding: compacto ? "12px 0" : "18px 0", borderTop: "2px solid rgba(255,255,255,0.16)" }}>
            <div style={{ display: "flex", justifyContent: "center", width: 150, flexShrink: 0, marginRight: 26, background: SEMAFORO[x.sem], color: x.sem === "ambar" ? COLORES.navy : "#fff", fontFamily: F.titular, fontWeight: 700, fontSize: 28, letterSpacing: 1, padding: "8px 0 6px" }}>{PALABRA_SEM[x.sem]}</div>
            <div style={{ display: "flex", flexDirection: "column", flexGrow: 1 }}>
              <div style={{ display: "flex", fontWeight: 900, fontSize: compacto ? 32 : 37, lineHeight: 1.1 }}>{txt(x.t)}</div>
              {(x.d || x.hora) && <div style={{ display: "flex", fontWeight: 500, fontSize: compacto ? 24 : 28, opacity: 0.8, marginTop: 4 }}>{[x.hora, x.d].filter(Boolean).join(" · ")}</div>}
            </div>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: altoBarra, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 56px", background: "rgba(6,16,32,0.9)", borderTop: `5px solid ${COLORES.red}` }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", color: COLORES.amber, fontWeight: 800, fontSize: 30 }}>quepasavta.com/trafico</div>
          {!d.patrocinio && <div style={{ display: "flex", color: "rgba(255,255,255,0.65)", fontWeight: 500, fontSize: 20 }}>{d.fuente}</div>}
        </div>
        <Logo src={d.logo} color="#fff" alto={70} />
      </div>
      <SelloPatrocinio p={d.patrocinio} top={1050} right={64} />
    </div>
  );
}
