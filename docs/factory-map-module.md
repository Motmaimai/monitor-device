# Factory map — thiết kế và triển khai

## Giải pháp cho khoảng 1.500 thiết bị

Không hiển thị toàn bộ tên máy trên ảnh tổng thể. Module dùng các mức hiển thị:

1. **Factory / mặt bằng:** vùng bộ phận, tên vùng và số thiết bị đã đặt; chưa vẽ từng máy.
2. **Part / khu vực hoặc zoom >= 2×:** hiện điểm theo bộ phận và gom các vị trí gần nhau thành cụm.
3. **Chi tiết:** bấm cụm để zoom; hiện tên máy khi đủ thoáng hoặc đang chọn. Các máy trùng tọa độ
   vẫn có danh sách chọn ở mức zoom tối đa, không bị che vĩnh viễn.

Đây là áp dụng kỹ thuật phân mức chi tiết và gom cụm theo mức zoom; có thể tham khảo ví dụ
[Mapbox clustering](https://docs.mapbox.com/mapbox-gl-js/example/cluster/). Bản triển khai dùng
SVG và lưới theo pixel màn hình, không cài Mapbox/Leaflet và không gửi CAD hay tọa độ tới dịch vụ bản đồ bên ngoài.

Ảnh nhà máy là tọa độ cục bộ, không phải kinh/vĩ độ. Lưu x/y trong khoảng 0–1 theo toàn ảnh giúp
giữ vị trí khi resize, pan hoặc zoom. Không quy đổi ra mét khi chưa có bản vẽ/tỷ lệ chuẩn.

Danh sách thiết bị chỉ render 30 mục/trang. API lấy các trường cần cho vị trí và trạng thái,
không gửi inventory phần mềm/phần cứng đầy đủ cho từng máy. Cụm được tính O(n), cắt các điểm
ngoài viewport và không gộp chéo khu vực. Khung nhìn tổng thể mặc định không render 1.500 điểm.

## Cách sử dụng

1. Vào **Bản đồ thiết bị** trong menu (`/factory-map`), chọn Factory.
2. Chọn **Thêm mặt bằng**, đặt tên tòa nhà/tầng. Có thể dùng ảnh CAD tham chiếu đã cung cấp
   hoặc tải PNG/JPEG khác, tối đa 4 MB. Mỗi tầng/khu chi tiết nên có mặt bằng riêng.
3. Bật **Chỉnh sửa vị trí** → **Khoanh vùng**. Kéo hình chữ nhật hoặc bấm hai góc đối diện,
   gắn vùng với một Part, đặt tên và màu. Có thể nhập các tọa độ phần trăm bằng bàn phím.
4. Lọc Part, tìm hostname/người dùng/IP/MAC trong danh sách **Chưa đặt**.
5. Kéo thiết bị vào vùng đúng bộ phận. Hoặc chọn máy rồi bấm điểm đích; có form nhập tọa độ
   trong bảng chi tiết. Điểm đã đặt có thể kéo lại hoặc dùng phím mũi tên để tinh chỉnh.
6. Bấm **Lưu** để áp dụng cả vùng và vị trí. Có hoàn tác tối đa 30 bước, bỏ thay đổi và cảnh báo
   trước khi đổi Factory/mặt bằng, rời trang bằng liên kết nội bộ hoặc reload trình duyệt.
7. Khi xem: bấm vùng/cụm hoặc chọn máy trong danh sách để tìm vị trí; lọc online/offline/vi phạm,
   mở monitor/history của máy theo quyền và xuất tọa độ CSV.

Các lựa chọn click/nhập tọa độ và nút pan/zoom là phương án thay cho bắt buộc kéo chuột,
theo [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements/).
Không tuyên bố đã kiểm định đầy đủ WCAG chỉ từ các điều khiển này.

Ảnh cung cấp chứa tổng mặt bằng và các hình tầng phụ, độ phân giải khoảng 1.000 pixel chiều ngang.
Ảnh này phù hợp tham chiếu và chia vùng; nên xuất ảnh CAD từng tầng/khu với độ phân giải cao hơn
để xác định bàn/máy chính xác. Module không phân tích DWG/PDF, không đoán ranh giới Part,
không tự tạo vị trí giả cho 1.500 thiết bị.

## Quan hệ dữ liệu và quy tắc

Trong dữ liệu hiện tại Part chưa có trường Factory. Thiết bị có `info.factory` và `info.part`.
Module giữ nguyên mô hình cũ: map thuộc một Factory; mỗi vùng trên map gắn một Part. Một Part
có thể có nhiều vùng/tầng. Khi đặt vị trí, backend kiểm tra đồng thời Factory và Part của thiết bị.

Collection mới `FactoryMap` chứa thông tin mặt bằng, vùng và vị trí; không sửa device inventory,
không đổi quan hệ Factory/Part hiện có, không tạo máy mới khi kéo thả.

- Tối đa 200 vùng/map, 10.000 vị trí/map, 2.000 thay đổi vị trí/request.
- x/y và kích thước vùng phải hữu hạn, nằm trong ảnh; mỗi điểm phải nằm trong vùng của mình.
- Một device có một vị trí vật lý giữa các map/tầng: unique multikey index trên `placements.device`.
  Filter chỉ index map có device; backend còn khử trùng/kiểm tra trong từng document.
  MongoDB phân biệt uniqueness giữa các document và trong một mảng như mô tả ở
  [unique multikey indexes](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/).
- Trước khi ghi, backend tạo/kiểm tra các index qua `createIndexes()`, kể cả khi deployment tắt
  `autoIndex`. Thiếu quyền tạo index sẽ báo lỗi; không âm thầm bỏ qua ràng buộc.
- Di chuyển sang map khác: mở map cũ, gỡ vị trí và lưu, rồi đặt ở map mới. Không chuyển hai
  document theo kiểu nửa chừng mà bỏ qua xung đột. Bảng chi tiết có nút mở map đang giữ vị trí.
- Đổi bộ phận của vùng đang chứa máy hoặc thu hẹp vùng làm máy ra ngoài bị từ chối; cần dời/gỡ trước.
  Xóa vùng trong editor sẽ gỡ các marker bên trong bản nháp, có xác nhận, và được lưu nguyên tử.
- Thiết bị đã xóa/chuyển Factory/Part được nhận diện là vị trí cần kiểm tra, không render thành
  vị trí hợp lệ. Có thao tác dọn các điểm cũ; không xóa bản ghi thiết bị.
- `revision` tăng sau mỗi lần lưu; compare-and-swap ngăn người sửa sau ghi đè bản của người khác.
  409 giữ bản nháp để người dùng kiểm tra trước khi tải lại.
- Kiểm tra metadata thiết bị và ghi map là hai bước khác collection. Nếu thiết bị đổi Part đồng
  thời với một lần lưu, lần đọc tiếp theo sẽ đánh dấu vị trí không hợp lệ để rà soát. Không tuyên bố
  có transaction xuyên Device/FactoryMap trong môi trường MongoDB standalone.

Vị trí là dữ liệu người quản lý xác nhận, không phải GPS/RTLS. Trạng thái online dùng cùng cửa sổ
heartbeat 10 phút của hệ thống, tại thời điểm tải gần nhất; không tự polling toàn bộ ảnh nền liên tục.
Di chuyển máy ngoài thực tế không tự thay đổi marker. Bộ lọc Part/status áp dụng cho bản đồ;
ô tìm kiếm dùng cho danh sách, chọn kết quả để focus máy.

## API và bảo vệ ảnh

Tất cả route nằm dưới `/api/factory-map`, đi qua middleware xác thực admin đang dùng và
`hasPermission` theo action. Không có endpoint map dưới `api-public`.

| Method | Path | Quyền / dữ liệu |
|---|---|---|
| GET | `/catalog` | read; danh sách Factory/Part |
| GET | `/reference` | read; ảnh CAD tham chiếu |
| GET | `/list?factory=...` | read; metadata mặt bằng, không có raster |
| POST | `/create` | create; Factory, tên, tầng, nền tham chiếu hoặc PNG/JPEG |
| GET | `/read/:id` | read; map, raster và device summary của Factory |
| PATCH | `/save/:id` | update; `{revision, zones?, changes?}` |

Phản hồi read/reference có `Cache-Control: private, no-store`. Ảnh tham chiếu lưu trong
`backend/assets/factory-maps/reference.png`, ngoài thư mục static public. Ảnh upload lưu trong
document, mặc định không được select; chỉ request read map mới lấy raster. Chấp nhận PNG/JPEG,
kiểm tra header/kích thước, từ chối SVG/data URL tùy ý và ảnh quá lớn. Giới hạn 20.000 pixel mỗi
chiều và 80 triệu pixel toàn ảnh. Đây là kiểm tra container/header, không phải dịch vụ kiểm duyệt file.

Đường dẫn ảnh, Factory và background không thể bị đổi qua endpoint save layout. Generic audit
ghi người dùng, revision và changes; dữ liệu raster bị loại khỏi body audit để tránh nhân đôi file.
Việc đổi ảnh nền sau khi đã đặt vị trí chưa được cung cấp: tạo map mới để tránh lệch vị trí cũ.

Quyền theo cùng role hiện tại: tracker/readOnly xem, staff/staffAdmin/admin sửa; createOnly có
thể tạo mặt bằng nhưng không sửa layout. Chưa thêm ACL riêng theo nhà máy vì hệ thống hiện tại
chưa có ràng buộc này; deployment cần ACL hẹp hơn phải bổ sung ở tầng xác thực truy cập Factory.

## Kiểm chứng và vận hành

- Backend manifest: `npm.cmd test` — 49/49 test đạt tại đợt triển khai, gồm 14 test module map.
- Frontend geometry: `node --test src/pages/FactoryMap/geometry.test.mjs` — 8/8 đạt.
- ESLint các file map/router/navigation và hai dictionary: đạt.
- Frontend manifest: `npm.cmd run build:production` — đạt; cảnh báo bundle lớn của dự án vẫn còn.
- Fixture 1.500 thiết bị kiểm tra lưu/khử trùng, tổng số trong cluster và không mất điểm.
  Benchmark geometry tổng hợp: khoảng 0,367 ms/lần với 1.500 điểm, trung bình 200 lần trên môi
  trường chạy hiện tại. Không tính React, tải ảnh, browser input, DB hoặc độ trễ mạng; không phải
  cam kết FPS hay benchmark trên đội máy thực tế.
- Backend integration dùng model mock; schema/index specification dùng Mongoose thật không
  kết nối DB. Chưa xác nhận unique index trên live MongoDB hay thao tác kéo thả end-to-end.

Để dùng cần backend nạp model/route mới (khởi động lại nếu không có watcher), triển khai frontend
mới và đảm bảo DB account có quyền tạo index. Sau đó người quản trị tạo map, chọn đúng Factory,
khoanh vùng đúng Part và đặt thiết bị thực tế. Không có script tự seed Factory/Part/marker.

Chưa chạy/khởi động lại server đang dùng, không gán vị trí vào dữ liệu thực tế và không xuất CAD
tới dịch vụ bên ngoài trong quá trình kiểm thử. Công việc software-check và device-history sẵn
trong workspace được giữ nguyên.
