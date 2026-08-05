import type { AuditLog } from "../types/domain";
import { formatDate, fullName } from "../utils/format";

export function AuditPage({ auditLogs }: { auditLogs: AuditLog[] }) {
  return (
    <section className="table-card audit-card">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Teslimat izi</p>
          <h2>Son gönderimler</h2>
        </div>
        <span className="metric">
          {auditLogs.filter((log) => log.status === "sent").length} başarılı
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Tarih</th><th>Alıcı</th><th>Konu</th><th>SMTP</th><th>Durum</th></tr></thead>
          <tbody>
            {auditLogs.map((log) => (
              <tr key={log.id}>
                <td>{formatDate(log.sentAt)}</td>
                <td>
                  <strong>{log.contact ? fullName(log.contact) : "Silinmiş contact"}</strong>
                  <small>{log.recipientEmail ?? log.contact?.email ?? "—"}</small>
                </td>
                <td>{log.subject || <span className="muted-copy">Konu yok</span>}</td>
                <td>{log.smtpCredential.name}</td>
                <td>
                  <span className={`status-badge ${log.status === "sent" ? "active" : "failed"}`}>
                    {log.status === "sent" ? "Gönderildi" : "Başarısız"}
                  </span>
                  {log.reason && <small className="failure-reason">{log.reason}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!auditLogs.length && <p className="empty-state">Henüz gönderim kaydı yok.</p>}
      </div>
    </section>
  );
}
