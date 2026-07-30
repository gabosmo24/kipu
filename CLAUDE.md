# Kipu

App para llevar **finanzas, agenda, pendientes y calendario**. Multiusuario
(cada quien ve solo lo suyo), pensada como producto de suscripción.

> **Nota Next.js 16:** esta versión trae cambios respecto a versiones previas.
> Ante la duda sobre una API, revisa `node_modules/next/dist/docs/` antes de
> escribir código (ver `AGENTS.md`).

## Stack
- **Next.js 16** (App Router, carpeta `src/`, Turbopack)
- **React 19** + **TypeScript**
- **Tailwind v4** — sin `tailwind.config`; los tokens viven en
  `src/app/globals.css` con `@theme inline`
- **lucide-react** para íconos
- **PostgreSQL** vía driver `pg` (SQL crudo, sin ORM)

Regla del proyecto: **no instalar dependencias hasta que se necesiten.**

## Cómo se corre
```bash
cp .env.example .env.local     # pon tu password de Postgres y un SESSION_SECRET
npm run db:setup               # crea la base "kipu" y las tablas (usa pg, no psql)
npm run db:auth                # crea usuarios + RLS y el usuario demo (gabo2495/12345)
npm run db:migrate             # migraciones incrementales (espejo, categorías, frentes, créditos…)
npm run db:seed                # datos demo (opcional)
npm run dev                    # http://localhost:3000
```

Para dejar el sistema en blanco y capturar datos reales (deja respaldo JSON y
conserva la cuenta con sus preferencias):

```bash
node scripts/limpiar-datos.mjs --dry-run   # solo cuenta qué borraría
node scripts/limpiar-datos.mjs
```

## Autenticación y multiusuario
- Login en `/login`; sesión en cookie firmada HMAC (`src/lib/session.ts`),
  contraseñas con scrypt nativo (`src/lib/auth.ts`). Demo: `gabo2495` / `12345`.
- **Aislamiento por usuario vía Row-Level Security de Postgres**: cada tabla de
  datos tiene `usuario_id` + policy `aislamiento`. `db.ts` (`query`/`withTx`)
  fija `app.usuario_id` desde la sesión en cada llamada, así todas las queries
  quedan acotadas al usuario sin filtros manuales. **`src/proxy.ts`** (en Next 16
  el middleware se llama así) redirige a `/login` sin sesión. Perfil, avisos y
  cambio de contraseña en `/perfil`; planes en `/planes`.
- Requiere `SESSION_SECRET` en `.env.local` (hex de 64 chars).

## Base de datos
- Postgres corre **en Windows**; Kipu corre en **WSL**. La conexión usa la IP
  del host de Windows (`DATABASE_URL` en `.env.local`).
- Esa IP puede **cambiar al reiniciar WSL**. Si falla la conexión:
  `grep nameserver /etc/resolv.conf` y actualiza `DATABASE_URL`.
- El esquema vive en `sql/schema.sql`. Toda escritura va por **Server Actions**
  (`app/*/actions.ts`) + `revalidatePath()`. Nunca concatenar SQL: siempre
  parametrizado con `query(text, params)` de `src/lib/db.ts`.

## Estructura
```
src/
├── app/
│   ├── layout.tsx          shell: sidebar + main + contexto de categorías
│   ├── page.tsx            dashboard
│   ├── globals.css         tokens de tema (claro/oscuro) + Tailwind
│   ├── proxy.ts            (en src/) guardia de sesión
│   ├── finanzas/           cuentas, tarjetas, créditos, MSI, ingresos, egresos,
│   │                       por cobrar, pagos, saldos, recurrentes, pronósticos,
│   │                       flujo, presupuesto, análisis  (+ actions.ts por área)
│   ├── agenda/  calendario/  pendientes/  proyectos/
│   └── perfil/  planes/  login/  registro/
├── components/
│   ├── finanzas/           formularios y tarjetas del módulo
│   ├── pendientes/  calendario/  auth/
│   └── ui/                 modal, boton-modal, confirm, page-head, segmented-bar
└── lib/
    ├── db.ts               pool de Postgres, query()/withTx() con RLS
    ├── finanzas/
    │   ├── dominio.ts      catálogos y helpers puros (sin BD)
    │   ├── categorias.ts   catálogo = base + las del usuario (toca BD)
    │   ├── queries.ts      todas las lecturas del módulo
    │   ├── cobros.ts       núcleo del cobro de un por-cobrar
    │   └── fx.ts           tipo de cambio (Frankfurter) con caché
    ├── agenda.ts  tareas.ts  auth.ts  session.ts  nav.ts
```

## Convenciones
- Español (México) en UI y textos.
- Módulos nuevos: agrega la entrada en `src/lib/nav.ts` y crea
  `src/app/<modulo>/page.tsx`.
- Páginas que leen de la BD: `export const dynamic = "force-dynamic"`.
- **No usar Playwright/navegador por defecto.** No lo traigas para verificar cada
  cambio — gasta tiempo. Úsalo solo si el usuario lo pide, o si hay un **error
  persistente** que no se puede diagnosticar de otra forma; en ese caso,
  propónselo antes. Para verificar, prefiere typecheck/lint, curl y consultas
  directas a la BD.

## Estado
- ✅ Login, multiusuario con RLS, perfil, planes (Free/Pro/Elite) y avisos.
- ✅ **Finanzas** completo: cuentas (débito, efectivo, inversión, tarjeta,
  crédito, préstamo) con saldos derivados y multi-divisa; movimientos; por cobrar
  con cobros a meses; MSI; recurrentes; pronósticos; presupuesto con filas
  propias; flujo semanal; análisis; agenda de pagos.
- ✅ **Pendientes** (con pago que se refleja en finanzas), **Proyectos**,
  **Agenda** y **Calendario**.

### Créditos y préstamos
`credito` = crédito de institución con tabla de pagos; `prestamo` = alguien te
prestó (abonos libres). En la UI, para un crédito el campo del **frente** se
convierte en **tipo de crédito** (`credit_type`: personal, nómina, automotriz,
hipotecario, empresarial, otro) y el frente se deriva (`frenteDeCredito`).
Ninguno de los dos tiene Ingresos/Egresos: solo **pagos** y **ajustes**.

Cómo se mantiene correcto el saldo (`src/lib/finanzas/creditos.ts`):
- Al **registrar un pago** se captura el desglose **como lo trae el estado de
  cuenta**: capital, intereses y los conceptos que el usuario nombre (seguros,
  comisiones). Eso manda: el saldo baja exactamente el capital capturado y no se
  estima nada. Los conceptos del último pago son la plantilla del siguiente.
- Si el usuario no desglosa, se estima con la tasa (`amortizacion.ts`,
  sistema francés) — es el respaldo, no la fuente de verdad.
- Cada pago vive en `credit_payments` (con su `desglose` JSONB) y se puede
  deshacer; el capital regresa al saldo.
- **Cotejar con el banco** guarda un corte en `credit_snapshots` con el saldo
  real y lo que Kipu calculaba, para ver la deriva. El banco siempre gana.
- La mensualidad y los seguros del crédito se **calibran** con el último pago
  capturado (importa en créditos de pago creciente); la tasa no se toca.
- `financial_accounts.balance_centavos` es el saldo vigente y solo lo mueven
  esas funciones. Soporta **tasa variable** (`rate_variable`) y **mensualidad
  creciente** (`payment_growth_pct`); el CAT es informativo.

## Lo que NO hace todavía
- Cobro real de la suscripción: `/planes` cambia el plan sin pasarela.
- Sin despliegue a producción (corre local).
- De agenda-gs faltan: etiquetas, dependencias entre tareas y bloques de tiempo.
