import React, { useState, useEffect } from "react";
import { ImageOff, LoaderCircle } from "lucide-react";
import { app } from "./kami.jsx";
import mountains from "./assets/mountains.jpg";
import lake from "./assets/lake.jpg";
import coast from "./assets/coast.jpg";
export const covers = { mountains, lake, coast };
export function Photo({
  photo,
  className = "",
  alt = "",
  t,
  allowRetry = true,
}) {
  const [state, setState] = useState({
      src: typeof photo === "string" ? covers[photo] : undefined,
      status: photo?.assetId ? "processing" : "ready",
    }),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stop = false,
      timer;
    const load = async () => {
      if (!photo?.assetId) {
        setState({
          src: typeof photo === "string" ? covers[photo] : undefined,
          status: "ready",
        });
        return;
      }
      setState({ status: "processing" });
      try {
        const meta = await app.assets.get(photo);
        if (stop) return;
        if (meta.status === "processing") {
          setState({ status: "processing" });
          timer = setTimeout(load, 1800);
        } else if (meta.status === "failed") {
          setState({ status: "failed" });
        } else
          setState({
            status: "ready",
            src: app.assets.url(
              photo,
              meta.hasThumbnail ? "thumbnail" : "original",
            ),
          });
      } catch {
        if (!stop) setState({ status: "failed" });
      }
    };
    void load();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [photo, attempt]);
  if (state.status === "processing")
    return (
      <span className={"photo-state " + className} role="status">
        <LoaderCircle className="spin" size={20} />
        <span>{t.uploading}</span>
      </span>
    );
  if (state.status === "failed")
    return (
      <span className={"photo-state " + className}>
        <ImageOff size={22} />
        <span>{t.photoError}</span>
        {photo?.assetId && allowRetry && (
          <button
            type="button"
            onClick={async () => {
              try {
                await app.assets.retry(photo);
              } catch {}
              setAttempt((a) => a + 1);
            }}
          >
            {t.retry}
          </button>
        )}
      </span>
    );
  return (
    <img
      className={className}
      src={state.src || mountains}
      alt={alt}
      loading="lazy"
      onError={() => setState({ status: "failed" })}
    />
  );
}
export function PhotoPicker({
  t,
  onPick,
  label = t.addPhoto,
  disabled = false,
  onBusyChange = () => {},
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function choose() {
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      const photo = await app.assets.pick({ kind: "image" });
      if (photo) onPick(photo);
    } catch {
      setError(t.uploadError);
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }
  return (
    <div className="photo-picker">
      <button
        type="button"
        className="secondary"
        disabled={disabled || busy}
        onClick={choose}
      >
        {busy ? <LoaderCircle size={16} className="spin" /> : null}
        {busy ? t.uploading : label}
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
