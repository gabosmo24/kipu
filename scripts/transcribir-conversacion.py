#!/usr/bin/env python3
"""Convierte el transcript .jsonl de Claude Code en un Markdown legible.

Deja solo la conversación: lo que escribió el usuario y las respuestas de
Claude. Omite razonamiento interno, llamadas a herramientas y sus salidas.

Uso: transcribir.py <entrada.jsonl> <salida.md> [título]
"""
import json
import sys
from datetime import datetime

entrada, salida = sys.argv[1], sys.argv[2]
titulo = sys.argv[3] if len(sys.argv) > 3 else "Sesión de trabajo"

# Ruido del entorno que no es conversación real.
RUIDO = (
    "<system-reminder",
    "<local-command-",
    "<command-name>",
    "<command-message>",
    "<command-args>",
    "[SYSTEM NOTIFICATION",
    "<task-notification>",
    "Caveat: The messages below were generated",
    "Base directory for this skill:",   # cuerpo de un skill inyectado
    "[Request interrupted by user",
    "[Image: source:",                  # adjunto que repite el mensaje anterior
)


def limpiar(t: str) -> str:
    """Quita las líneas de adjunto que acompañan a los mensajes con imagen."""
    return "\n".join(
        l for l in t.splitlines() if not l.strip().startswith("[Image: source:")
    ).strip()


def texto(contenido) -> str:
    """Saca el texto plano de un message.content (string o lista de bloques)."""
    if isinstance(contenido, str):
        return contenido
    if not isinstance(contenido, list):
        return ""
    partes = []
    for b in contenido:
        if isinstance(b, dict) and b.get("type") == "text":
            partes.append(b.get("text", ""))
    return "\n".join(partes)


def cuando(d) -> str:
    ts = d.get("timestamp")
    if not ts:
        return ""
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00")).strftime("%H:%M")
    except ValueError:
        return ""


filas = []
visto = set()
with open(entrada, encoding="utf-8") as f:
    for linea in f:
        try:
            d = json.loads(linea)
        except json.JSONDecodeError:
            continue
        tipo = d.get("type")
        if tipo not in ("user", "assistant"):
            continue
        msg = d.get("message") or {}
        t = limpiar(texto(msg.get("content")))
        if not t:
            continue
        if any(t.lstrip().startswith(r) for r in RUIDO):
            continue
        # El mismo mensaje aparece repetido en varias entradas del jsonl.
        clave = (tipo, t)
        if clave in visto:
            continue
        visto.add(clave)
        filas.append((tipo, cuando(d), t))

with open(salida, "w", encoding="utf-8") as out:
    out.write(f"# {titulo}\n\n")
    out.write(
        f"Transcripción legible de la sesión de Claude Code "
        f"({len(filas)} mensajes). El registro completo, con llamadas a "
        f"herramientas, está en el `.jsonl` de al lado.\n"
    )
    for tipo, hora, t in filas:
        quien = "Gabriel" if tipo == "user" else "Claude"
        marca = f" · {hora}" if hora else ""
        out.write(f"\n---\n\n## {quien}{marca}\n\n{t}\n")

print(f"{len(filas)} mensajes -> {salida}")
