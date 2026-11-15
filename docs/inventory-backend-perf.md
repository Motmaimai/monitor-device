# Tối ưu truy vấn Inventory (Phase 5)

Phạm vi: 4 endpoint kiểm kê theo thiết bị mà trang Inventory dùng:
`/device/software-device`, `/device/service-device`, `/device/office-device`,
`/device/windows-device`. **Giữ nguyên hình dạng response** (tương thích ngược).

## Vấn đề

Mỗi pipeline aggregate trước đây chạy theo thứ tự:
`$match` → `$lookup factories` → `$lookup parts` → `$unwind <mảng>` → `$project`.

Collection `devices` lưu các blob telemetry rất lớn cho từng máy (systeminformation,
toàn bộ mảng kiểm kê…). Vì `$project` nằm **sau** join và unwind nên **toàn bộ document**
(gồm mọi blob không dùng) bị kéo qua join rồi nhân bản theo `$unwind` — tốn I/O và RAM.

## Thay đổi

1. **Project sớm** (`inventoryPipeline.js` → `baseStages`): ngay sau `$match`, chỉ giữ đúng
   các trường cần: một mảng kiểm kê (`program`/`services`/`office`/`windowsKey`),
   `osInfo.hostname`, `info.username`, `info.factory`, `info.part`, và `ip4` (tính sẵn từ
   network interface mặc định — bỏ luôn mảng `networkInterfaces`). Document thu nhỏ **trước**
   khi join + unwind. Output không đổi.
2. **Dùng chung** stage mở đầu cho cả 4 endpoint → nhất quán, dễ bảo trì.
3. **Index** mới trên `Device` hỗ trợ `$match`:
   `idx_device_removed_factory_part = { removed: 1, 'info.factory': 1, 'info.part': 1 }`.

Không đổi: logic gom nhóm/chuẩn hoá tên, lọc publisher, chẩn đoán Windows, phân trang ở
client — tất cả giữ nguyên. Không thao tác phá huỷ dữ liệu.

## Chạy migration index

Index được khai báo trong schema (tự tạo khi `autoIndex` bật). Khi tắt `autoIndex` ở
production, chạy migration **idempotent, không phá huỷ** (`createIndexes`, chỉ tạo index còn
thiếu):

```bash
cd backend
npm run ensure-indexes
```

## Ghi chú

- Phân trang hiện vẫn ở client (API trả toàn bộ nhóm). Nếu dữ liệu lớn hơn nữa, bước tiếp theo
  là chuyển phân trang/sắp xếp xuống server bằng `$skip/$limit` sau `$group` kèm `$facet` để
  đếm tổng — khi đó cần cập nhật đồng bộ cả frontend (đang kỳ vọng mảng đầy đủ).
- Các endpoint `summary-*` dùng pipeline riêng; chưa đụng tới trong phase này.
