import type { DragEvent } from "react";
import {
  DYNAMIC_FIELDS,
  TOKEN_TRANSFER_TYPE,
  type DynamicField,
  type TokenTarget,
} from "./dynamic-fields";

type Props = {
  activeTarget: TokenTarget;
  onInsert: (field: DynamicField) => void;
  onDragEnd: () => void;
};

export function DynamicFieldsCard({ activeTarget, onInsert, onDragEnd }: Props) {
  const targetLabel = activeTarget === "subject" ? "Konu" : "Mail gövdesi";

  const startDragging = (
    event: DragEvent<HTMLButtonElement>,
    field: DynamicField
  ) => {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(TOKEN_TRANSFER_TYPE, field.token);
    event.dataTransfer.setData("text/plain", field.token);
  };

  return (
    <section className="dynamic-fields-card" aria-labelledby="dynamic-fields-title">
      <div className="dynamic-fields-heading">
        <div>
          <p className="eyebrow">Kişiselleştirme</p>
          <h3 id="dynamic-fields-title">Dinamik alanlar</h3>
        </div>
        <span className="token-target-badge">Hedef · {targetLabel}</span>
      </div>
      <p className="dynamic-fields-help">
        Alanı konuya veya mail gövdesine sürükleyin. Tıklarsanız son seçtiğiniz
        alana eklenir.
      </p>
      <div className="dynamic-fields-list">
        {DYNAMIC_FIELDS.map((field) => (
          <button
            className="dynamic-field-chip"
            draggable
            key={field.token}
            type="button"
            onClick={() => onInsert(field)}
            onDragStart={(event) => startDragging(event, field)}
            onDragEnd={onDragEnd}
            aria-label={`${field.label} dinamik alanını ${targetLabel} alanına ekle`}
          >
            <span className="dynamic-field-grip" aria-hidden="true">⠿</span>
            <span>{field.label}</span>
            <small>{field.sample}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
