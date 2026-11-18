# Nhận diện phần mềm từ inventory — phiên bản 2

Triển khai ngày 18/11/2026. Dùng trực tiếp object đang được `get-installed-apps` gửi lên,
không cần đổi cấu trúc `program` hoặc cài collector mới cho phần nhận diện này.

## Cách sử dụng

1. Vào SoftwareCheck, tạo mới hoặc sửa một rule.
2. Dán **một object JSON hợp lệ** vào ô mẫu, chọn **Điền từ mẫu**. JSON dùng dấu ngoặc kép;
   không dán `0:`, HTML entities, hoặc mã JavaScript có dấu nháy đơn. Không có `eval`.
3. Kiểm tra tên, Publisher, identifier và các URL đã điền. Nhập các alias vào Keywords nếu cần.
4. Để trống giới hạn version nếu rule áp dụng cho mọi phiên bản. Các giới hạn là bao gồm cả đầu mút.
5. Chọn **Kiểm tra mẫu** để chạy engine thật ở backend mà không lưu hay tác động thiết bị.
6. Chỉ lưu sau khi đã xem kết quả và chọn mức độ vi phạm phù hợp với chính sách tổ chức.

Ví dụ JSON tối thiểu từ mẫu của người dùng:

```json
{
  "appIdentifier": "40078385-F676-4C61-9A9C-F9028599D6D3_is1",
  "DisplayName": "NVM for Windows 1.2.2",
  "DisplayVersion": "1.2.2",
  "Publisher": "Author Software Inc.",
  "URLInfoAbout": "https://github.com/coreybutler/nvm-windows"
}
```

Nhập mẫu không tự lưu rule hay đưa NVM vào blacklist. Việc coi sản phẩm nào là vi phạm vẫn do
quản trị quyết định. `InstallLocation`, tên người dùng, icon và UninstallString không được dùng
làm định danh sản phẩm vì phụ thuộc máy/cài đặt. Matcher không chạy lệnh gỡ cài đặt hoặc truy cập path.

## Quy tắc

- Tên hoặc keywords dùng ranh giới token Unicode; không còn so substring hai chiều.
- Giữ `C++`, `C#`, edition và năm sản phẩm; chỉ bỏ đuôi version có dấu chấm và kiến trúc xác định.
- Hỗ trợ DisplayName/appName, Publisher/appPublisher, DisplayVersion/appVersion.
- Identifier so chính xác, không phân biệt hoa/thường. Không tự bỏ `_is1` hoặc gom mọi GUID.
- Publisher so chính xác sau chuẩn hóa hoa/thường/khoảng trắng, không coi là chữ ký đã xác minh.
- URL được parse, so origin/path/query; bỏ fragment và tham số UTM/gclid/fbclid. Giữ các query
  khác để không gom sản phẩm có `?id=` khác nhau. Không chấp nhận credentials hoặc scheme ngoài HTTP(S).
- Trong một nhóm publishers/identifiers/productUrls: bất kỳ giá trị nào khớp là đủ. Giữa các nhóm
  đã cấu hình: tất cả đều phải khớp. Không đủ dữ liệu thì không kết luận khớp rule đó.
- Identifier/URL có thể nhận diện khi tên đổi; publisher đơn độc không nhận diện mọi sản phẩm
  của một hãng. Excludes luôn được áp dụng, kể cả khi identifier khớp.
- So phiên bản bằng từng thành phần số, tối đa 8 thành phần; ví dụ `1.10 > 1.2`.
  Version thiếu/không đọc được sẽ không khớp rule có giới hạn. Không suy diễn edition từ tên đã rút gọn.
- Nhiều rule khớp: ưu tiên độ đặc hiệu identifier → URL → publisher → tên; khi bằng nhau chọn
  severity cao hơn, rồi ID ổn định. Không phụ thuộc thứ tự DB. Một sản phẩm trả rule được chọn
  để giữ tương thích các màn hình hiện tại.
- `match.confidence` HIGH/MEDIUM là thứ bậc bằng chứng của rule, không phải xác suất đã hiệu chuẩn.
  Metadata Registry có thể bị sửa; HIGH không đồng nghĩa chứng nhận chữ ký, giấy phép hoặc chống giả mạo.

`softwareMatcher.js` là module thuần; `softwareHelper.js` chỉ thêm tải rule từ DB. Rule được chuẩn
bị và biên dịch pattern một lần mỗi lần tải, dùng lại trong vòng đánh giá. Không gọi cloud cho từng app.

## Hợp đồng bổ sung và tích hợp

SoftwareCheck giữ các field cũ, thêm `publishers`, `identifiers`, `productUrls` theo dạng `[{tag}]`,
và `versionMin`, `versionMax`. Rule chỉ có tên/keywords vẫn chạy, không cần migration phá dữ liệu.

Endpoint mới: `POST /api/software-check/preview`, có xác thực admin và quyền read như nhóm route
quản trị. Body `{program, rule}`; trả `{success, result: {matched, match}}`. Không lưu DB, không gọi agent.

Finding giữ appName/identify/levelViolation, thêm detectedName, softwareCheckId và
`match: {engineVersion: 2, confidence, matchedBy, evidence}`. Modal vi phạm hiển thị bằng chứng.
Inventory response thêm `hasNewViolations`; agent mới dùng trường này để tránh thông báo lặp,
agent cũ vẫn đọc `isViolated`. Các đường dẫn endpoint cũ được giữ nguyên.

Create, inventory, cron, installed-apps thủ công, checkInstalledSoftware, báo cáo tổng hợp và API
chi tiết đều dùng chung evaluator. Danh sách inventory phần mềm giữ nguyên ý nghĩa hiển thị tất
cả sản phẩm, nhưng những rule khớp tường minh không bị bộ lọc driver/runtime mặc định che mất.
Nhóm hiển thị phân biệt publisher, version, identifier và rule để tránh gộp hai sản phẩm khác nhau.

Ngoại lệ bản quyền hiện có vẫn được xét trên từng máy. Các lần duyệt mới lưu `softwareCheckId`
để giữ hiệu lực khi đổi tên rule; ngoại lệ cũ chưa có ID tiếp tục fallback theo identify. Ngoại lệ cũ
cần được duyệt lại để gắn ID trước khi đổi tên sản phẩm. Chưa bổ sung thời hạn entitlement hoặc catalog riêng.

Kết quả được cache trong Device.infringingSoftware. Đổi/bật/tắt/xóa rule enqueue tái đánh giá
inventory đã lưu bằng cursor, không đợi máy gửi inventory khác. Job được gộp trong từng process,
có retry khi DB lỗi; cron tracking cũng yêu cầu reconcile để hồi phục sau restart. Đây chưa phải
hàng đợi phân tán bền vững. Với triển khai nhiều backend instance, cần chuyển job sang queue chung.

Update cache có kiểm tra `updated` để tránh ghi đè inventory/license đã thay đổi trong lúc xử lý.
Inventory/manual trả 409 khi có xung đột để quét lại. Payload inventory không được tự cấp ngoại lệ
hay ghi đè các field quyết định. Program sai định dạng không được thay thế snapshot đang lưu.
Create/cron/manual chỉ phát thông báo cho finding mới/thay đổi so snapshot trước; inventory trả
cờ tương ứng cho agent. Đây là dedup theo trạng thái, chưa có outbox/ack đảm bảo giao thông báo.
Re-evaluation rule cập nhật dashboard; chưa gửi thông báo riêng cho mọi finding do thay rule tạo ra.

## Kiểm chứng

- Backend `npm.cmd test`: 35/35 đạt, gồm 28 test mới về matcher, schema, controller, preview,
  ngoại lệ và re-evaluation. Test fixture dùng object NVM và tình huống sai publisher/identifier,
  URL giả, version thiếu/sai, Unicode, excludes, đổi tên rule, notification và các luồng tích hợp.
- Agent `npm.cmd test`: 31/31 đạt, bao gồm TypeScript compilation. Chạy ngoài sandbox cho HTTP localhost.
- Frontend `npm.cmd run build:production`: đạt; vẫn có cảnh báo bundle lớn từ Vite.
- ESLint ba file giao diện sửa: đạt.
- `node backend/scripts/audit-software-matching.js`: demo offline engine v2 thành công.

Các test tích hợp dùng model/network mock, schema validation dùng Mongoose thật không kết nối DB.
Chưa chạy UI end-to-end, live MongoDB hoặc benchmark trên đội máy production. Chưa triển khai
lên backend/agent đang cài; các lệnh kiểm chứng không đổi database hoặc chính sách thực tế.

## Phần chưa thuộc bản triển khai này

Collector nhiều tài khoản Windows, MSIX, portable/process, Authenticode/hash, catalog chuẩn hóa
riêng, feedback/học alias, audit/rollback phiên bản rule và phép đo precision/recall trên dữ liệu
thực tế vẫn là các giai đoạn tiếp theo trong kế hoạch. Một inventory rỗng hợp lệ do thư viện đã
nuốt lỗi vẫn chưa phân biệt được với không có ứng dụng: cần collector có coverage/error metadata.
Không khớp rule không chứng minh máy compliant nếu collector chưa nhìn thấy ứng dụng đó.

Bản này triển khai phần nhận diện nhiều trường từ object hiện có và thống nhất các caller, không
khẳng định đã đạt tỷ lệ phát hiện 99% hoặc có thể kết luận phần mềm crack từ Registry.
