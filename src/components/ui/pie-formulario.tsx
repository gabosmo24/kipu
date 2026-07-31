import Boton, { type BotonTono } from "./boton";

/**
 * El pie de un formulario: cancelar a la izquierda del envío, ambos a la
 * derecha del cuadro.
 *
 * Se repetía 16 veces con cinco separaciones distintas (`mt-2` a `mt-5`) y 17
 * botones "Cancelar" con estilos que no coincidían entre sí. También centraliza
 * el texto de espera: había 25 cadenas distintas —"Guardando…", "Registrando…",
 * "Apartando…"— para decir lo mismo.
 */
export default function PieFormulario({
  enviar = "Guardar",
  enviando,
  pending = false,
  onCancelar,
  cancelar = "Cancelar",
  tono = "accent",
  children,
}: {
  enviar?: string;
  /** Qué decir mientras guarda. Por defecto, el verbo del botón en gerundio. */
  enviando?: string;
  pending?: boolean;
  /** Sin esto no se pinta el botón de cancelar: no todos los formularios lo tienen. */
  onCancelar?: () => void;
  cancelar?: string;
  tono?: BotonTono;
  /** Algo extra a la izquierda, como "Borrar" o una nota. */
  children?: React.ReactNode;
}) {
  return (
    <div className="mt-4 flex items-center justify-end gap-2">
      {children}
      {onCancelar && (
        <Boton variante="texto" onClick={onCancelar} className="mr-auto sm:mr-0">
          {cancelar}
        </Boton>
      )}
      <Boton type="submit" tono={tono} disabled={pending}>
        {pending ? (enviando ?? `${enviar}…`) : enviar}
      </Boton>
    </div>
  );
}
