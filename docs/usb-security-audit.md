# USB Device Control — Audit & Refactor

Audit theo yêu cầu "Physical USB Identity + Managed Computer Identity + Explicit Authorization".

## A. Root cause

**Kết luận quan trọng:** lỗi "uỷ quyền theo port" mô tả trong đề **không tồn tại ở code hiện tại**.
Hệ USB đã được refactor ở các vòng trước và hiện dùng mô hình đúng:

- Định danh: `usbId = vid_pid_serial` (`deriveUsbId`), **độc lập với port/hub/drive-letter/controller**.
  `parseSerial` coi id có `&` ở node cuối (Windows tự sinh, phụ thuộc vị trí) là **không có serial**.
- Enforcement: `Disable-PnpDevice`/`Enable-PnpDevice` theo **instance cụ thể** (không tắt hub/controller,
  không đụng HID/chuột/phím/USB-Wifi — `Test-Storage` loại trừ các class đó).
- Backend: `UsbWhitelist` có **unique index `{ device, usbId }`** → phê duyệt theo cặp USB+máy.
  `usbCheck`/`policies` tra cứu theo `{ device, usbId }` → USB A duyệt ở máy A không ảnh hưởng máy B.
- Default-deny; `approve/reject/revoke` gated `hasPermission('update')` + cập nhật điều kiện nguyên tử
  (findOneAndUpdate với `status $in`), an toàn khi hai admin thao tác đồng thời.

Vì vậy các kịch bản trong đề đã đúng với code hiện tại: USB A any-port cùng quyết định; USB B cùng port → block;
USB A sang máy B chưa duyệt → block; revoke → block.

**Lỗ hổng thực sự còn lại (đã xử lý):** USB **không có serial thật** → mọi chiếc cùng VID/PID gộp vào
một `usbId = vid_pid_UNKNOWN`. Duyệt một chiếc sẽ **vô tình cho phép mọi chiếc cùng model** trên máy đó
(vi phạm T15/T16). UI cũng chưa hiển thị độ tin cậy định danh.

File liên quan: `it-agent/apps/agent-service/src/services/usbService.ts`,
`backend/.../usbWhileListController/{usbCheck,policies}.js`, `backend/models/appModels/UsbWhitelist.js`,
`frontend/src/pages/UsbWhileList/index.jsx`.

## B. Implementation

**Identity confidence (Phase 2/3)** — chính sách **STRICT** (chọn bởi chủ dự án):

- Agent `classifyConfidence(d)`:
  - `VERIFIED`: VID+PID+serial thật → chiếc duy nhất.
  - `AMBIGUOUS`: VID+PID nhưng không serial → gộp id, không phân biệt được.
  - `UNSUPPORTED`: không có VID/PID hoặc không có instance để enforce.
- Agent gate cuối trong `handleDevice`: **chỉ VERIFIED mới có thể ALLOW**; AMBIGUOUS/UNSUPPORTED luôn
  block ở runtime dù server có duyệt (`usb.ambiguous_block` được log). Vẫn đăng ký lên server để admin thấy.
- Agent gửi `identityConfidence` trong `usb-check`.
- Backend:
  - `UsbWhitelist.identityConfidence` (enum VERIFIED/AMBIGUOUS/UNSUPPORTED, default AMBIGUOUS).
  - `usbCheck`: lưu confidence; **trả `allowed:false` nếu không VERIFIED** dù đã approved.
  - `policies`: chỉ phát `allow:true` cho hàng **approved AND VERIFIED** → cache policy không bao giờ mở cho ambiguous.
- Frontend: thêm cột **"Định danh"** (badge Chắc chắn/Không chắc/Không hỗ trợ) + **cảnh báo đỏ** trong modal
  khi duyệt thiết bị không VERIFIED (nêu rõ agent sẽ không cho phép ở runtime).

**Migration (an toàn, không phá dữ liệu):** `backend/scripts/backfill-usb-confidence.js`
(`npm run backfill-usb-confidence`) — điền `identityConfidence` cho bản ghi cũ: có serial → VERIFIED, else AMBIGUOUS.
Bản ghi phê duyệt lịch sử **được giữ nguyên**; theo chính sách strict, hàng AMBIGUOUS chỉ **ngừng cấp phép runtime**
(có thể đảo lại nếu đổi sang chính sách nới lỏng).

## C. Validation

Unit test (agent, `npm test` — chạy logic thuần, không cần Windows), tất cả **23/23 pass**:

- T01 default-deny, T02 allow khi approved (decide).
- T14: hai serial khác nhau cùng VID/PID → id độc lập; duyệt A không allow B.
- T15/T16: không serial (hoặc trùng/giả) → gộp id và **không bao giờ VERIFIED** → strict block.
- classifyConfidence VERIFIED/AMBIGUOUS/UNSUPPORTED.
- Giữ nguyên: parseSerial (serial thật vs Windows-gen), isEnforceableStorage (không đụng HID/Net).

Cần **phần cứng Windows thật** (không thể trong môi trường này): T03/T04/T05 (đổi port/đổi máy),
T07/T08 (revoke + reconnect qua port khác), T09/T10 (restart agent/Windows), T17 (hub HID+storage),
T18 (revoke khi đang mount), UASP/BOX. Kiến trúc đã đúng cho các case này nhưng **chưa chạy thực tế**.

Pre-existing (đã sửa trong vòng này): test `/hook/start-remote` còn kỳ vọng 501 — đã cập nhật theo hành vi
mới (400 khi thiếu tham số, 409 khi không có desktop).

## D. Final security confirmation

Với thiết bị **VERIFIED** (có serial thật):

- `USB A + Computer A = APPROVED` → ALLOW ✅ (per-pair, unique index `{device, usbId}`).
- `USB A + Computer B = BLOCKED` ✅ (policy theo từng máy).
- `USB B + Computer A = BLOCKED` ✅ (usbId khác do serial khác).
- `USB A + Any Port on Computer A = SAME AUTHORIZATION` ✅ (id theo serial, enforce theo instance serial, không theo port).

Với thiết bị **AMBIGUOUS/UNSUPPORTED** (không serial thật): **luôn BLOCK** ở runtime (strict), không thừa hưởng
quyền của chiếc khác — đóng T15/T16.

**Giới hạn còn lại (trung thực):**
1. `Disable-PnpDevice` chặn *đường PnP/driver* của thiết bị; đây là cơ chế Windows hỗ trợ tốt cho USB mass-storage
   nhưng **chưa được kiểm chứng end-to-end trên phần cứng** trong môi trường này. Với yêu cầu enforcement cấp OS mạnh hơn
   (policy cài đặt thiết bị qua Group Policy / `DeviceInstallRestrictions`), cần thành phần đặc quyền riêng — ngoài phạm vi thay đổi này.
2. Serial do thiết bị tự khai; **serial bị giả mạo/clone** vẫn có thể giả danh một chiếc VERIFIED. Hash id không làm
   serial giả trở nên đáng tin. Đây là giới hạn cố hữu của mọi hệ định danh USB phần mềm.
3. Chính sách hiện tại là **STRICT**: USB không serial không thể cấp phép theo đơn vị. Nếu cần cho phép (có kiểm soát),
   phải chuyển sang chính sách nới lỏng có chủ đích (field/cờ override), không bật ngầm.
