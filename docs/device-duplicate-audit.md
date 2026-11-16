# Duplicate Devices & Identity Collision — Audit & Fix

## ROOT CAUSE

Thiết bị trùng là **bản ghi Device thật** trong DB (khác `_id`, khác version/user/phòng ban/ngày tạo),
không phải lỗi render frontend (device list dùng `rowKey = _id`, dữ liệu mỗi dòng khác nhau — vd cột
Version 1.1.6/1.1.4/1.2.4 khác nhau).

Nguồn tạo trùng **duy nhất** là endpoint đăng ký `POST /api-public/device/create`
(`backend/.../deviceController/create.js`). Các đường khác an toàn:
- `heartbeat`, `statusDevice`: `findOneAndUpdate({_id}, …)` **không upsert** → không tạo mới.
- `updateInfoAgent`: chỉ `findOne` theo MAC (read-only).
- Agent lưu `device._id` ở config **machine-wide** (`%ProgramData%\ITAgent`) và chỉ đăng ký khi
  chưa có → restart/update service **không** đăng ký lại.

Lỗi nằm ở bộ lọc dedup của `create.js`:
```
{ $or: [ { 'uuid.os': osId }, { 'uuid.hardware': hardwareId } ] }  + upsert:true
```
là **cơ chế chống trùng duy nhất**, và nó hỏng khi:
1. **UUID rỗng/placeholder** — rất phổ biến: VM, bo mạch xuất xưởng với `Default string`,
   `To be filled by O.E.M.`, UUID toàn số 0/F, hoặc image Windows **clone chưa sysprep**. Khi đó
   `osId/hardwareId` rỗng hoặc giống nhau → `$or` **không khớp** (mỗi lần enroll tạo một Device mới →
   trùng chồng chất) **hoặc** khớp nhầm một máy placeholder khác (→ gộp nhầm hai máy = *identity collision*).
2. **Không có unique index** trên định danh chuẩn → hai request đăng ký đồng thời cùng chèn (race, T03).

Kết luận A–F (theo đề): dữ liệu khớp nhất với **B/D/E** — nhiều máy (hoặc nhiều lần enroll image clone)
có UUID rỗng/placeholder nên dedup không gộp được, cộng với thiếu unique index. Phân loại chính xác từng
nhóm phải chạy **script audit read-only** trên DB production (bên dưới).

Files: `backend/.../deviceController/{create.js, deviceIdentity.js}`, `backend/models/appModels/Device.js`.

## FIXES

**Backend (`deviceIdentity.js` + `create.js`)** — định danh chuẩn an toàn:
- `isValidId()` loại **placeholder/junk** (rỗng, <4 ký tự, toàn 0/F, danh sách chuỗi placeholder đã biết).
- `classifyIdentity()` → `confidence` VERIFIED (có uuid.hardware/uuid.os/serial đáng tin) hoặc AMBIGUOUS.
- `buildDeviceQuery()`:
  - Ưu tiên `_id` khi agent gửi và còn sống (idempotent re-register).
  - Chỉ dựng `$or` từ **id đáng tin**; không bao giờ query theo uuid rỗng.
  - Không có định danh đáng tin → trả `null` → `create.js` tạo bản ghi mới gắn cờ
    `needsIdentityReview` (KHÔNG upsert wildcard → không gộp nhầm máy khác).
- `create.js` lưu `identityConfidence`; vẫn giữ xử lý E11000 (duplicate key → trả bản ghi có sẵn).

**Agent / Frontend**: không đổi hành vi — agent đã persist `device._id` machine-wide đúng; device list
đã dùng `_id` làm key và hiển thị dữ liệu thật (không dedup ở FE). Có thể bổ sung badge cảnh báo
`needsIdentityReview` sau (tùy chọn).

## DATABASE

- Field mới trên `Device` (additive, an toàn): `identityConfidence`, `needsIdentityReview`, `mergedInto`.
- Index mới (non-unique, an toàn với dữ liệu trùng hiện có): `idx_device_uuid_hardware`,
  `idx_device_uuid_os`, `idx_device_primary_mac` — tăng tốc dedup lookup + audit; chạy
  `npm run ensure-indexes`.
- **Unique index** trên định danh chuẩn **chỉ nên tạo SAU khi dọn trùng** (nếu tạo trước sẽ fail build
  do đang có trùng). Đề xuất: sau cleanup, thêm partial unique index trên `uuid.hardware` (where valid).
- **Audit read-only**: `npm run audit-duplicate-devices -- --verbose` → gom nhóm theo
  uuid.hardware/uuid.os/mac+hostname và phân loại CONFIRMED_DUPLICATE / IDENTITY_COLLISION /
  POSSIBLE_DUPLICATE / NEEDS_MANUAL_REVIEW, kèm bản ghi canonical đề xuất. **Không ghi gì.**
- **Cleanup DRY-RUN mặc định**: `npm run cleanup-duplicate-devices` (report), `-- --apply` để thực thi.
  Chỉ gộp nhóm CONFIRMED_DUPLICATE; reassign tham chiếu (`DeviceHistory.device`, `UsbWhitelist.device`)
  sang canonical; **bảo toàn ranh giới uỷ quyền USB** (xung đột status cùng usbId → để lại cho người
  duyệt, không tự hợp nhất chính sách); soft-delete bản ghi dư (`removed:true, mergedInto`) — **reversible**,
  không hard-delete. Yêu cầu `mongodump` trước khi `--apply`.

## VALIDATION

- Unit test logic định danh (`backend`, `npm test`), **6/6 pass**:
  T12 (placeholder bị loại), confidence VERIFIED/AMBIGUOUS, T13 (thiếu MAC vẫn dedup theo uuid),
  ambiguous→null (không gộp nhầm), T10/T11 (uuid khác → không gộp dù trùng hostname/MAC),
  idempotent theo `_id` còn sống (T02/T04).
- Cần **phần cứng/thực thi thật** (chưa chạy ở môi trường này): T03 (5 request đồng thời → 1 bản ghi —
  cần unique index sau cleanup để đảm bảo tuyệt đối), T05/T06 restart/reboot, T14 (clone id → collision),
  T20 (cleanup bảo toàn USB/lịch sử — có logic nhưng cần chạy trên dữ liệu thật dry-run trước).
- Backend: `node --check` + require toàn graph OK. Chưa chạy với MongoDB thật (không có ở đây), nên
  audit/cleanup **chưa chạy trên dữ liệu production** — cần bạn chạy dry-run.

## SAFETY

- **Không thao tác phá huỷ**: audit read-only; cleanup mặc định dry-run, soft-delete reversible, không
  hard-delete; chỉ CONFIRMED_DUPLICATE được gộp tự động.
- **Identity collision còn lại**: nếu image clone dùng chung UUID thật (chưa sysprep), hai máy KHÁC nhau
  có thể bị xem là một. Cleanup đã chặn tự động gộp khi serial+mac mâu thuẫn (→ IDENTITY_COLLISION, để
  người duyệt). UUID/serial do firmware khai báo nên **vẫn có thể bị giả/clone** — không có định danh phần
  mềm nào tuyệt đối.
- **Khuyến nghị vận hành**: sysprep khi tạo image (regenerate MachineGuid/SMBIOS); chạy
  `audit-duplicate-devices` định kỳ; chạy `cleanup --apply` sau khi review dry-run + backup; sau khi sạch,
  thêm partial unique index để chặn trùng tận gốc.
