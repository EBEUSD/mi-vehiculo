import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// Vuelve arriba al cambiar de página. También cuando solo cambian los parámetros por un
// link (p. ej. las categorías del menú: /vehiculos?categoria=…), pero no con los filtros,
// que reemplazan la URL (REPLACE) y no deben mover la página. El salto es instantáneo:
// con el scroll suave del sitio, la animación a veces se cortaba mientras cargaba la
// página nueva y quedaba abajo.
const ScrollToTop = () => {
  const { pathname, search } = useLocation();
  const navType = useNavigationType();
  const key = navType === "PUSH" ? pathname + search : pathname;

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [key]);

  return null;
};

export default ScrollToTop;
