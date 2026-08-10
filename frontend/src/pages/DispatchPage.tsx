import { useEffect, useState } from "react";
import { api } from "../services/api-client";
import type { MailGroup } from "../types/domain";

const statusLabels: Record<string, string> = {
  preparing: "Hazırlanıyor", queued: "Kuyrukta", running: "Gönderiliyor",
  paused: "Duraklatıldı", cancelling: "İptal ediliyor", completed: "Tamamlandı",
  cancelled: "İptal edildi", failed: "Başarısız",
};

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : "—";
}

export function DispatchPage({ onError }: { onError: (message: string) => void }) {
  const [groups, setGroups] = useState<MailGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try { setGroups(await api<MailGroup[]>("/mail-groups")); }
    catch (error) { onError(error instanceof Error ? error.message : "Gönderim akışı yüklenemedi"); }
    finally { if (!silent) setLoading(false); }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  const change = async (id: string, action: "pause" | "resume" | "cancel") => {
    if (action === "cancel" && !window.confirm("Bu grubun bekleyen mailleri iptal edilsin mi?")) return;
    setUpdatingId(id);
    try {
      await api<MailGroup>(`/mail-groups/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      await load(true);
    } catch (error) { onError(error instanceof Error ? error.message : "İşlem tamamlanamadı"); }
    finally { setUpdatingId(null); }
  };

  return <section className="dispatch-page" aria-live="polite">
    <div className="dispatch-intro">
      <div><h2>Gönderim akışı</h2><p>Her SMTP hesabında tek seferde yalnızca bir mail gönderilir. Sayfa 5 saniyede bir güncellenir.</p></div>
      <button className="quiet-button" type="button" onClick={() => void load()} disabled={loading}>Yenile</button>
    </div>
    {loading && !groups.length ? <p className="empty-state">Gönderim grupları yükleniyor…</p> : !groups.length ? <p className="empty-state">Henüz kuyrukta bir gönderim yok. Mail sayfasından güvenli gönderim başlatın.</p> : <div className="dispatch-list">
      {groups.map((group) => {
        const finished = group.sentCount + group.failedCount + group.uncertainCount + group.skippedCount + group.cancelledCount;
        const percent = group.totalCount ? Math.round((finished / group.totalCount) * 100) : 100;
        const busy = updatingId === group.id;
        return <article className="dispatch-group" key={group.id}>
          <div className="dispatch-group-head"><div><h3>{group.name}</h3><p>{group.smtpCredential.name} · {group.smtpCredential.fromEmail} · {formatDate(group.createdAt)}</p></div><span className={`dispatch-status ${group.status}`}>{statusLabels[group.status]}</span></div>
          <div className="dispatch-progress" role="progressbar" aria-label={`${group.name} ilerlemesi`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div>
          <div className="dispatch-counts"><span><strong>{finished}</strong> / {group.totalCount} işlendi</span><span>{group.pendingCount} bekliyor</span><span>{group.sentCount} gönderildi</span>{group.failedCount > 0 && <span>{group.failedCount} hata</span>}{group.uncertainCount > 0 && <span>{group.uncertainCount} belirsiz</span>}</div>
          <details><summary>{group.batches.length} grup paketi · ayrıntıyı göster</summary><ol className="batch-list">{group.batches.map((batch) => <li key={batch.id}><span>#{batch.sequence}</span><span>{statusLabels[batch.status] ?? batch.status}</span><span>{batch.sentCount}/{batch.totalCount} gönderildi</span><span>{batch.availableAt ? `Açılış: ${formatDate(batch.availableAt)}` : "Bekliyor"}</span></li>)}</ol></details>
          <div className="dispatch-actions">
            {(group.status === "queued" || group.status === "running") && <button className="quiet-button" disabled={busy} onClick={() => void change(group.id, "pause")}>Duraklat</button>}
            {group.status === "paused" && <button className="quiet-button" disabled={busy} onClick={() => void change(group.id, "resume")}>Devam ettir</button>}
            {["queued", "running", "paused"].includes(group.status) && <button className="danger-button" disabled={busy} onClick={() => void change(group.id, "cancel")}>İptal et</button>}
          </div>
        </article>;
      })}
    </div>}
  </section>;
}
