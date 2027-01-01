import { ImagePlus, X } from "lucide-react";
import { useState, type RefObject } from "react";

export function UploadField({
  id,
  label,
  hint,
  accept,
  inputRef,
  src,
  name,
  error,
  reading,
  onFile,
  onRemove,
}: {
  id: string;
  label: string;
  hint: string;
  accept: string;
  inputRef: RefObject<HTMLInputElement | null>;
  src: string;
  name: string;
  error: string | null;
  reading: boolean;
  onFile: (file: File | undefined) => void;
  onRemove: () => void;
}) {
  const [over, setOver] = useState(false);
  const titleId = `${id}-title`;
  const noun = label.replace("Upload ", "");
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="field-group">
      <div
        className={over ? "upload over" : "upload"}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          onFile(event.dataTransfer.files[0]);
        }}
      >
        {src ? <img className="upload-thumb" alt="" src={src} /> : null}
        <div className="upload-text">
          {name ? <span className="upload-name" title={name}>{name}</span> : null}
          <small id={hintId}>{reading ? "Reading the file…" : hint}</small>
        </div>
        <label className="upload-target" htmlFor={id}>
          <ImagePlus size={16} aria-hidden="true" />
          <span id={titleId}>
            {src ? "Replace" : label}
            {src ? <span className="sr-only"> {noun}</span> : null}
          </span>
          <input
            ref={inputRef}
            accept={accept}
            aria-labelledby={titleId}
            aria-describedby={error ? `${hintId} ${errorId}` : hintId}
            aria-invalid={Boolean(error)}
            id={id}
            type="file"
            onChange={(event) => {
              onFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {src ? (
          <button className="quiet-button" type="button" aria-label={`Remove ${noun}`} onClick={onRemove}>
            <X size={16} aria-hidden="true" />
            Remove
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="inline-error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
