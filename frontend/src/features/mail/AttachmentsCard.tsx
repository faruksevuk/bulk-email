import { useRef, useState, type DragEvent } from "react";

const MAX_ATTACHMENT_COUNT = 10;
const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

function attachmentKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

type Props = {
  files: File[];
  onChange: (files: File[]) => void;
  onError: (message: string) => void;
};

export function AttachmentsCard({ files, onChange, onError }: Props) {
  const [dropActive, setDropActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addAttachments = (incomingFiles: File[]) => {
    if (!incomingFiles.length) return;

    const oversizedFiles = incomingFiles.filter(
      (file) => file.size > MAX_ATTACHMENT_SIZE
    );
    const existingKeys = new Set(files.map(attachmentKey));
    const uniqueFiles = incomingFiles.filter(
      (file) =>
        file.size <= MAX_ATTACHMENT_SIZE &&
        !existingKeys.has(attachmentKey(file))
    );
    const availableSlots = Math.max(0, MAX_ATTACHMENT_COUNT - files.length);
    const acceptedFiles = uniqueFiles.slice(0, availableSlots);

    if (acceptedFiles.length) onChange([...files, ...acceptedFiles]);

    const messages: string[] = [];
    if (oversizedFiles.length) {
      messages.push(
        `${oversizedFiles.length} dosya 10 MB sınırını aştığı için eklenmedi.`
      );
    }
    if (uniqueFiles.length > availableSlots) {
      messages.push(`En fazla ${MAX_ATTACHMENT_COUNT} ek yükleyebilirsiniz.`);
    }
    if (messages.length) onError(messages.join(" "));
  };

  const dropAttachments = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDropActive(false);
    addAttachments(Array.from(event.dataTransfer.files));
  };

  return (
    <section className="attachments-card" aria-labelledby="attachments-title">
      <div className="attachments-heading">
        <div>
          <h3 id="attachments-title">Mail ekleri</h3>
          <p>Dosyaları sürükleyip bırakın veya cihazınızdan seçin.</p>
        </div>
        <span className="attachment-count">
          {files.length}/{MAX_ATTACHMENT_COUNT}
        </span>
      </div>

      <input
        ref={inputRef}
        hidden
        type="file"
        multiple
        onChange={(event) => {
          addAttachments(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
        }}
      />
      <div
        className={dropActive ? "attachment-drop-area is-active" : "attachment-drop-area"}
        onDragEnter={(event) => {
          event.preventDefault();
          setDropActive(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          setDropActive(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDropActive(false);
          }
        }}
        onDrop={dropAttachments}
      >
        <span className="attachment-drop-icon" aria-hidden="true">＋</span>
        <div>
          <strong>Dosyaları buraya bırakın</strong>
          <small>Dosya başına en fazla 10 MB</small>
        </div>
        <button
          className="quiet-button"
          type="button"
          onClick={() => inputRef.current?.click()}
        >
          Dosya seç
        </button>
      </div>

      {files.length > 0 && (
        <ul className="attachment-list" aria-label="Eklenen dosyalar">
          {files.map((file, index) => (
            <li key={`${attachmentKey(file)}:${index}`} className="attachment-item">
              <span className="attachment-file-icon" aria-hidden="true">EK</span>
              <span className="attachment-file-details">
                <strong title={file.name}>{file.name}</strong>
                <small>{formatFileSize(file.size)}</small>
              </span>
              <button
                type="button"
                onClick={() => onChange(files.filter((_, fileIndex) => fileIndex !== index))}
                aria-label={`${file.name} ekini kaldır`}
              >
                Kaldır
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
