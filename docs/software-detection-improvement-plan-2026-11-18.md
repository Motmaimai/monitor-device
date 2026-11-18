# Kế hoạch nâng cấp phát hiện phần mềm vi phạm

> Baseline trước khi triển khai. Phần nhận diện inventory v2 và hợp nhất caller đã được thực hiện
> sau báo cáo này; xem `docs/software-detection-v2.md` để biết phạm vi, kiểm thử và giới hạn hiện tại.
> Script audit hiện chạy engine v2; bảng lỗi bên dưới là kết quả đã ghi nhận ở baseline.

Ngày rà soát: 18/11/2026. Phạm vi: backend, Windows agent và giao diện quản lý SoftwareCheck.
Đây là kế hoạch kỹ thuật sau khi đọc mã và chạy tình huống mô phỏng; chưa thay đổi logic vận hành.

## 1. Kết luận

Nên chuyển từ danh sách tên/keyword sang hệ thống nhận diện sản phẩm có nhiều nguồn bằng chứng,
sau đó đánh giá chính sách và ngoại lệ riêng. Ưu tiên đầu tiên là thống nhất các bộ so khớp hiện có:
nâng cấp thuật toán ở một API sẽ không giải quyết được các API còn lại đang kết luận khác nhau.

Mục tiêu là tăng đồng thời độ bao phủ và độ chính xác, có thể giải thích từng kết luận và đo được
hiệu quả trên dữ liệu đã gán nhãn. Không có cơ sở để công bố tỷ lệ phát hiện hiện tại hoặc hứa
99–100% khi chưa có tập kiểm chứng đại diện cho máy và phần mềm thực tế.

## 2. Luồng hiện tại và phát hiện từ mã nguồn

| Thành phần | Cơ chế hiện tại | Vấn đề |
|---|---|---|
| Agent `backgroundService.ts` | `getInstalledApps()`, gửi `program` qua inventory vào phút 10 và 40; bỏ gửi nếu hash inventory không đổi | Không có cơ chế nhận diện portable/process riêng trong luồng này; thay rule phải có tái đánh giá độc lập với inventory |
| Thư viện `get-installed-apps/dist/win.js` đang cài | Đọc Uninstall HKLM/HKCU ở hai nhánh 32/64 bit; trả cả Publisher, version, appIdentifier và các giá trị Registry khác | HKCU là tài khoản đang chạy service, không phải toàn bộ người dùng; chưa có AppX, signer, hash; lỗi đọc có thể bị chuyển thành danh sách rỗng |
| `utils/softwareHelper.js` | Chuẩn hóa tên, whole-word identify/keywords, excludes; trả rule khớp đầu tiên | Chỉ truyền tên vào matcher; chưa tận dụng publisher/identifier/version; thứ tự rule ảnh hưởng kết quả; chuẩn hóa mất thông tin |
| `deviceController/create.js` và `cron.js` | Bộ normalize riêng; so `rule.includes(app) || app.includes(rule)` | Báo nhầm do substring; không áp dụng excludes; khác helper |
| `deviceController/installedApps.js` | Một bộ matcher riêng | Keywords được chuyển thành chuỗi rồi truy cập `k.tag`, làm keyword không hoạt động |
| `deviceController/checkInstalledSoftware.js` | MongoDB `$in` tên app với danh sách identify | Chỉ so tên bằng nhau theo collation DB; không normalize, không keywords/excludes; thêm một nguồn kết quả khác engine |
| `inventoryDevice.js` | Dùng helper rồi ghi `softwareInfringement` | Không xét `licensedSoftware` như dịch vụ chi tiết; có thể bật lại cờ sau khi đã duyệt ngoại lệ |
| `softwareViolationService.js` | Dùng helper, sau đó annotate theo `licensedSoftware.identify` | Đã có chỗ phù hợp để hợp nhất, nhưng ngoại lệ phụ thuộc tên identify có thể sửa; chưa có thời hạn/phạm vi version |
| `softwareDevice.js` | Lọc ignoreKeywords/ignorePublishers trước khi trả inventory | Bộ lọc trình bày có thể che phần mềm cần rà soát; không nên dùng làm nguồn sự thật cho engine |
| SoftwareCheck model/form | identify, keywords, excludes, severity, enabled | Chưa có product ID ổn định, điều kiện nhiều trường, version rule, bằng chứng, preview hoặc duyệt thay đổi |

Cron tracking mặc định mỗi giờ, nhưng có thể được cấu hình trong DB. Không khẳng định lịch
đang chạy hoặc tài khoản service thực tế vì không đọc môi trường production trong đợt này.

### Tình huống đã tái hiện

Chạy `node backend/scripts/audit-software-matching.js`. Script nạp mã matcher hiện tại trong VM,
thay DB/HTTP/cron bằng mock; không gọi agent, không đọc inventory thật và không khởi chạy job.

| Tình huống giả lập | Kết quả quan sát |
|---|---|
| Rule `Remote tools`, keyword `rustdesk`, app `RustDesk` | Helper và cron phát hiện; quét thủ công không phát hiện |
| Rule `git`, app `Digital Tools` | Helper không khớp; matcher thủ công và cron báo vi phạm |
| Rule `anydesk`, exclude `service`, app `AnyDesk Service` | Helper loại trừ; hai matcher cũ vẫn báo |
| Rule `C++ Builder`, app `C Builder` | Các matcher đều khớp vì chuẩn hóa làm mất dấu `++` |
| `Autodesk 3ds Max 2024 (64-bit)` | Chuẩn hóa một lần còn `2024`, hai lần mất `2024`; không idempotent |
| Hai rule cùng khớp, severity `low_rick` và `critical` | Đảo thứ tự rule làm severity đổi theo |

Đây là bằng chứng lỗi logic trên fixture, không phải phép đo precision/recall trên đội máy.
Bộ `npm.cmd test` backend hiện có 7/7 test đạt, nhưng chưa có kiểm thử chuyên biệt cho matcher
phần mềm. Không thể dùng kết quả bộ test đó để xác nhận độ chính xác của SoftwareCheck.

## 3. Kiến trúc đề xuất

```text
Registry / AppX / tiến trình / file ứng viên
                 ↓
Evidence có nguồn, thời điểm, trạng thái thu thập
                 ↓
Catalog: nhận diện sản phẩm + phiên bản + độ tin cậy
                 ↓
Policy: phạm vi máy/nhóm + mức độ + ngoại lệ/bản quyền
                 ↓
Finding có bằng chứng + giải thích + vòng đời
                 ↓
Dashboard / rà soát / thông báo khi có chuyển trạng thái
```

### 3.1. Thu thập đủ dữ liệu trước khi nâng độ nhạy

- Giữ Registry HKLM 32/64 bit; bổ sung các hive người dùng đã được nạp trong HKEY_USERS,
  ghi nhận SID và phạm vi machine/user. Profile chưa truy cập được phải là coverage thiếu,
  không kết luận người dùng đó không có phần mềm. Chỉ thiết kế đọc profile offline nếu thực sự cần.
- Bổ sung gói AppX/MSIX theo người dùng bằng collector riêng, có kiểm tra quyền và phiên bản OS.
- Thu thập tiến trình đang chạy theo lịch có giới hạn; lấy đường dẫn executable rồi đọc metadata
  `ProductName`, `OriginalFilename`, `FileDescription`, `CompanyName`, `FileVersion`.
- Với file ứng viên: kiểm tra Authenticode và SHA-256 theo nhu cầu. Giữ trạng thái
  valid/invalid/unsigned/unknown; lỗi truy cập không được hiểu thành file an toàn.
- Portable chưa chạy: quét thư mục được quản trị cấu hình, có giới hạn độ sâu/số file/thời gian;
  không hứa phát hiện portable ở mọi vị trí. Tránh quét toàn ổ đĩa hoặc USB liên tục.
- Ghi `collectorVersion`, `scanId`, `observedAt`, `source`, `coverage`, lỗi và độ đầy đủ snapshot.
  Snapshot rỗng do lỗi không được xóa mọi phát hiện trước đó.
- Cache metadata/hash theo danh tính file, kích thước và thời gian sửa; vô hiệu khi file thay đổi.
  Hạn chế concurrency, có timeout, jitter, backoff và gửi delta; full reconcile định kỳ.

Registry đã cung cấp trường publisher/version/product-code cho MSI; MSIX có collector riêng;
Authenticode cho phép kiểm tra thông tin chữ ký file. Các nền tảng này được mô tả trong
[Uninstall Registry](https://learn.microsoft.com/en-us/windows/win32/msi/uninstall-registry-key),
[Get-AppxPackage](https://learn.microsoft.com/en-us/powershell/module/appx/get-appxpackage?view=windows-11) và
[Get-AuthenticodeSignature](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/get-authenticodesignature?view=powershell-7.5).

### 3.2. Tách nhận diện sản phẩm và vi phạm

Catalog có `productId` nội bộ bất biến, canonicalName, vendor, aliases, package identifiers,
MSI identifiers và executable fingerprints đã kiểm chứng. ProductCode/hash có thể thay đổi khi
nâng cấp; chúng là bằng chứng liên kết về productId, không thay thế toàn bộ catalog.

Engine nhận toàn bộ evidence thay vì chỉ `appName`, trả productId, version, confidence band,
matchedRuleIds và lý do. Sau đó policy mới quyết định allowed/denied/review/unknown theo
máy/nhóm, sản phẩm, phiên bản và ngoại lệ. Severity và confidence là hai trường khác nhau.

Ưu tiên nhận diện theo tính đặc hiệu:

1. Fingerprint cụ thể đã duyệt: package identity/product code hoặc hash của đúng bản phát hành.
2. Chữ ký hợp lệ kết hợp metadata sản phẩm và điều kiện phiên bản.
3. Tên chính xác kết hợp publisher/identifier bổ trợ.
4. Alias/whole-token chưa đủ bằng chứng: đưa vào review.
5. Fuzzy match: chỉ gợi ý ứng viên để quản trị xác nhận.

Không coi Publisher trong Registry là chữ ký số. Không cho phép mọi sản phẩm chỉ vì cùng một
signer; không coi hash chưa biết hoặc file không ký là bằng chứng vi phạm. Không cộng điểm giả
cho nhiều trường cùng xuất phát từ một nguồn. Confidence ban đầu là thứ bậc bằng chứng, không
phải xác suất đã hiệu chuẩn. Ngưỡng sẽ được chọn bằng tập dữ liệu gán nhãn.

Matcher phải deterministic, normalization idempotent, giữ nguyên tên thô và giữ ký tự có ý nghĩa
như `++`/`#`. Tách version/architecture/edition thành trường riêng. So khớp tất cả rule liên quan,
giải quyết bằng độ đặc hiệu/priority rõ ràng; xung đột chưa phân giải thì review, không lấy rule
đầu tiên theo thứ tự DB. Nếu hỗ trợ regex, giới hạn độ phức tạp và kiểm tra an toàn khi lưu rule.

### 3.3. Phân biệt cấp phép, ngoại lệ và phần mềm bị cấm

Không thể suy ra phần mềm crack hoặc có giấy phép hợp lệ chỉ từ tên, chữ ký hay hash.
Những tín hiệu này giúp nhận diện sản phẩm/build; việc cấp phép cần chứng cứ riêng.

- Policy bị cấm theo tổ chức và yêu cầu giấy phép là các loại khác nhau.
- Approval hiện tại trong `licensedSoftware` là một ngoại lệ do quản trị ghi nhận; cần giữ lịch sử.
- Mở rộng entitlement/exception bằng productId, device/group scope, version/edition, thời hạn,
  người duyệt, lý do và tham chiếu chứng cứ.
- Ngoại lệ giấy phép không tự động vượt một chính sách cấm bảo mật. Quy tắc ưu tiên phải rõ.
- Unknown/insufficient coverage khác với compliant; không biến thiếu dữ liệu thành an toàn.

### 3.4. Kết quả có thể giải thích và vận hành

Finding cần có deviceId, productId, ruleVersion, policyVersion, evidenceRefs, confidenceBand,
severity, decision, firstSeen/lastSeen và trạng thái open/review/excepted/resolved/stale.
Một vòng quét đầy đủ xác nhận gỡ cài đặt mới được resolve; mất kết nối chỉ làm dữ liệu stale.

Giao diện cho biết tên thô, sản phẩm nhận diện, nguồn/bằng chứng, rule nào khớp, ngoại lệ nào áp
dụng và lần quét cuối. Thêm preview rule trên inventory đã lưu, xem số máy bị ảnh hưởng,
so sánh trước/sau, audit thay đổi và rollback rule version.

Thông báo theo chuyển trạng thái và fingerprint finding; có cooldown, retry/ack, không lặp
thông báo mỗi lần quét. API chi tiết, báo cáo, cờ trên Device và thông báo dùng chung evaluation.
Khi sửa rule/ngoại lệ, enqueue tái đánh giá dữ liệu đã có, không chờ máy cài thêm phần mềm.

## 4. Hợp đồng dữ liệu và tương thích

Giữ payload `program` và API v1 trong thời gian chuyển đổi. Thêm DTO inventory/evidence v2
được version hóa, có capability của agent; chưa có trường mới phải là unknown, không làm mất
hỗ trợ agent cũ. Bộ adapter ánh xạ DisplayName/appName, Publisher/appPublisher và version.

Các nhóm dữ liệu đề xuất, tên chưa phải API đã triển khai:

- SoftwareProduct: productId, vendor, aliases, verified identifiers.
- SoftwareDetectionRule: version, productId, structured conditions, priority, evidence requirements.
- SoftwarePolicy: phạm vi áp dụng, hành động, severity, điều kiện phiên bản.
- SoftwareEntitlement/Exception: productId, phạm vi, hiệu lực, người duyệt, chứng cứ.
- SoftwareEvidence/Finding: dữ liệu nguồn, evaluation version, timestamps và kết luận.

Đầu vào telemetry phải xác thực danh tính agent theo device, kiểm tra schema và allowlist trường;
không tin client tự ghi decision/severity/entitlement. `inventoryDevice.js` hiện spread req.body
vào `$set`; route nằm dưới `/api-public` không gắn middleware admin tại điểm mount trong
`app.js`. Cần kiểm tra thêm bảo vệ triển khai/reverse proxy và thiết kế credential agent;
không kết luận mức độ phơi bày ra Internet chỉ từ tên route.

Tạo index theo truy vấn thực tế, thí dụ finding theo device/status/product và evidence theo
device/source/observedAt. Đặt retention/giới hạn dung lượng và audit riêng; không lưu binary,
command line hoặc tài liệu người dùng nếu không cần. Không để phát hiện phụ thuộc gọi cloud
trên từng file. Rollout DB additive trước, API producer tiếp theo, agent và UI sau cùng.

## 5. Lộ trình triển khai

Ước lượng sơ bộ 4–6 tuần cho một người triển khai xuyên module và có máy Windows kiểm thử;
điều chỉnh sau giai đoạn đo baseline. Chưa gồm rollout rộng hoặc xác minh giấy phép với vendor.

| Giai đoạn | Công việc và phạm vi | Điều kiện hoàn thành |
|---|---|---|
| P0 — 3–5 ngày | Tập fixtures gán nhãn, thống nhất matcher dùng chung; sửa keyword, excludes, normalize, thứ tự rule; dùng chung evaluation ngoại lệ; kiểm kê đường dẫn caller | Cùng snapshot/rule/policy phải ra cùng kết quả ở create, cron, inventory, manual, báo cáo; hồi quy được tái hiện và sửa |
| P1 — khoảng 1 tuần | DTO v2, productId/catalog, structured rules, finding/evidence; migration rule cũ thành legacy-name-only; giữ mapping identify cũ | Agent cũ vẫn hoạt động; rule mới có preview, audit/version và rollback; chưa tự nâng name-only thành high-confidence |
| P2 — 1–2 tuần | Collector per-user Registry, AppX, executable/process, signature/hash có cache và giới hạn | Test Windows dưới SYSTEM và user; các nhóm installed/per-user/MSIX/portable chạy có coverage riêng; không xóa findings khi scan lỗi |
| P3 — khoảng 1 tuần | Review queue, feedback đúng/sai, gợi ý alias, rule simulation, notification dedup, job tái đánh giá | Feedback tạo đề xuất có bằng chứng và quản trị duyệt; mọi rule change chạy regression/holdout trước publish |
| Pilot — khoảng 1 tuần, có thể chồng lấn | Shadow trên nhóm nhỏ đại diện, kiểm tra lỗi và tài nguyên, mở rộng từng đợt | Đạt ngưỡng đo lường đã duyệt; chênh lệch v1/v2 được giải thích; rollback thử thành công |

P0 là đợt ưu tiên nên làm trước; không cần chờ xây toàn bộ catalog mới khắc phục lỗi hiện tại.

## 6. Đo lường chất lượng và học từ thực tế

Xây tập chuẩn từ inventory đã giảm dữ liệu định danh và các mẫu Windows kiểm soát được. Gán
nhãn riêng: sản phẩm thật, phiên bản, vi phạm chính sách, entitlement và đủ/thiếu bằng chứng.
Chọn cả phần mềm bị cấm, hợp lệ, tên gần giống, nhiều phiên bản, ngôn ngữ khác và trường hợp lỗi.
Tách development/holdout theo sản phẩm/build và thiết bị để tránh dùng cùng mẫu chỉnh rule rồi
tự đánh giá; khóa holdout, gắn version tập dữ liệu. Sản phẩm mới cần một tập đánh giá riêng.

Các chỉ số bắt buộc:

- Precision = TP/(TP+FP): bao nhiêu kết luận vi phạm là đúng.
- Recall = TP/(TP+FN): phát hiện được bao nhiêu vi phạm đã biết trong tập kiểm chứng.
- False positives trên 1.000 lượt đánh giá hợp lệ, review rate, unknown rate.
- Coverage theo nguồn/tài khoản/loại phần mềm; không chỉ đo trên phần mềm collector đã nhìn thấy.
- Detection latency p50/p95 tính từ cài đặt/khởi chạy được ghi nhận trong thử nghiệm; độ trễ từ
  lúc telemetry đến server đo riêng. Offline và portable chưa chạy phải báo riêng.
- CPU/RAM, thời gian quét, số file/byte được hash và lượng telemetry tăng thêm so baseline.

Mục tiêu nghiệm thu đề xuất, chưa phải kết quả đã đạt: precision high-confidence >=99%, recall
>=95% trên tập installed/MSIX bị cấm thuộc catalog kiểm chứng. Báo riêng portable đang chạy,
portable chưa chạy và sản phẩm ngoài catalog; không suy rộng tỷ lệ đó cho mọi phần mềm.
Luôn công bố cỡ mẫu, khoảng tin cậy và FP/FN tuyệt đối; mẫu ít chưa đủ chứng minh mục tiêu 99%.

Ngưỡng tài nguyên và độ trễ cần chốt sau benchmark máy yếu/mạnh. Trong pilot chỉ theo dõi/cảnh
báo có kiểm soát, chưa tự kill process/gỡ ứng dụng. Mở rộng theo nhóm đại diện, thí dụ 5% → 20%
→ toàn bộ, chỉ khi các gate đạt; khi vi phạm gate thì dừng mở rộng và rollback rule/engine.

Để chất lượng tăng dần: unknown → gom nhóm theo evidence → quản trị gán nhãn → thêm fingerprint
đã xác minh → chạy regression/holdout → publish rule version → theo dõi drift. AI có thể hỗ trợ
gợi ý nhóm/alias và giải thích cho người duyệt, không tự tạo blacklist hoặc tự coi nhận xét là sự thật.

## 7. Bộ kiểm thử bắt buộc khi triển khai

- So khớp: exact/alias/token, Unicode, `C++`/`C#`, punctuation, version/edition, dữ liệu null/sai kiểu,
  normalization idempotence, nhiều rule xung đột và thứ tự đầu vào đảo ngẫu nhiên.
- Bằng chứng: tên giống khác publisher; đổi tên executable còn OriginalFilename; signed/unsigned,
  chữ ký lỗi/không kiểm tra được; hash thay sau nâng cấp; không có quyền đọc executable.
- Collector Windows: HKLM 32/64, nhiều SID, tài khoản SYSTEM, profile chưa load, AppX nhiều user,
  portable chạy/tắt, file biến mất khi quét, path Unicode và thư mục không đủ quyền.
- Policy: cho phép/cấm/review/unknown; ngoại lệ một máy không sang máy khác; hết hạn/thu hồi;
  đổi tên identify không làm mất productId; entitlement không vượt policy cấm ngoài phạm vi.
- Vòng đời: scan partial/rỗng/lỗi; snapshot đến sai thứ tự; duplicate; offline; gỡ cài đặt; đổi rule
  khi inventory không đổi; đồng thời cập nhật license và inventory; notification chỉ gửi khi cần.
- Tích hợp: create/manual/cron/inventory/report cùng kết luận; agent v1/v2; schema rejection,
  telemetry sai device; replay idempotent; migration và rollback không mất dữ liệu.

Nếu sau này cần ngăn thực thi, lập giai đoạn riêng dùng cơ chế Windows phù hợp và bắt đầu ở audit
mode. Microsoft cũng khuyến nghị thử policy App Control ở audit mode trước enforcement:
[App Control policy rules](https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/design/select-types-of-rules-to-create).
Không gắn tự động khóa mạng hoặc kill process vào bộ fuzzy matcher trong kế hoạch nhận diện này.
