import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
import type { SignatureMode } from "../../types/domain";

export type { SignatureMode } from "../../types/domain";

export type SignatureDraft = {
  mode: SignatureMode;
  html: string;
  imageFile: File | null;
  linkUrl: string;
};

export type ExistingSignatureImage = {
  contentType: string;
  linkUrl: string | null;
};

type Props = {
  value: SignatureDraft;
  accountName: string;
  existingImage?: ExistingSignatureImage | null;
  existingImageUrl?: string | null;
  onChange: (value: SignatureDraft) => void;
  onError: (message: string) => void;
};

const MAX_IMAGE_SIZE = 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

const modes: Array<{
  value: SignatureMode;
  title: string;
  description: string;
}> = [
  {
    value: "none",
    title: "İmzasız",
    description: "Bu hesaptan gönderilen maillere imza eklenmez.",
  },
  {
    value: "html",
    title: "Metin / HTML",
    description: "Yazı, bağlantı ve ayrı sosyal medya linkleri kullanabilirsiniz.",
  },
  {
    value: "image",
    title: "Görsel imza",
    description: "Tek bir görsel ekleyin; isterseniz tamamını bir adrese bağlayın.",
  },
];

export function createEmptySignatureDraft(): SignatureDraft {
  return { mode: "none", html: "", imageFile: null, linkUrl: "" };
}

export function validateSignatureDraft(
  value: SignatureDraft,
  hasExistingImage = false
) {
  if (value.mode === "html" && !value.html.trim()) {
    return "Metin / HTML imzası boş bırakılamaz.";
  }
  if (value.mode === "image" && !value.imageFile && !hasExistingImage) {
    return "Görsel imza için bir dosya seçin.";
  }
  return null;
}

export function appendSignatureFields(body: FormData, value: SignatureDraft) {
  body.append("mode", value.mode);
  if (value.mode === "html") body.append("html", value.html);
  if (value.mode === "image") {
    body.append("linkUrl", value.linkUrl);
    if (value.imageFile) body.append("image", value.imageFile);
  }
}

function validateImage(file: File) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return "PNG, JPEG veya WebP biçiminde bir görsel seçin.";
  }
  if (file.size > MAX_IMAGE_SIZE) {
    return "İmza görseli en fazla 1 MB olabilir.";
  }
  return null;
}

export function SignatureFields({
  value,
  accountName,
  existingImage,
  existingImageUrl,
  onChange,
  onError,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!value.imageFile) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(value.imageFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [value.imageFile]);

  const update = (next: Partial<SignatureDraft>) => {
    onChange({ ...value, ...next });
  };

  const selectImage = (file?: File) => {
    if (!file) return;
    const validationError = validateImage(file);
    if (validationError) {
      onError(validationError);
      return;
    }
    update({ imageFile: file });
    onError("");
  };

  const removeSelectedImage = () => {
    update({ imageFile: null });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const dropImage = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    selectImage(event.dataTransfer.files[0]);
  };

  const shownImageUrl = previewUrl ?? existingImageUrl;

  return (
    <div className="signature-fields">
      <div className="signature-mode-grid" role="radiogroup" aria-label="İmza türü">
        {modes.map((option) => (
          <button
            className={`signature-mode-card ${value.mode === option.value ? "selected" : ""}`}
            type="button"
            role="radio"
            aria-checked={value.mode === option.value}
            key={option.value}
            onClick={() => {
              update({ mode: option.value });
              onError("");
            }}
          >
            <strong>{option.title}</strong>
            <small>{option.description}</small>
          </button>
        ))}
      </div>

      {value.mode === "html" && (
        <div className="signature-editor-grid">
          <label>
            İmza içeriği <span>HTML destekler</span>
            <textarea
              rows={9}
              value={value.html}
              onChange={(event) => update({ html: event.target.value })}
              placeholder={'İyi günler,<br><strong>Ad Soyad</strong>'}
            />
          </label>
          <div className="signature-preview-card">
            <span>Önizleme</span>
            <iframe
              title="HTML imza önizlemesi"
              sandbox=""
              srcDoc={`<!doctype html><html><body style="font:14px Arial,sans-serif;color:#24372d;margin:16px">${value.html}</body></html>`}
            />
          </div>
        </div>
      )}

      {value.mode === "image" && (
        <div className="signature-image-settings">
          <div
            className={`signature-image-dropzone ${dragging ? "is-dragging" : ""}`}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={dropImage}
          >
            <div>
              <strong>İmza görselini buraya bırakın</strong>
              <small>PNG, JPEG veya WebP · en fazla 1 MB</small>
            </div>
            <button
              className="quiet-button"
              type="button"
              onClick={() => fileInputRef.current?.click()}
            >
              Görsel seç
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(event) => selectImage(event.target.files?.[0])}
            />
          </div>

          {shownImageUrl && (
            <div className="signature-image-preview">
              <img src={shownImageUrl ?? undefined} alt={`${accountName || "SMTP hesabı"} imza önizlemesi`} />
              <div>
                <strong>{value.imageFile?.name ?? "Kayıtlı imza görseli"}</strong>
                <small>
                  {value.imageFile
                    ? `${Math.ceil(value.imageFile.size / 1024)} KB`
                    : existingImage?.contentType}
                </small>
                {value.imageFile && (
                  <button type="button" onClick={removeSelectedImage}>
                    Seçimi kaldır
                  </button>
                )}
              </div>
            </div>
          )}

          <label>
            İsteğe bağlı hedef bağlantı
            <span>imzanın tamamına tıklanınca açılır</span>
            <input
              type="url"
              value={value.linkUrl}
              onChange={(event) => update({ linkUrl: event.target.value })}
              placeholder="https://sirketiniz.com"
            />
          </label>
          <p className="signature-help-copy">
            Instagram veya LinkedIn gibi farklı alanlara ayrı bağlantılar vermek
            için Metin / HTML imza türünü kullanın.
          </p>
        </div>
      )}
    </div>
  );
}
