import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { useModalBehavior } from "../lib/useCamera";

export function ImageViewer({ urls, startIndex = 0, onClose }) {
  const [index, setIndex] = useState(startIndex);
  const [zoom, setZoom] = useState(1);
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const closeRef = useRef(null);
  const count = urls.length;

  const prev = useCallback(() => { setIndex(i => (i - 1 + count) % count); setZoom(1); }, [count]);
  const next = useCallback(() => { setIndex(i => (i + 1) % count); setZoom(1); }, [count]);

  useModalBehavior(onClose);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = e => {
      if (e.key === "ArrowLeft" && count > 1) prev();
      if (e.key === "ArrowRight" && count > 1) next();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [count, prev, next]);

  const stop = handler => e => { e.stopPropagation(); handler?.(); };

  return (
    <div className="viewer-overlay" role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={onClose}>
      <button ref={closeRef} type="button" className="viewer-close" aria-label="Close photo" onClick={onClose}><Icon name="x" size={24} /></button>
      {count > 1 && <p className="viewer-count">{index + 1} / {count}</p>}
      {count > 1 && <button type="button" className="viewer-nav viewer-prev" aria-label="Previous photo" onClick={stop(prev)}>‹</button>}
      <div className="viewer-stage" onClick={stop()}>
        <img
          key={urls[index]}
          className="viewer-img"
          src={urls[index]}
          alt={`Photo ${index + 1} of ${count}`}
          onLoad={e => setNatural({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
          style={zoom === 1 ? {} : { width: natural.width * zoom, height: natural.height * zoom, maxWidth: "none", maxHeight: "none" }}
        />
      </div>
      {count > 1 && <button type="button" className="viewer-nav viewer-next" aria-label="Next photo" onClick={stop(next)}>›</button>}
      <div className="viewer-tools" onClick={stop()}>
        <button type="button" onClick={() => setZoom(z => Math.max(1, z - 0.5))} disabled={zoom <= 1}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoom(z => Math.min(3, z + 0.5))} disabled={zoom >= 3}>+</button>
        <button type="button" onClick={() => setZoom(1)}>Reset</button>
      </div>
      <a className="viewer-open" href={urls[index]} target="_blank" rel="noreferrer" onClick={stop()}>Open original</a>
    </div>
  );
}

export default function PhotoGallery({ urls, size = 84, alt = "Photo" }) {
  const [openIndex, setOpenIndex] = useState(null);
  if (!urls || urls.length === 0) return null;

  return (
    <>
      <div className="photo-strip">
        {urls.map((url, i) => (
          <button key={`${url}-${i}`} type="button" className="photo-thumb" aria-label={`Open photo ${i + 1} of ${urls.length}`} onClick={() => setOpenIndex(i)}>
            <img src={url} alt={`${alt} ${i + 1}`} style={{ width: size, height: size }} />
          </button>
        ))}
      </div>
      {openIndex !== null && <ImageViewer urls={urls} startIndex={openIndex} onClose={() => setOpenIndex(null)} />}
    </>
  );
}