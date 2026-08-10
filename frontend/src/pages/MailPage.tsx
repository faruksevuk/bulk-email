import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { api } from "../services/api-client";
import { AttachmentsCard } from "../features/mail/AttachmentsCard";
import { DynamicFieldsCard } from "../features/mail/DynamicFieldsCard";
import {
  ChoiceList,
  ContactChoiceList,
} from "../features/mail/RecipientChoiceLists";
import {
  DYNAMIC_FIELDS,
  TOKEN_TRANSFER_TYPE,
  type DynamicField,
  type TokenTarget,
} from "../features/mail/dynamic-fields";
import type {
  Contact,
  MailSettings,
  MailGroup,
  SmtpCredential,
} from "../types/domain";
import { plainTextToHtml } from "../utils/format";

type RecipientMode = "all" | "sectors" | "contacts";

type Props = {
  contacts: Contact[];
  smtpCredentials: SmtpCredential[];
  mailSettings: MailSettings;
  onCompleted: (group: MailGroup) => void;
  onError: (message: string) => void;
};

export function MailPage({
  contacts,
  smtpCredentials,
  mailSettings,
  onCompleted,
  onError,
}: Props) {
  const [mode, setMode] = useState<RecipientMode>("all");
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [excludedSectors, setExcludedSectors] = useState<string[]>([]);
  const [excludedContactIds, setExcludedContactIds] = useState<string[]>([]);
  const [smtpCredentialId, setSmtpCredentialId] = useState("");
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [htmlContent, setHtmlContent] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<MailGroup | null>(null);
  const [showAllConfirmation, setShowAllConfirmation] = useState(false);
  const [tokenTarget, setTokenTarget] = useState<TokenTarget>("htmlContent");
  const [dropTarget, setDropTarget] = useState<TokenTarget | null>(null);
  const [tokenFeedback, setTokenFeedback] = useState("");
  const [insertedClosingBlock, setInsertedClosingBlock] =
    useState<string | null>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const htmlContentRef = useRef<HTMLTextAreaElement>(null);
  const submissionKeyRef = useRef<string | null>(null);

  const sectors = useMemo(
    () =>
      [
        ...new Set(
          contacts
            .map((contact) => contact.sector)
            .filter((sector): sector is string => Boolean(sector))
        ),
      ].sort(),
    [contacts]
  );
  const activeSmtpCredentials = useMemo(
    () => smtpCredentials.filter((smtp) => smtp.isActive),
    [smtpCredentials]
  );
  const selectedSmtpCredential = useMemo(
    () =>
      activeSmtpCredentials.find((smtp) => smtp.id === smtpCredentialId) ??
      activeSmtpCredentials[0],
    [activeSmtpCredentials, smtpCredentialId]
  );
  const hasUnsubscribeSettings = Boolean(
    mailSettings.unsubscribeBaseUrl.trim() &&
      mailSettings.unsubscribeText.trim()
  );

  useEffect(() => {
    if (
      smtpCredentialId &&
      !activeSmtpCredentials.some((smtp) => smtp.id === smtpCredentialId)
    ) {
      setSmtpCredentialId("");
    }
  }, [activeSmtpCredentials, smtpCredentialId]);

  const toggleValue = (
    value: string,
    values: string[],
    setValues: (next: string[]) => void
  ) => {
    setValues(
      values.includes(value)
        ? values.filter((item) => item !== value)
        : [...values, value]
    );
  };

  const insertDynamicField = (
    field: DynamicField,
    target: TokenTarget = tokenTarget,
    selection?: { start: number; end: number }
  ) => {
    const element =
      target === "subject" ? subjectRef.current : htmlContentRef.current;
    const value = target === "subject" ? subject : htmlContent;
    const start = selection?.start ?? element?.selectionStart ?? value.length;
    const end = selection?.end ?? element?.selectionEnd ?? start;
    const nextValue = `${value.slice(0, start)}${field.token}${value.slice(end)}`;
    const nextCaret = start + field.token.length;

    if (target === "subject") setSubject(nextValue);
    else setHtmlContent(nextValue);

    setTokenTarget(target);
    setTokenFeedback(
      `${field.label}, ${target === "subject" ? "konuya" : "mail gövdesine"} eklendi.`
    );

    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleTokenDragOver = (
    event: DragEvent<HTMLInputElement | HTMLTextAreaElement>,
    target: TokenTarget
  ) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDropTarget(target);
  };

  const handleTokenDrop = (
    event: DragEvent<HTMLInputElement | HTMLTextAreaElement>,
    target: TokenTarget
  ) => {
    event.preventDefault();
    const token =
      event.dataTransfer.getData(TOKEN_TRANSFER_TYPE) ||
      event.dataTransfer.getData("text/plain");
    const field = DYNAMIC_FIELDS.find((item) => item.token === token);
    setDropTarget(null);
    if (!field) return;

    insertDynamicField(field, target, {
      start:
        event.currentTarget.selectionStart ?? event.currentTarget.value.length,
      end: event.currentTarget.selectionEnd ?? event.currentTarget.value.length,
    });
  };

  const toggleClosing = () => {
    if (insertedClosingBlock) {
      setHtmlContent((current) => {
        const index = current.lastIndexOf(insertedClosingBlock);
        if (index === -1) return current;
        return `${current.slice(0, index)}${current.slice(
          index + insertedClosingBlock.length
        )}`;
      });
      setInsertedClosingBlock(null);
      return;
    }

    const closingText = mailSettings.closingText.trim();
    if (!closingText) return;

    const block = `${htmlContent.trim() ? "\n<br><br>\n" : ""}${plainTextToHtml(
      closingText
    )}`;
    setHtmlContent((current) => `${current}${block}`);
    setInsertedClosingBlock(block);
  };

  const estimatedRecipientCount = useMemo(() => {
    const excluded = new Set(excludedContactIds);
    const available = contacts.filter(
      (contact) =>
        !contact.isUnsubscribed &&
        !excluded.has(contact.id) &&
        !excludedSectors.includes(contact.sector ?? "")
    );

    if (mode === "all") return available.length;
    if (mode === "sectors") {
      return available.filter((contact) =>
        selectedSectors.includes(contact.sector ?? "")
      ).length;
    }
    return available.filter((contact) =>
      selectedContactIds.includes(contact.id)
    ).length;
  }, [
    contacts,
    excludedContactIds,
    excludedSectors,
    mode,
    selectedContactIds,
    selectedSectors,
  ]);

  const send = async () => {
    if (!hasUnsubscribeSettings) {
      onError(
        "Gönderimden önce Ayarlar bölümünde abonelikten çıkma adresini tanımlayın."
      );
      return;
    }

    if (!selectedSmtpCredential) {
      onError("Gönderim için aktif bir SMTP hesabı seçin.");
      return;
    }
    setSending(true);
    setResult(null);
    onError("");

    const recipientSelection =
      mode === "all"
        ? {
            mode,
            excludeSectors: excludedSectors,
            excludeContactIds: excludedContactIds,
          }
        : mode === "sectors"
          ? {
              mode,
              sectors: selectedSectors,
              excludeSectors: excludedSectors,
              excludeContactIds: excludedContactIds,
            }
          : {
              mode,
              contactIds: selectedContactIds,
              excludeSectors: excludedSectors,
              excludeContactIds: excludedContactIds,
            };

    const formData = new FormData();
    const groupName = subject.trim() || `Gönderim · ${new Date().toLocaleString("tr-TR")}`;
    formData.append("payload", JSON.stringify({
      name: groupName,
      smtpCredentialId: selectedSmtpCredential.id,
      recipientSelection,
      cc: cc.split(",").map((email) => email.trim()).filter(Boolean),
      subject,
      htmlContent,
    }));
    files.forEach((file) => formData.append("attachments", file));

    try {
      const response = await api<MailGroup>("/mail-groups", {
        method: "POST",
        body: formData,
        headers: {
          "Idempotency-Key": submissionKeyRef.current ?? (submissionKeyRef.current = crypto.randomUUID()),
        },
      });
      setResult(response);
      submissionKeyRef.current = null;
      onCompleted(response);
    } catch (requestError) {
      onError(
        requestError instanceof Error
          ? requestError.message
          : "E-posta gönderilemedi"
      );
    } finally {
      setSending(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!hasUnsubscribeSettings) {
      onError(
        "Gönderimden önce Ayarlar bölümünde abonelikten çıkma adresini tanımlayın."
      );
      return;
    }
    if (mode === "all") {
      setShowAllConfirmation(true);
      return;
    }
    void send();
  };

  return (
    <form className="mail-layout" onSubmit={submit}>
      <section className="compose-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">İçerik</p><h2>Mesajı hazırla</h2></div>
        </div>

        <AttachmentsCard files={files} onChange={setFiles} onError={onError} />
        <DynamicFieldsCard
          activeTarget={tokenTarget}
          onInsert={(field) => insertDynamicField(field)}
          onDragEnd={() => setDropTarget(null)}
        />
        <p className="sr-only" aria-live="polite">{tokenFeedback}</p>

        <label>
          Konu <span>isteğe bağlı</span>
          <input
            ref={subjectRef}
            className={dropTarget === "subject" ? "token-drop-zone is-active" : "token-drop-zone"}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            onFocus={() => setTokenTarget("subject")}
            onDragEnter={() => setDropTarget("subject")}
            onDragLeave={() => setDropTarget(null)}
            onDragOver={(event) => handleTokenDragOver(event, "subject")}
            onDrop={(event) => handleTokenDrop(event, "subject")}
            placeholder="Örn. Şirketiniz için kısa bir not"
          />
        </label>
        <label>
          HTML gövde <span>isteğe bağlı</span>
          <textarea
            ref={htmlContentRef}
            className={dropTarget === "htmlContent" ? "token-drop-zone is-active" : "token-drop-zone"}
            value={htmlContent}
            onChange={(event) => setHtmlContent(event.target.value)}
            onFocus={() => setTokenTarget("htmlContent")}
            onDragEnter={() => setDropTarget("htmlContent")}
            onDragLeave={() => setDropTarget(null)}
            onDragOver={(event) => handleTokenDragOver(event, "htmlContent")}
            onDrop={(event) => handleTokenDrop(event, "htmlContent")}
            placeholder="Merhaba,"
            rows={12}
          />
        </label>
        <div className="closing-control">
          <div>
            <strong>Hazır bitiş metni</strong>
            <small>
              {insertedClosingBlock
                ? "Mail gövdesine eklendi."
                : mailSettings.closingText
                  ? "Gövdenin sonuna bir boşlukla eklenir."
                  : "Ayarlar bölümünden bir bitiş metni tanımlayın."}
            </small>
          </div>
          <button
            className="quiet-button"
            type="button"
            disabled={!insertedClosingBlock && !mailSettings.closingText.trim()}
            onClick={toggleClosing}
          >
            {insertedClosingBlock ? "Bitişi kaldır" : "Bitişi ekle"}
          </button>
        </div>
      </section>

      <aside className="delivery-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">Teslimat</p><h2>Kime gönderilecek?</h2></div>
        </div>

        <label>
          SMTP hesabı <span>boşsa ilk aktif hesap</span>
          <select
            value={smtpCredentialId}
            onChange={(event) => setSmtpCredentialId(event.target.value)}
          >
            <option value="">Otomatik seç</option>
            {activeSmtpCredentials.map((smtp) => (
              <option key={smtp.id} value={smtp.id}>{smtp.name} · {smtp.fromEmail}</option>
            ))}
          </select>
        </label>

        <div className={selectedSmtpCredential && selectedSmtpCredential.signatureMode !== "none" ? "signature-status is-ready" : "signature-status"}>
          <strong>Hesap imzası</strong>
          <small>
            {selectedSmtpCredential && selectedSmtpCredential.signatureMode !== "none"
              ? `${selectedSmtpCredential.name} ${selectedSmtpCredential.signatureMode === "image" ? "görsel" : "HTML"} imzası otomatik eklenecek.`
              : selectedSmtpCredential
                ? `${selectedSmtpCredential.name} için imza tanımlı değil.`
                : "Aktif bir SMTP hesabı seçildiğinde imza durumu gösterilir."}
          </small>
        </div>

        {!hasUnsubscribeSettings && (
          <div className="unsubscribe-status" role="status">
            <strong>Gönderim kilitli</strong>
            <small>
              Ticari e-postalara zorunlu abonelikten çıkma bağlantısı eklemek
              için Ayarlar bölümünü tamamlayın.
            </small>
          </div>
        )}

        <div className="mode-tabs" role="tablist" aria-label="Alıcı seçimi">
          {(["all", "sectors", "contacts"] as RecipientMode[]).map((nextMode) => (
            <button
              key={nextMode}
              className={mode === nextMode ? "selected" : ""}
              type="button"
              onClick={() => {
                setMode(nextMode);
                setShowAllConfirmation(false);
              }}
            >
              {nextMode === "all" ? "Herkes" : nextMode === "sectors" ? "Sektörler" : "Kişiler"}
            </button>
          ))}
        </div>

        {mode === "sectors" && (
          <ChoiceList
            title="Dahil sektörler"
            values={sectors}
            selected={selectedSectors}
            onToggle={(sector) =>
              toggleValue(sector, selectedSectors, setSelectedSectors)
            }
          />
        )}
        {mode === "contacts" && (
          <ContactChoiceList
            title="Dahil contact'lar"
            contacts={contacts}
            selected={selectedContactIds}
            onToggle={(id) =>
              toggleValue(id, selectedContactIds, setSelectedContactIds)
            }
          />
        )}
        {mode === "all" && (
          <p className="selection-hint">
            Abonelikten çıkmamış tüm contact’lar başlangıç kümesine alınır.
          </p>
        )}

        <details className="exclusions">
          <summary>Hariç tutmalar</summary>
          <ChoiceList
            title="Sektörleri çıkar"
            values={sectors}
            selected={excludedSectors}
            onToggle={(sector) =>
              toggleValue(sector, excludedSectors, setExcludedSectors)
            }
          />
          <ContactChoiceList
            title="Kişileri çıkar"
            contacts={contacts}
            selected={excludedContactIds}
            onToggle={(id) =>
              toggleValue(id, excludedContactIds, setExcludedContactIds)
            }
          />
        </details>

        <label>
          CC <span>virgülle ayırın</span>
          <input
            value={cc}
            onChange={(event) => setCc(event.target.value)}
            placeholder="yonetici@sirket.com"
            inputMode="email"
          />
        </label>

        <button className="primary-button" disabled={sending || !hasUnsubscribeSettings} type="submit">
          {sending ? "Kuyruğa ekleniyor…" : "Güvenli gönderimi başlat"}
        </button>
        {result && (
          <p className="send-result">
            {result.totalCount} alıcı güvenli gönderim kuyruğuna eklendi.
          </p>
        )}
      </aside>

      {showAllConfirmation && (
        <div className="confirmation-backdrop" role="presentation">
          <section
            className="confirmation-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirmation-title"
          >
            <p className="eyebrow">Gönderim teyidi</p>
            <h2 id="confirmation-title">Tüm uygun contact’lara gönderilsin mi?</h2>
            <p>
              Mevcut seçimle yaklaşık <strong>{estimatedRecipientCount}</strong>{" "}
              contact e-posta alacak. Abonelikten çıkmış kişiler ve hariç
              tuttuklarınız dahil edilmez.
            </p>
            <div className="confirmation-actions">
              <button className="quiet-button" type="button" onClick={() => setShowAllConfirmation(false)}>
                Geri dön
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={() => {
                  setShowAllConfirmation(false);
                  void send();
                }}
              >
                Herkese gönder
              </button>
            </div>
          </section>
        </div>
      )}
    </form>
  );
}
