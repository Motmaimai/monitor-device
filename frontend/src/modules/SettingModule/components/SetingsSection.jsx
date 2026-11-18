export default function SetingsSection({ title, description, children }) {
  return (
    <section className="settings-form-section">
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <div className="settings-form-fields">{children}</div>
    </section>
  );
}
