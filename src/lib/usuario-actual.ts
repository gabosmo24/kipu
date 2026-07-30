import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Quién es "el usuario" cuando no hay cookie de por medio.
 *
 * Todas las consultas sacan el usuario de la sesión, que es lo correcto en una
 * petición del navegador. Pero el cron corre sin sesión y tiene que trabajar
 * para cada usuario por turnos. En vez de duplicar cada función con un
 * parámetro `usuarioId`, se fija aquí el usuario en curso y `db.ts` lo
 * prefiere sobre la cookie: así el mismo código sirve para los dos casos.
 *
 * Es AsyncLocalStorage y no una variable suelta a propósito: dos usuarios
 * procesándose a la vez no pueden pisarse el contexto.
 */
const contexto = new AsyncLocalStorage<string>();

/** Corre `fn` como si ese usuario fuera el de la sesión. */
export function comoUsuario<R>(usuarioId: string, fn: () => Promise<R>): Promise<R> {
  return contexto.run(usuarioId, fn);
}

/** Usuario fijado por `comoUsuario`, si lo hay. */
export function usuarioForzado(): string | undefined {
  return contexto.getStore();
}
