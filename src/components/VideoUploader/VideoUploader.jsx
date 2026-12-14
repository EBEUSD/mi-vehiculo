import { useRef, useState } from "react";
import { Film, Loader2, Plus, Trash2 } from "lucide-react";
import { MAX_VIDEO_MB, MAX_VIDEO_SECONDS, VIDEO_ACCEPT, validateVideoFile } from "../../lib/videos";
import styles from "./VideoUploader.module.css";

/**
 * Lista de videos con vista previa.
 * - `videos`: [{ id?, url?, preview?, file? }] (los nuevos traen `file` y `preview`).
 * - `onAdd(files)`: recibe los archivos ya validados. Puede ser async (subida directa).
 * - `onRemove(video)`: quita uno.
 */
export default function VideoUploader({ videos, max, onAdd, onRemove, busy = false, title = "Videos", hint }) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const room = Math.max(0, max - videos.length);

  const handlePick = async (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = "";
    if (!picked.length) return;
    setError("");
    setChecking(true);
    const valid = [];
    let lastError = "";
    for (const file of picked) {
      const problem = await validateVideoFile(file);
      if (problem) lastError = problem; else valid.push(file);
    }
    setChecking(false);
    if (valid.length > room) lastError = `Podés subir hasta ${max} video${max !== 1 ? "s" : ""}.`;
    if (lastError) setError(lastError);
    const accepted = valid.slice(0, room);
    if (accepted.length) {
      try { await onAdd(accepted); } catch (err) { setError(err?.message || "No se pudo subir el video."); }
    }
  };

  const working = busy || checking;

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <div>
          <h4 className={styles.title}><Film size={16} /> {title}</h4>
          <p className={styles.hint}>
            {hint || `Opcional. Hasta ${max} video${max !== 1 ? "s" : ""} MP4, MOV o WEBM de hasta ${MAX_VIDEO_SECONDS} segundos y ${MAX_VIDEO_MB} MB cada uno.`}
          </p>
        </div>
        <button
          type="button"
          className={styles.addBtn}
          onClick={() => inputRef.current?.click()}
          disabled={working || room === 0}
        >
          {working
            ? <><Loader2 size={14} className={styles.spin} /> {checking ? "Revisando…" : "Subiendo…"}</>
            : <><Plus size={14} /> Agregar video</>}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={VIDEO_ACCEPT}
          multiple={room > 1}
          className={styles.hidden}
          onChange={handlePick}
        />
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}

      {videos.length > 0 && (
        <div className={styles.grid}>
          {videos.map((v, i) => (
            <div key={v.id || v.preview || i} className={styles.item}>
              <video src={v.preview || v.url} controls preload="metadata" playsInline className={styles.video} />
              <button
                type="button"
                className={styles.removeBtn}
                onClick={() => onRemove(v)}
                disabled={working}
                aria-label={`Quitar video ${i + 1}`}
                title="Quitar video"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
