type Props = {
  active: boolean;
  label: string;
  detail: string;
  onClick: () => void;
};

export function NavItem({ active, label, detail, onClick }: Props) {
  return (
    <button
      className={`nav-item ${active ? "is-active" : ""}`}
      type="button"
      onClick={onClick}
    >
      <span>{label}</span>
      <small>{detail}</small>
    </button>
  );
}
