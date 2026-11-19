const list = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const text = (value) =>
  value === undefined || value === null || value === ''
    ? 'Chưa ghi nhận'
    : typeof value === 'boolean'
    ? value
      ? 'Có'
      : 'Không'
    : typeof value === 'object'
    ? 'Chưa ghi nhận'
    : String(value);
const bytes = (value) =>
  Number.isFinite(Number(value)) && Number(value) >= 0 && value !== null && value !== undefined
    ? `${(Number(value) / 1024 ** 3).toFixed(2)} GB`
    : 'Chưa ghi nhận';
const date = (value) =>
  value && Number.isFinite(new Date(value).getTime())
    ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false })
    : 'Chưa ghi nhận';
function buildDeviceReport(input, generatedAt = new Date()) {
  const d = input.toObject ? input.toObject() : input;
  const sections = [];
  const fields = (title, entries) =>
    sections.push({ title, entries: entries.map(([key, value]) => [key, text(value)]) });
  const table = (title, headers, rows) => {
    const normalized = rows.map((row) => row.map(text));
    const batches = [];
    let batch = [],
      height = 0;
    for (const row of normalized) {
      const estimate =
        16 +
        Math.max(...row.map((cell) => Math.ceil(cell.length / (headers.length === 3 ? 40 : 30)))) *
          15;
      if (batch.length && (height + estimate > 600 || batch.length >= 20)) {
        batches.push(batch);
        batch = [];
        height = 0;
      }
      batch.push(row);
      height += estimate;
    }
    if (batch.length || !batches.length) batches.push(batch);
    sections.push({ title, headers, rows: normalized, batches });
  };
  const nic =
    list(d.networkInterfaces).find((n) => n.default && n.ip4) ||
    list(d.networkInterfaces).find((n) => !n.internal && n.ip4);
  const programs = list(d.program);
  const violations = list(d.infringingSoftware);
  fields('Thông tin quản lý', [
    ['Người sử dụng', d.info?.username],
    ['Nhà máy', d.info?.factory?.name],
    ['Bộ phận', d.info?.part?.name],
    ['Mã thiết bị', String(d._id || '')],
    ['Agent version', d.info?.version],
    ['Ngày đăng ký', date(d.created)],
    ['Heartbeat gần nhất', date(d.lastSeen)],
    ['Bản ghi cập nhật gần nhất', date(d.updated)],
    ['IPv4 chính', nic?.ip4],
    ['MAC chính', d.primaryMac || nic?.mac],
  ]);
  fields('Hệ điều hành & định danh', [
    ['Hệ điều hành', d.osInfo?.distro],
    ['Phiên bản / build', [d.osInfo?.release, d.osInfo?.build].filter(Boolean).join(' / ')],
    ['Kiến trúc', d.osInfo?.arch],
    ['Hostname', d.osInfo?.hostname],
    ['Nhà sản xuất', d.system?.manufacturer],
    ['Model', d.system?.model],
    ['Serial thiết bị', d.system?.serial],
    ['Hardware UUID', d.uuid?.hardware || d.system?.uuid],
    ['Độ tin cậy định danh', d.identityConfidence],
  ]);
  fields('Bộ xử lý & bộ nhớ', [
    ['CPU', [d.cpu?.manufacturer, d.cpu?.brand].filter(Boolean).join(' ')],
    ['Nhân vật lý / luồng', [d.cpu?.physicalCores, d.cpu?.cores].map(text).join(' / ')],
    ['Tốc độ cơ bản', d.cpu?.speed != null ? `${d.cpu.speed} GHz` : null],
    ['RAM tổng', bytes(d.mem?.total)],
    ['RAM đã dùng tại lần thu thập', bytes(d.mem?.used)],
    ['RAM khả dụng', bytes(d.mem?.available)],
  ]);
  table(
    'Thanh bộ nhớ',
    ['Vị trí', 'Dung lượng', 'Loại / tốc độ', 'Nhà sản xuất', 'Serial'],
    list(d.memLayout).map((m) => [
      m.bank,
      bytes(m.size),
      [m.type, m.clockSpeed != null ? `${m.clockSpeed} MHz` : ''].filter(Boolean).join(' / '),
      m.manufacturer,
      m.serialNum,
    ])
  );
  table(
    'Ổ đĩa vật lý',
    ['Tên / model', 'Loại / giao tiếp', 'Dung lượng', 'Serial', 'SMART'],
    list(d.diskLayout).map((m) => [
      m.name,
      [m.type, m.interfaceType].filter(Boolean).join(' / '),
      bytes(m.size),
      m.serialNum,
      m.smartStatus,
    ])
  );
  table(
    'Phân vùng lưu trữ',
    ['Ổ / mount', 'Định dạng', 'Tổng', 'Đã dùng', 'Khả dụng'],
    list(d.fsSize).map((m) => [
      m.mount || m.fs,
      m.type,
      bytes(m.size),
      bytes(m.used),
      bytes(m.available),
    ])
  );
  table(
    'Card đồ họa',
    ['Model', 'Nhà sản xuất', 'VRAM', 'Bus'],
    list(d.graphics?.controllers).map((m) => [
      m.model,
      m.vendor,
      m.vram != null ? `${m.vram} MB` : null,
      m.bus,
    ])
  );
  table(
    'Màn hình',
    ['Model', 'Kết nối', 'Độ phân giải', 'Tần số'],
    list(d.graphics?.displays).map((m) => [
      m.model,
      m.connection,
      m.resolutionX && m.resolutionY ? `${m.resolutionX} × ${m.resolutionY}` : null,
      m.currentRefreshRate != null ? `${m.currentRefreshRate} Hz` : null,
    ])
  );
  fields('Mainboard & firmware', [
    ['Mainboard', [d.baseboard?.manufacturer, d.baseboard?.model].filter(Boolean).join(' ')],
    ['Serial mainboard', d.baseboard?.serial],
    ['BIOS vendor', d.bios?.vendor],
    ['BIOS version', d.bios?.version],
    ['BIOS release', d.bios?.releaseDate],
    ['Chassis', d.chassis?.type],
  ]);
  table(
    'Kết nối mạng',
    ['Interface', 'IPv4 / subnet', 'MAC', 'Loại', 'Trạng thái'],
    list(d.networkInterfaces).map((m) => [
      m.iface,
      [m.ip4, m.ip4subnet].filter(Boolean).join(' / '),
      m.mac,
      m.type,
      m.operstate,
    ])
  );
  table(
    'Kiểm soát phần mềm',
    ['Phần mềm', 'Quy tắc', 'Mức độ', 'Trạng thái'],
    violations.map((m) => [
      m.detectedName || m.appName,
      m.identify,
      m.levelViolation,
      m.isLicensed ? 'Đã duyệt ngoại lệ' : 'Cần xác minh giấy phép',
    ])
  );
  table(
    'Ngoại lệ bản quyền đã duyệt',
    ['Phần mềm / quy tắc', 'Người duyệt', 'Ngày duyệt', 'Ghi chú'],
    list(d.licensedSoftware).map((m) => [
      m.appName || m.identify,
      m.approvedBy,
      date(m.approvedAt),
      m.note,
    ])
  );
  fields('Thông tin Windows license', [
    ['Windows edition', d.windowsKey?.name],
    ['License channel', d.windowsKey?.productkeychannel],
    ['License status (agent)', d.windowsKey?.licensestatus],
  ]);
  table(
    'Microsoft Office được ghi nhận',
    ['Sản phẩm', 'Ghi chú'],
    list(d.office).map((m) => [m.productName, 'Thông tin từ agent; cần đối chiếu giấy phép'])
  );
  table(
    'Phần mềm đã cài đặt',
    ['#', 'Tên phần mềm', 'Phiên bản', 'Nhà phát hành', 'Ngày cài'],
    programs.map((m, index) => [
      index + 1,
      m.DisplayName || m.appName || m.name,
      m.DisplayVersion || m.appVersion || m.version,
      m.Publisher || m.appPublisher || m.publisher,
      m.InstallDate || m.appInstallDate,
    ])
  );
  table(
    'Thiết bị USB được ghi nhận',
    ['Tên', 'Nhà sản xuất', 'Device ID'],
    list(d.usb).map((m) => [m.name, m.manufacturer, m.deviceId || m.id])
  );
  table(
    'Máy in',
    ['Tên', 'Trạng thái', 'Máy in mặc định'],
    list(d.printer).map((m) => [m.name, m.status, m.default])
  );
  table(
    'Thiết bị âm thanh',
    ['Tên', 'Nhà sản xuất', 'Loại'],
    list(d.audio).map((m) => [m.name, m.manufacturer, m.type])
  );
  table(
    'Thiết bị Bluetooth',
    ['Tên', 'Nhà sản xuất', 'Loại', 'Địa chỉ'],
    list(d.bluetoothDevices).map((m) => [
      m.name || m.device,
      m.manufacturer,
      m.type,
      m.macDevice || m.mac,
    ])
  );
  table(
    'Dịch vụ hệ thống',
    ['Tên', 'Tên hiển thị', 'Trạng thái', 'Chế độ khởi động'],
    list(d.services).map((m) => [
      m.name,
      m.displayName,
      m.running === undefined ? m.state : m.running ? 'Running' : 'Stopped',
      m.startmode || m.startType,
    ])
  );
  return {
    hostname: text(d.osInfo?.hostname),
    id: String(d._id || ''),
    generatedAt: date(generatedAt),
    inventoryAt: date(d.updated),
    online: d.isOnline === true,
    softwareCount: programs.length,
    violationCount: violations.filter((m) => !m.isLicensed).length,
    ram: bytes(d.mem?.total),
    sections,
  };
}
module.exports = { buildDeviceReport };
