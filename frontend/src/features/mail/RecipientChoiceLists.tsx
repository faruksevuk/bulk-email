import type { Contact } from "../../types/domain";
import { fullName } from "../../utils/format";

export function ChoiceList({
  title,
  values,
  selected,
  onToggle,
}: {
  title: string;
  values: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="choice-group">
      <p>{title}</p>
      {values.length ? (
        values.map((value) => (
          <label className="check-row" key={value}>
            <input
              type="checkbox"
              checked={selected.includes(value)}
              onChange={() => onToggle(value)}
            />
            {value}
          </label>
        ))
      ) : (
        <small>Henüz sektör yok.</small>
      )}
    </div>
  );
}

export function ContactChoiceList({
  title,
  contacts,
  selected,
  onToggle,
}: {
  title: string;
  contacts: Contact[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="choice-group">
      <p>{title}</p>
      {contacts.length ? (
        contacts.map((contact) => (
          <label className="check-row" key={contact.id}>
            <input
              type="checkbox"
              checked={selected.includes(contact.id)}
              onChange={() => onToggle(contact.id)}
            />
            {fullName(contact)} <small>{contact.email}</small>
          </label>
        ))
      ) : (
        <small>Henüz contact yok.</small>
      )}
    </div>
  );
}
