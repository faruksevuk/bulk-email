import { useEffect, useState, type FormEvent } from "react";
import { api } from "../services/api-client";
import {
  SignatureSettingsDialog,
  type SignatureAccount,
} from "../features/smtp/SignatureSettingsDialog";
import {
  SignatureFields,
  appendSignatureFields,
  createEmptySignatureDraft,
  validateSignatureDraft,
  type SignatureDraft,
} from "../features/smtp/SignatureFields";
import type { MailSettings, SmtpCredential } from "../types/domain";

type SmtpForm = {
  name: string;
  host: string;
  port: string;
  email: string;
  password: string;
};

const smtpHostPresets = [
  { host: "smtp.zoho.eu", label: "Zoho EU Standart" },
  { host: "smtp.zoho.com", label: "Zoho US Standart" },
  { host: "smtp.gmail.com", label: "Gmail / Google Workspace" },
] as const;

const emptySmtpForm: SmtpForm = {
  name: "",
  host: "",
  port: "465",
  email: "",
  password: "",
};

type Props = {
  smtpCredentials: SmtpCredential[];
  mailSettings: MailSettings;
  onChanged: (message: string) => void;
  onError: (message: string) => void;
};

export function SettingsPage({
  smtpCredentials,
  mailSettings,
  onChanged,
  onError,
}: Props) {
  const [form, setForm] = useState<SmtpForm>(emptySmtpForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [closingText, setClosingText] = useState(mailSettings.closingText);
  const [unsubscribeBaseUrl, setUnsubscribeBaseUrl] = useState(
    mailSettings.unsubscribeBaseUrl
  );
  const [unsubscribeText, setUnsubscribeText] = useState(
    mailSettings.unsubscribeText
  );
  const [savingMailSettings, setSavingMailSettings] = useState(false);
  const [signatureAccount, setSignatureAccount] =
    useState<SignatureAccount | null>(null);
  const [newSignature, setNewSignature] =
    useState<SignatureDraft>(createEmptySignatureDraft);
  const [newSignatureError, setNewSignatureError] = useState("");

  useEffect(() => {
    setClosingText(mailSettings.closingText);
    setUnsubscribeBaseUrl(mailSettings.unsubscribeBaseUrl);
    setUnsubscribeText(mailSettings.unsubscribeText);
  }, [
    mailSettings.closingText,
    mailSettings.unsubscribeBaseUrl,
    mailSettings.unsubscribeText,
  ]);

  const change = (key: keyof SmtpForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const reset = () => {
    setForm(emptySmtpForm);
    setEditingId(null);
    setNewSignature(createEmptySignatureDraft());
    setNewSignatureError("");
  };

  const smtpPayload = () => ({
    name: form.name,
    host: form.host,
    port: Number(form.port),
    email: form.email,
    ...(form.password ? { password: form.password } : {}),
  });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    onError("");

    if (!editingId) {
      const validationError = validateSignatureDraft(newSignature);
      if (validationError) {
        setNewSignatureError(validationError);
        return;
      }
    }

    setSaving(true);
    try {
      if (editingId) {
        await api(`/smtp-credentials/${editingId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(smtpPayload()),
        });
      } else {
        const body = new FormData();
        const payload = smtpPayload();
        body.append("name", payload.name);
        body.append("host", payload.host);
        body.append("port", String(payload.port));
        body.append("email", payload.email);
        body.append("password", form.password);
        appendSignatureFields(body, newSignature);

        await api("/smtp-credentials", { method: "POST", body });
      }

      const message = editingId
        ? "SMTP hesabı doğrulandı ve güncellendi."
        : "SMTP bağlantısı başarılı; hesap ve imza kaydedildi.";
      reset();
      onChanged(message);
    } catch (requestError) {
      onError(
        requestError instanceof Error
          ? requestError.message
          : "SMTP hesabı kaydedilemedi"
      );
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (smtp: SmtpCredential) => {
    setEditingId(smtp.id);
    setForm({
      name: smtp.name,
      host: smtp.host,
      port: String(smtp.port),
      email: smtp.fromEmail,
      password: "",
    });
    setNewSignature(createEmptySignatureDraft());
    setNewSignatureError("");
    onError("");
  };

  const toggleActive = async (smtp: SmtpCredential) => {
    try {
      await api(`/smtp-credentials/${smtp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !smtp.isActive }),
      });
      onChanged(
        smtp.isActive
          ? "SMTP hesabı pasifleştirildi."
          : "SMTP hesabı doğrulandı ve aktifleştirildi."
      );
    } catch (requestError) {
      onError(
        requestError instanceof Error
          ? requestError.message
          : "SMTP durumu güncellenemedi"
      );
    }
  };

  const saveMailSettings = async (event: FormEvent) => {
    event.preventDefault();
    setSavingMailSettings(true);
    onError("");

    try {
      await api<MailSettings>("/mail-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          closingText,
          unsubscribeBaseUrl,
          unsubscribeText,
        }),
      });
      onChanged("Varsayılan bitiş metni kaydedildi.");
    } catch (requestError) {
      onError(
        requestError instanceof Error
          ? requestError.message
          : "Bitiş metni kaydedilemedi"
      );
    } finally {
      setSavingMailSettings(false);
    }
  };

  return (
    <div className="settings-layout">
      <div className="settings-form-column">
        <section className="form-card">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{editingId ? "Hesabı düzenle" : "Yeni gönderici"}</p>
              <h2>{editingId ? "SMTP hesabını güncelle" : "SMTP hesabı ekle"}</h2>
            </div>
            {editingId && (
              <button className="quiet-button" type="button" onClick={reset}>Vazgeç</button>
            )}
          </div>
          <form onSubmit={save} className="stack-form">
            <label>Hesap adı<input required value={form.name} onChange={(event) => change("name", event.target.value)} placeholder="Zoho çalışma hesabı" /></label>
            <label>
              SMTP host
              <input required list="smtp-host-presets" value={form.host} onChange={(event) => change("host", event.target.value)} placeholder="Listeden seçin veya manuel girin" autoComplete="off" spellCheck={false} />
              <datalist id="smtp-host-presets">
                {smtpHostPresets.map((preset) => <option key={preset.host} value={preset.host}>{preset.label}</option>)}
              </datalist>
            </label>
            <label>Port<input required type="number" min="1" max="65535" value={form.port} onChange={(event) => change("port", event.target.value)} /></label>
            <label>E-posta<input required type="email" value={form.email} onChange={(event) => change("email", event.target.value)} placeholder="hesap@sirket.com" /></label>
            <label>Parola {editingId && <span>boş bırakırsanız değişmez</span>}<input required={!editingId} type="password" value={form.password} onChange={(event) => change("password", event.target.value)} autoComplete="new-password" /></label>

            {!editingId && (
              <section className="signature-inline-section" aria-labelledby="new-signature-title">
                <div className="signature-inline-heading">
                  <div><p className="eyebrow">İsteğe bağlı</p><h3 id="new-signature-title">Hesap imzası</h3></div>
                  <small>Hesapla birlikte kaydedilir</small>
                </div>
                <SignatureFields value={newSignature} accountName={form.name} onChange={setNewSignature} onError={setNewSignatureError} />
                {newSignatureError && <p className="signature-dialog-error" role="alert">{newSignatureError}</p>}
              </section>
            )}

            <button className="primary-button" disabled={saving}>
              {saving ? "Bağlantı kontrol ediliyor…" : editingId ? "Değişiklikleri kaydet" : "SMTP hesabını kaydet"}
            </button>
          </form>
        </section>

        <section className="form-card mail-defaults-card">
          <div className="panel-heading">
            <div><p className="eyebrow">Mail varsayılanı</p><h2>Hazır bitiş metni</h2></div>
          </div>
          <form onSubmit={saveMailSettings} className="stack-form">
            <label>
              Bitiş metni <span>mail yazarken tek tıkla eklenir</span>
              <textarea rows={5} value={closingText} onChange={(event) => setClosingText(event.target.value)} placeholder={'Bu konuyu görüşmek için buradan toplantı saati seçebilirsiniz.\nİyi günler dileriz.'} />
            </label>
            <section className="unsubscribe-settings" aria-labelledby="unsubscribe-settings-title">
              <div>
                <p className="eyebrow">Zorunlu ticari ileti footer'ı</p>
                <h3 id="unsubscribe-settings-title">Abonelikten çıkma</h3>
                <p>
                  Her mailde kişiye özel bir bağlantı üretilir. Bu adres,
                  backend'in <code>/unsubscribe/:token</code> endpoint'ine yönlenmelidir.
                </p>
              </div>
              <label>
                Public abonelikten çıkma adresi
                <input
                  required
                  type="url"
                  value={unsubscribeBaseUrl}
                  onChange={(event) => setUnsubscribeBaseUrl(event.target.value)}
                  placeholder="https://posta.firmaniz.com/unsubscribe"
                />
              </label>
              <label>
                Bağlantı metni <span>mailde tıklanabilir olarak görünür</span>
                <input
                  required
                  value={unsubscribeText}
                  onChange={(event) => setUnsubscribeText(event.target.value)}
                  placeholder="Abonelikten çık"
                  maxLength={500}
                />
              </label>
            </section>
            <button className="primary-button" disabled={savingMailSettings}>
              {savingMailSettings ? "Kaydediliyor…" : "Bitiş metnini kaydet"}
            </button>
          </form>
        </section>
      </div>

      <section className="table-card">
        <div className="panel-heading">
          <div><p className="eyebrow">Kayıtlı hesaplar</p><h2>{smtpCredentials.length} SMTP hesabı</h2></div>
        </div>
        <div className="smtp-list">
          {smtpCredentials.map((smtp) => (
            <article className="smtp-card" key={smtp.id}>
              <div>
                <strong>{smtp.name}</strong><small>{smtp.fromEmail}</small><small>{smtp.host}:{smtp.port}</small>
                <small>{smtp.signatureMode === "image" ? "Görsel imza" : smtp.signatureMode === "html" ? "Metin / HTML imza" : "İmzasız"}</small>
              </div>
              <div className="smtp-card-actions">
                <button className="quiet-button" type="button" onClick={() => setSignatureAccount(smtp)}>İmza ayarları</button>
                <button className="quiet-button" type="button" onClick={() => startEdit(smtp)}>Düzenle</button>
                <button className={smtp.isActive ? "status-badge active" : "status-badge"} type="button" onClick={() => void toggleActive(smtp)}>
                  {smtp.isActive ? "Aktif · pasifleştir" : "Pasif · aktifleştir"}
                </button>
              </div>
            </article>
          ))}
          {!smtpCredentials.length && <p className="empty-state">Gönderim yapmadan önce bir SMTP hesabı ekleyin.</p>}
        </div>
      </section>

      {signatureAccount && (
        <SignatureSettingsDialog
          account={signatureAccount}
          onClose={() => setSignatureAccount(null)}
          onError={onError}
          onSaved={(message) => {
            setSignatureAccount(null);
            onChanged(message);
          }}
        />
      )}
    </div>
  );
}
