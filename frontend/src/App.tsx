import { useEffect, useState } from "react";
import { NavItem } from "./components/layout/NavItem";
import { AuditPage } from "./pages/AuditPage";
import { ContactsPage } from "./pages/ContactsPage";
import { MailPage } from "./pages/MailPage";
import { DispatchPage } from "./pages/DispatchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { getAppData } from "./services/app-data.service";
import type {
  AuditLog,
  Contact,
  MailSettings,
  Notice,
  Page,
  SmtpCredential,
} from "./types/domain";

const pageTitles: Record<Page, string> = {
  mail: "Yeni gönderim",
  dispatch: "Gönderim akışı",
  contacts: "Contact'lar",
  audit: "Gönderim günlüğü",
  settings: "Gönderici ayarları",
};

function App() {
  const [page, setPage] = useState<Page>("mail");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [smtpCredentials, setSmtpCredentials] = useState<SmtpCredential[]>([]);
  const [mailSettings, setMailSettings] = useState<MailSettings>({
    closingText: "",
    unsubscribeBaseUrl: "",
    unsubscribeText: "Abonelikten çık",
  });
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const showError = (message: string) => {
    setError(message);
    setNotice(null);
  };

  const showNotice = (
    message: string,
    kind: Notice["kind"] = "success"
  ) => {
    setNotice({ message, kind });
    setError(null);
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await getAppData();
      setContacts(data.contacts);
      setSmtpCredentials(data.smtpCredentials);
      setAuditLogs(data.auditLogs);
      setMailSettings(data.mailSettings);
    } catch (requestError) {
      showError(
        requestError instanceof Error
          ? requestError.message
          : "Veriler yüklenemedi"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">PM</span>
          <div>
            <strong>Posta Masası</strong>
          </div>
        </div>

        <nav aria-label="Ana navigasyon">
          <NavItem
            active={page === "dispatch"}
            label="Gönderimler"
            detail="Kuyruk ve durum"
            onClick={() => setPage("dispatch")}
          />
          <NavItem
            active={page === "mail"}
            label="Mail"
            detail="Hazırla ve gönder"
            onClick={() => setPage("mail")}
          />
          <NavItem
            active={page === "contacts"}
            label="Contacts"
            detail={`${contacts.length} kayıt`}
            onClick={() => setPage("contacts")}
          />
          <NavItem
            active={page === "audit"}
            label="Audit"
            detail="Gönderim geçmişi"
            onClick={() => setPage("audit")}
          />
          <NavItem
            active={page === "settings"}
            label="Ayarlar"
            detail="SMTP hesapları"
            onClick={() => setPage("settings")}
          />
        </nav>

        <div className="sidebar-foot">
          <span className="live-dot" />
          <span>{loading ? "Bağlanıyor" : "Yerel servis hazır"}</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">V0 · Toplu e-posta</p>
            <h1>{pageTitles[page]}</h1>
          </div>
          <button
            className="quiet-button"
            type="button"
            onClick={() => void loadData()}
          >
            Yenile
          </button>
        </header>

        {notice && <div className={`notice ${notice.kind}`}>{notice.message}</div>}
        {error && <div className="notice error">{error}</div>}

        {page === "mail" && (
          <MailPage
            contacts={contacts}
            smtpCredentials={smtpCredentials}
            mailSettings={mailSettings}
            onCompleted={(group) => {
              if (group.totalCount === 0) {
                showNotice("Gönderilecek uygun contact bulunamadı.", "warning");
              } else {
                showNotice(`${group.totalCount} alıcı güvenli gönderim kuyruğuna eklendi. Akışı Gönderimler sayfasından takip edebilirsiniz.`);
              }
              setPage("dispatch");
              void loadData();
            }}
            onError={showError}
          />
        )}
        {page === "dispatch" && <DispatchPage onError={showError} />}
        {page === "contacts" && (
          <ContactsPage
            contacts={contacts}
            onChanged={() => {
              showNotice("Contact listesi güncellendi.");
              void loadData();
            }}
            onError={showError}
          />
        )}
        {page === "audit" && <AuditPage auditLogs={auditLogs} />}
        {page === "settings" && (
          <SettingsPage
            smtpCredentials={smtpCredentials}
            mailSettings={mailSettings}
            onChanged={(message) => {
              showNotice(message);
              void loadData();
            }}
            onError={showError}
          />
        )}
      </main>
    </div>
  );
}

export default App;
