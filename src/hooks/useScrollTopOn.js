import { useEffect } from "react";

// Lleva la página arriba cada vez que cambia `value` (p. ej. el paso de un formulario),
// para que al tocar "Siguiente" el paso nuevo arranque desde el principio.
const useScrollTopOn = (value) => {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [value]);
};

export default useScrollTopOn;
