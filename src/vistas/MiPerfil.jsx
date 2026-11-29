// La solapa Perfil del menú de abajo: tu perfil (días, fotos), tus logros y tu progreso (peso, cuerpo, objetivos).
import { useDatos } from "../lib/datos.jsx";
import { Contenido } from "./Perfil.jsx";
import { LogrosCompletos } from "./Retos.jsx";
import Progreso from "./Progreso.jsx";

export default function MiPerfil({ onEditar, onEditarComida, onEditarCuerpo, avisar, seccionInicial }) {
  const { usuario, perfiles } = useDatos();
  const yo = perfiles[usuario.id];
  if (!yo) return null;
  return (
    <>
      <header className="titulo-vista">
        <div>
          <p className="sobretitulo">Tu perfil, tus logros y tu progreso</p>
          <h1>Perfil</h1>
        </div>
      </header>
      <Contenido
        perfil={yo}
        onEditar={onEditar}
        onEditarComida={onEditarComida}
        avisar={avisar}
        seccionInicial={seccionInicial}
        logrosCompletos={<LogrosCompletos />}
        progreso={<Progreso onEditarCuerpo={onEditarCuerpo} avisar={avisar} />}
      />
    </>
  );
}
