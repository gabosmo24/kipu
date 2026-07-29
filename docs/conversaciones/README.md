# Conversaciones

Registro de las sesiones de trabajo con Claude Code. Sirve para consultar por
qué se tomó cada decisión sin tener que reconstruirla desde el historial de git.

- `AAAA-MM-DD-sesion.md` — la conversación en limpio: lo que se pidió y lo que
  se respondió, sin llamadas a herramientas.
- `AAAA-MM-DD-sesion.jsonl` — el registro completo tal como lo guarda Claude
  Code (pesa varios MB; no se versiona).

Para generar el markdown de una sesión:

```bash
# los transcripts viven en ~/.claude/projects/<proyecto>/<sessionId>.jsonl
python3 scripts/transcribir-conversacion.py \
  ~/.claude/projects/-home-gabrielsmo/<sessionId>.jsonl \
  docs/conversaciones/AAAA-MM-DD-sesion.md "Kipu · sesión del …"
```
