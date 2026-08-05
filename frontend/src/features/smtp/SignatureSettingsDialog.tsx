import { useEffect, useRef, useState, type FormEvent } from "react";
import { API_BASE_URL, api } from "../../services/api-client";
import type { SmtpCredential } from "../../types/domain";
import {
  SignatureFields,
  appendSignatureFields,
  validateSignatureDraft,
  type SignatureDraft,
} from "./SignatureFields";

export type { SignatureMode } from "./SignatureFields";

export type SignatureAccount = Pick<
  SmtpCredential,
  "id" | "name" | "signatureMode" | "signatureHtml" | "signatureImage"
>;

type Props = {
  account: SignatureAccount;
  onClose: () => void;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
};

export function SignatureSettingsDialog({
  account,
  onClose,
  onSaved,
  onError,
}: Props) {
  const [signature, setSignature] = useState<SignatureDraft>({
    mode: account.signatureMode,
    html: account.signatureHtml ?? "",
    imageFile: null,
    linkUrl: account.signatureImage?.linkUrl ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState("");
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    onError("");

    const validationError = validateSignatureDraft(
      signature,
      Boolean(account.signatureImage)
    );
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    const body = new FormData();
    appendSignatureFields(body, signature);

    setSaving(true);
    try {
      await api(`/smtp-credentials/${account.id}/signature`, {
        method: "PUT",
        body,
      });
      onSaved(`${account.name} imza ayarı kaydedildi.`);
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "İmza ayarı kaydedilemedi"
      );
    } finally {
      setSaving(false);
    }
  };

  const existingImageUrl = account.signatureImage
    ? `${API_BASE_URL}/smtp-credentials/${account.id}/signature-image`
    : null;

  return (
    <div
      className="signature-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="signature-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="signature-dialog-title"
      >
        <div className="signature-dialog-heading">
          <div>
            <p className="eyebrow">{account.name}</p>
            <h2 id="signature-dialog-title">Hesap imzası</h2>
          </div>
          <button
            ref={closeButtonRef}
            className="dialog-close-button"
            type="button"
            aria-label="İmza ayarlarını kapat"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form onSubmit={save}>
          <SignatureFields
            value={signature}
            accountName={account.name}
            existingImage={account.signatureImage}
            existingImageUrl={existingImageUrl}
            onChange={setSignature}
            onError={setLocalError}
          />

          {localError && (
            <p className="signature-dialog-error" role="alert">
              {localError}
            </p>
          )}

          <div className="signature-dialog-actions">
            <button className="quiet-button" type="button" onClick={onClose}>
              Vazgeç
            </button>
            <button className="primary-button" disabled={saving}>
              {saving ? "Kaydediliyor…" : "İmza ayarını kaydet"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
