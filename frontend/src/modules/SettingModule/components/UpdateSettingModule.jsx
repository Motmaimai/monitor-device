import UpdateSettingForm from './UpdateSettingForm';
export default function UpdateSettingModule({
  config,
  children,
  withUpload = false,
  uploadSettingKey = null,
}) {
  return (
    <section className="settings-panel">
      <div className="settings-panel-heading">
        <div>
          <h2>{config.SETTINGS_TITLE}</h2>
        </div>
      </div>
      <UpdateSettingForm
        config={config}
        withUpload={withUpload}
        uploadSettingKey={uploadSettingKey}
      >
        {children}
      </UpdateSettingForm>
    </section>
  );
}
