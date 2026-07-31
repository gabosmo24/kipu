// Pasa a WebP las imágenes de public/images.
//
// Convierte cada .png/.jpg que encuentre a .webp con el mismo nombre y borra el
// original. Idempotente: lo que ya es .webp se queda como está.
//
//   node scripts/fondo-login.mjs      (o: npm run img:login)
import { readdirSync, statSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, parse } from "node:path";
import sharp from "sharp";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "images");

// 2560 px de ancho cubre una pantalla 4K sin que el archivo se dispare: el
// fondo va con `object-cover`, así que de todos modos se recorta.
const ANCHO_MAX = 2560;

const fuentes = readdirSync(dir).filter((f) => /\.(jpe?g|png|tiff?)$/i.test(f));

if (fuentes.length === 0) {
  console.log("Nada que convertir en public/images");
  process.exit(0);
}

const kb = (n) => `${Math.round(n / 1024)} kB`;

for (const nombre of fuentes) {
  const origen = join(dir, nombre);
  const destino = join(dir, `${parse(nombre).name}.webp`);
  const antes = statSync(origen).size;
  const meta = await sharp(origen).metadata();

  await sharp(origen)
    .rotate() // respeta la orientación EXIF de las fotos de celular
    .resize({ width: Math.min(meta.width ?? ANCHO_MAX, ANCHO_MAX), withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(destino);

  const despues = statSync(destino).size;
  console.log(
    `${nombre} (${meta.width}×${meta.height}, ${kb(antes)}) → ${parse(destino).base} (${kb(despues)}, ${Math.round((1 - despues / antes) * 100)}% menos)`
  );
  unlinkSync(origen);
}
