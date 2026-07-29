# Kipu

App personal para llevar **finanzas, agenda, pendientes y calendario**. Uso
individual (single-user).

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
npm run db:seed                # datos demo (opcional)
npm run dev                    # http://localhost:3000
```

## Autenticación y multiusuario
- Login en `/login`; sesión en cookie firmada HMAC (`src/lib/session.ts`),
  contraseñas con scrypt nativo (`src/lib/auth.ts`). Demo: `gabo2495` / `12345`.
- **Aislamiento por usuario vía Row-Level Security de Postgres**: cada tabla de
  datos tiene `usuario_id` + policy `aislamiento`. `db.ts` (`query`/`withTx`)
  fija `app.usuario_id` desde la sesión en cada llamada, así todas las queries
  quedan acotadas al usuario sin filtros manuales. `middleware.ts` redirige a
  `/login` sin sesión. Perfil + cambio de contraseña en `/perfil`.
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
│   ├── layout.tsx          shell: sidebar + main
│   ├── page.tsx            dashboard de inicio
│   ├── globals.css         tokens de tema (claro/oscuro) + Tailwind
│   ├── finanzas/           módulo (placeholder)
│   ├── agenda/             módulo (placeholder)
│   ├── pendientes/         módulo funcional (CRUD contra Postgres)
│   │   ├── page.tsx
│   │   └── actions.ts      server actions
│   └── calendario/         módulo (placeholder)
├── components/             UI compartida (sidebar, item, placeholder)
└── lib/
    ├── db.ts               pool de Postgres + helper query()
    └── nav.ts              fuente única de los módulos (sidebar + home)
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

## Estado (v1)
- ✅ Shell, navegación, tema claro/oscuro, dashboard.
- ✅ **Pendientes** funcional end-to-end contra Postgres (corte vertical).
- ⏳ Finanzas, Agenda, Calendario: placeholders, se construyen por separado.

## Lo que la v1 NO hace
- Sin autenticación (uso local personal).
- Sin despliegue a producción todavía (corre local; producción es a futuro).
- Sin las tablas de finanzas/agenda/calendario (se agregan al construir cada módulo).
