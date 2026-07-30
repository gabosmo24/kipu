import { NextResponse } from "next/server";
import { correrTarea, tareaPorClave, TAREAS } from "@/lib/cron/tareas";

export const dynamic = "force-dynamic";

/**
 * Disparador de trabajos programados.
 *
 * Corre por HTTP y no como script suelto para poder reusar tal cual el código
 * de la app (TypeScript, alias `@/`, el mismo pool de Postgres). Quien lo llama
 * puede ser cron de Linux, el Programador de tareas de Windows o un cron de la
 * nube; lo único que necesita es el secreto.
 *
 *   * / 15 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" \
 *       http://localhost:3000/api/cron/alertas
 *
 * Sin `CRON_SECRET` en el entorno el endpoint queda apagado: es preferible que
 * no corra a que quede abierto a cualquiera.
 */
function autorizado(req: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const header = req.headers.get("authorization") ?? "";
  const enviado = header.startsWith("Bearer ") ? header.slice(7) : "";
  // Longitudes distintas ya es un no; comparar sin más filtra el resto.
  return enviado.length === secreto.length && enviado === secreto;
}

async function manejar(req: Request, params: Promise<{ tarea: string }>) {
  const { tarea: clave } = await params;

  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET no configurado: el cron está apagado" },
      { status: 503 }
    );
  }
  if (!autorizado(req)) {
    return NextResponse.json({ ok: false, error: "no autorizado" }, { status: 401 });
  }

  const tarea = tareaPorClave(clave);
  if (!tarea) {
    return NextResponse.json(
      { ok: false, error: `tarea desconocida: ${clave}`, disponibles: TAREAS.map((t) => t.clave) },
      { status: 404 }
    );
  }

  const r = await correrTarea(tarea);
  return NextResponse.json({ tarea: tarea.clave, ...r }, { status: r.ok ? 200 : 500 });
}

// GET para poder probar con curl a secas; POST para los cron de la nube.
export async function GET(req: Request, ctx: { params: Promise<{ tarea: string }> }) {
  return manejar(req, ctx.params);
}

export async function POST(req: Request, ctx: { params: Promise<{ tarea: string }> }) {
  return manejar(req, ctx.params);
}
