import { cloneElement, isValidElement, useId } from "react";
import styles from "../../EditarVehiculo/EditarVehiculo.module.css";

const CONTROLS = ["input", "select", "textarea"];

// Campo de las pantallas de edición. Asocia la etiqueta con el control cuando es uno solo.
const Field = ({ label, required, children, error }) => {
  const id = useId();
  const single = isValidElement(children) && CONTROLS.includes(children.type);
  return (
    <div className={styles.field}>
      <label htmlFor={single ? id : undefined}>{label}{required && <span className={styles.req}>*</span>}</label>
      {single ? cloneElement(children, { id }) : children}
      {error && <p className={styles.fieldError}>{error}</p>}
    </div>
  );
};

export default Field;
