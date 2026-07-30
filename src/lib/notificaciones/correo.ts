import type { AlertaParaEnviar, ResultadoEnvio } from "./canales";

/**
 * Armado y envío de los correos de alerta.
 *
 * El diseño está a propósito sobrio y con estilos en línea: los clientes de
 * correo ignoran las hojas de estilo y muchos recortan el `<head>`. Cuando haya
 * un diseño real, se cambia `armarCorreo()` y nada más se entera.
 *
 * El transporte es intercambiable: hoy sale por HTTP (Resend, que no pide
 * dependencias) y se elige por variables de entorno. Sin ninguna configurada,
 * el canal se reporta como omitido con motivo, nunca falla en silencio.
 */

export type CorreoArmado = { asunto: string; texto: string; html: string };

/** Remitente. La idea es algo como "Kipu <alerts.no-reply@zenso.mx>". */
function remitente(): string {
  return process.env.ALERTAS_FROM || "Kipu <no-reply@localhost>";
}

/** Dominio público de la app, para que los enlaces del correo funcionen. */
function urlBase(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

const TIPO_LABEL: Record<string, string> = {
  evento: "Evento",
  recordatorio: "Recordatorio",
  pago: "Pago",
  pendiente: "Pendiente",
  cobro: "Cobro",
};

function escapar(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Convierte una alerta en el correo que se va a mandar. */
export function armarCorreo(alerta: AlertaParaEnviar): CorreoArmado {
  const etiqueta = TIPO_LABEL[alerta.tipo] ?? "Aviso";
  const enlace = `${urlBase()}${alerta.url ?? "/alertas"}`;
  const asunto = `${etiqueta}: ${alerta.titulo}`;

  const texto = [
    alerta.titulo,
    alerta.detalle ?? "",
    "",
    `Verlo en Kipu: ${enlace}`,
    "",
    "Recibes esto porque lo pediste en Alertas. Puedes apagarlo desde ahí.",
  ]
    .filter((l) => l !== null)
    .join("\n");

  const html = `
<div style="margin:0;padding:24px 12px;background:#f1f3f8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e8ef;border-radius:12px">
    <tr>
      <td style="padding:20px 24px 8px">
        <span style="display:inline-block;font-size:12px;font-weight:600;color:#4f46e5;letter-spacing:.04em;text-transform:uppercase">Kipu · ${escapar(etiqueta)}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:0 24px">
        <h1 style="margin:4px 0 8px;font-size:18px;line-height:1.35;color:#101322">${escapar(alerta.titulo)}</h1>
        ${alerta.detalle ? `<p style="margin:0;font-size:14px;line-height:1.5;color:#64708a">${escapar(alerta.detalle)}</p>` : ""}
      </td>
    </tr>
    <tr>
      <td style="padding:20px 24px 24px">
        <a href="${escapar(enlace)}" style="display:inline-block;padding:10px 18px;background:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px">Verlo en Kipu</a>
      </td>
    </tr>
    <tr>
      <td style="padding:0 24px 20px;border-top:1px solid #e5e8ef">
        <p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#8a93a8">
          Recibes este correo porque lo pediste en Alertas. Puedes apagarlo desde ahí.
        </p>
      </td>
    </tr>
  </table>
</div>`.trim();

  return { asunto, texto, html };
}

/** Qué transporte hay configurado en esta instalación. */
export function transporteDeCorreo(): "resend" | "smtp" | null {
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.SMTP_URL) return "smtp";
  return null;
}

/**
 * Manda el correo por el transporte que haya. Devuelve el resultado en el mismo
 * formato que espera el despachador.
 */
export async function enviarCorreo(
  destino: string,
  correo: CorreoArmado
): Promise<ResultadoEnvio> {
  const transporte = transporteDeCorreo();

  if (transporte === "resend") {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: remitente(),
          to: [destino],
          subject: correo.asunto,
          text: correo.texto,
          html: correo.html,
        }),
      });
      if (!r.ok) {
        const cuerpo = await r.text();
        return { estado: "fallido", motivo: `Resend ${r.status}: ${cuerpo.slice(0, 200)}` };
      }
      return { estado: "enviado" };
    } catch (e) {
      return { estado: "fallido", motivo: e instanceof Error ? e.message : "error de red" };
    }
  }

  if (transporte === "smtp") {
    // SMTP necesita una dependencia (nodemailer); la regla del proyecto es no
    // instalarla hasta que se use de verdad. Con RESEND_API_KEY no hace falta.
    return { estado: "omitido", motivo: "SMTP requiere instalar nodemailer" };
  }

  return { estado: "omitido", motivo: "Correo: falta RESEND_API_KEY o SMTP_URL" };
}
