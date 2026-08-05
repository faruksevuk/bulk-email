import { useState, type FormEvent } from "react";
import { api } from "../services/api-client";
import type { Contact } from "../types/domain";
import { fullName } from "../utils/format";

type ContactForm = {
  firstName: string;
  lastName: string;
  email: string;
  sector: string;
  company: string;
  location: string;
  description: string;
};

const emptyContactForm: ContactForm = {
  firstName: "",
  lastName: "",
  email: "",
  sector: "",
  company: "",
  location: "",
  description: "",
};

type Props = {
  contacts: Contact[];
  onChanged: () => void;
  onError: (message: string) => void;
};

export function ContactsPage({ contacts, onChanged, onError }: Props) {
  const [form, setForm] = useState<ContactForm>(emptyContactForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateForm = (key: keyof ContactForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const reset = () => {
    setForm(emptyContactForm);
    setEditingId(null);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);

    try {
      await api(editingId ? `/contacts/${editingId}` : "/contacts", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      reset();
      onChanged();
    } catch (requestError) {
      onError(
        requestError instanceof Error
          ? requestError.message
          : "Contact kaydedilemedi"
      );
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (contact: Contact) => {
    setEditingId(contact.id);
    setForm({
      firstName: contact.firstName,
      lastName: contact.lastName ?? "",
      email: contact.email,
      sector: contact.sector ?? "",
      company: contact.company ?? "",
      location: contact.location ?? "",
      description: contact.description ?? "",
    });
  };

  const toggleSubscription = async (contact: Contact) => {
    try {
      await api(`/contacts/${contact.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isUnsubscribed: !contact.isUnsubscribed }),
      });
      onChanged();
    } catch (requestError) {
      onError(
        requestError instanceof Error
          ? requestError.message
          : "Durum güncellenemedi"
      );
    }
  };

  const remove = async (contact: Contact) => {
    if (!window.confirm(`${fullName(contact)} silinsin mi?`)) return;

    try {
      await api(`/contacts/${contact.id}`, { method: "DELETE" });
      onChanged();
    } catch (requestError) {
      onError(
        requestError instanceof Error
          ? requestError.message
          : "Contact silinemedi"
      );
    }
  };

  return (
    <div className="contacts-layout">
      <section className="form-card">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Contact kartı</p>
            <h2>{editingId ? "Contact'ı güncelle" : "Yeni contact ekle"}</h2>
          </div>
          {editingId && (
            <button className="quiet-button" type="button" onClick={reset}>
              Vazgeç
            </button>
          )}
        </div>
        <form onSubmit={save} className="stack-form">
          <label>Ad<input required value={form.firstName} onChange={(event) => updateForm("firstName", event.target.value)} /></label>
          <label>Soyad<input value={form.lastName} onChange={(event) => updateForm("lastName", event.target.value)} /></label>
          <label>E-posta<input required type="email" value={form.email} onChange={(event) => updateForm("email", event.target.value)} /></label>
          <label>Sektör<input value={form.sector} onChange={(event) => updateForm("sector", event.target.value)} /></label>
          <label>Şirket<input value={form.company} onChange={(event) => updateForm("company", event.target.value)} /></label>
          <label>Konum<input value={form.location} onChange={(event) => updateForm("location", event.target.value)} /></label>
          <label>Not<textarea rows={3} value={form.description} onChange={(event) => updateForm("description", event.target.value)} /></label>
          <button className="primary-button" disabled={saving}>
            {saving ? "Kaydediliyor…" : editingId ? "Değişiklikleri kaydet" : "Contact ekle"}
          </button>
        </form>
      </section>

      <section className="table-card">
        <div className="panel-heading">
          <div><p className="eyebrow">Kayıtlar</p><h2>{contacts.length} contact</h2></div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Contact</th><th>Sektör</th><th>Durum</th><th /></tr></thead>
            <tbody>
              {contacts.map((contact) => (
                <tr key={contact.id}>
                  <td><strong>{fullName(contact)}</strong><small>{contact.email}</small></td>
                  <td>{contact.sector ?? "—"}</td>
                  <td>
                    <button
                      className={`status-button ${contact.isUnsubscribed ? "muted" : "active"}`}
                      type="button"
                      onClick={() => void toggleSubscription(contact)}
                    >
                      {contact.isUnsubscribed ? "Abonelik kapalı" : "Aktif"}
                    </button>
                  </td>
                  <td className="row-actions">
                    <button type="button" onClick={() => startEdit(contact)}>Düzenle</button>
                    <button type="button" onClick={() => void remove(contact)}>Sil</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!contacts.length && <p className="empty-state">Henüz contact yok.</p>}
        </div>
      </section>
    </div>
  );
}
