# Remote Desktop — Thiết kế & Ma trận khả thi

Tài liệu này mô tả kiến trúc điều khiển từ xa (xem/điều khiển màn hình máy trạm qua
trình duyệt) cho Monitor Device, và **nêu rõ phần nào đã làm được, phần nào cần
runtime Windows/native** chưa thể triển khai hoặc kiểm chứng trong môi trường hiện tại.

Nguyên tắc: **không tạo tính năng giả**. Những phần không thể chạy/kiểm chứng an toàn
ở đây được đánh dấu rõ là *PENDING* kèm lý do kỹ thuật, thay vì giả lập.

---

## 1. Vì sao không dùng background service để capture/inject

Agent chạy như Windows Service ở **Session 0**. Session 0 **không có desktop tương tác**:
- Không `desktopCapturer`/`getDisplayMedia` của người dùng.
- Không bơm được chuột/phím vào session của người dùng (SendInput chạy ở session 0
  không tới được desktop đang đăng nhập).

Vì vậy `POST /hook/start-remote` của agent **cố tình** trả `NotSupported`
(`localServer.ts`). Bản cũ import API Electron dưới `node.exe` nên luôn fail.

**Kết luận:** capture màn hình + bơm input phải nằm ở **ứng dụng desktop (Electron)**
chạy trong **session của người dùng**, không phải service. Service chỉ làm passthrough
tín hiệu (signaling) và bật/tắt phiên.

---

## 2. Kiến trúc tổng thể (WebRTC P2P + signaling qua backend)

```
 Trình duyệt (Operator)                Backend (signaling)              Máy trạm
 ┌───────────────────┐   HTTPS/SSE    ┌──────────────────┐   HTTP     ┌──────────────────────┐
 │ RemoteDesktop view│ ─────────────▶ │ RemoteSession     │ ────────▶ │ Agent service (sess 0)│
 │  - RTCPeerConn    │ ◀───────────── │  - lifecycle      │ ◀──────── │  - chỉ relay signaling│
 │  - <video> track  │   signaling    │  - RBAC + audit   │  relay    │  - đẩy sang desktop   │
 │  - DataChannel in │                │  - consent/timeout│           │        │ IPC          │
 └───────────────────┘                └──────────────────┘           │        ▼              │
          ▲                                                           │  Desktop (Electron,   │
          │              WebRTC media + data (DTLS-SRTP, P2P)         │  session người dùng): │
          └───────────────────────────────────────────────────────── │  desktopCapturer +    │
                                                                      │  input injection       │
                                                                      └──────────────────────┘
```

- **Media/điều khiển** đi **P2P qua WebRTC** (DTLS-SRTP mã hoá sẵn), không qua backend →
  độ trễ thấp, không lộ khung hình ở server.
- **Backend chỉ làm signaling**: trao đổi SDP offer/answer + ICE candidate giữa hai peer,
  quản lý vòng đời phiên, RBAC, consent, audit, timeout. Không chạm nội dung media.
- Hai vai trò signaling: **controller** (trình duyệt operator) và **host** (desktop máy trạm).

### STUN/TURN
- STUN để tìm ICE candidate. Nếu hai bên không mở được P2P (NAT đối xứng), cần **TURN**
  (relay media). TURN server là hạ tầng vận hành (coturn) — cấu hình qua biến môi trường
  `REMOTE_ICE_SERVERS`. Trong LAN nội bộ nhà máy thường chỉ cần STUN/host candidate.

---

## 3. Vòng đời phiên (state machine)

```
created ─▶ pending_consent ─▶ connecting ─▶ active ─▶ ended
                   │               │           │
                   └── declined ───┴── failed ─┴── timed_out
```

- `created`: operator tạo phiên (đã qua RBAC + quyền trên thiết bị).
- `pending_consent`: chờ người dùng máy trạm **đồng ý** (bắt buộc, không có điều khiển ẩn).
- `connecting`: hai peer trao đổi SDP/ICE.
- `active`: kết nối P2P thành công; hiển thị **banner "Đang được điều khiển"** trên máy trạm.
- `ended/declined/failed/timed_out`: dọn tài nguyên, đóng peer, ghi audit.

Ràng buộc an toàn:
- **Heartbeat** định kỳ; quá hạn `REMOTE_SESSION_TIMEOUT_MS` → `timed_out`, đóng phiên.
- **Reconnect có giới hạn** (số lần + backoff) phía controller; hết hạn thì kết thúc.
- Dọn dẹp khi operator rời trang (SSE `close`) hoặc chủ động `end`.

---

## 4. Bảo mật & quyền

- **RBAC phía server**: tạo/điều khiển phiên yêu cầu `hasPermission('update')` (hành động
  đặc quyền), không chỉ ẩn nút ở UI. Có thể siết thêm theo quyền trên thiết bị/bộ phận.
- **Consent bắt buộc**: máy trạm phải bấm đồng ý; không bao giờ điều khiển ẩn, không bypass
  UAC/lockscreen. View-Only và Full-Control là hai mức tách biệt; Full-Control phải được
  cấp tường minh.
- **Chỉ báo hiển thị**: khi `active`, desktop hiện banner không tắt được cho tới khi phiên kết thúc.
- **Mã hoá**: media/data đi qua **DTLS-SRTP** (mặc định của WebRTC). Signaling đi qua HTTPS.
- **Chống replay**: mỗi phiên có `sessionId` + `nonce` ngẫu nhiên; tín hiệu gắn `seq` tăng dần,
  loại bỏ tín hiệu trùng/cũ. Token không truyền ở dạng plaintext trong URL media.
- **Audit**: tạo/kết thúc/consent/timeout đều ghi log (user, thiết bị, thời điểm, mode) qua
  `auditLogger` sẵn có; không tạo collection mới (phiên là ephemeral trong RAM).

---

## 5. Ma trận khả thi (trạng thái thực tế)

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Phân tích kiến trúc + lý do không dùng service | **DONE** | Mục 1–4 |
| Backend: vòng đời phiên + RBAC + audit + timeout/heartbeat | **DONE (verify bằng load)** | `remoteSessionController.js` |
| Backend: relay signaling controller↔host | **DONE (verify bằng load)** | SSE + POST signal, buffer khi peer chưa vào |
| Frontend: viewer WebRTC (RTCPeerConnection, nhận video, DataChannel input) | **DONE (verify bằng build)** | `RemoteDesktop` — degrade an toàn khi chưa có host |
| Frontend: View-Only / Full-Control, banner phiên, timeout/reconnect có giới hạn | **DONE (verify bằng build)** | |
| Desktop (Electron): capture màn hình bằng `desktopCapturer` + host WebRTC + signaling | **DONE (build)** | `main/remote.ts` + `renderer/remote-host.ts`; consent qua dialog, banner "đang được điều khiển". **Chưa chạy trên Windows thật** |
| Desktop: bơm chuột/phím (Full-Control) | **PENDING (cần native)** | Khung đã có (`main/remote.ts` nạp `@nut-tree-fork/nut-js` dạng optional). Module native **chưa cài** → tự hạ xuống View-Only, không giả lập |
| Agent service: passthrough signaling tới desktop qua event SSE | **DONE (build)** | `/hook/start-remote` nay `publish({type:'remote-start',...})` tới desktop; trả 409 nếu không có desktop session |
| Backend: host-side signaling (nonce-auth trên publicApi) | **DONE (load)** | `/api-public/device/remote/host/{stream,signal}` xác thực bằng sessionId + nonce |
| TURN server (NAT đối xứng) | **PENDING (hạ tầng)** | Cấu hình `REMOTE_ICE_SERVERS`; LAN nội bộ thường không cần |
| Kiểm thử end-to-end trên máy Windows thật | **PENDING** | Không thể thực hiện trong môi trường hiện tại |

**Tóm lại:** toàn bộ chuỗi signaling (controller ↔ backend ↔ agent ↔ desktop host) và
capture màn hình + host WebRTC đã được **triển khai và kiểm chứng ở mức build/typecheck/load**
(frontend, backend, agent `tsc`, desktop `electron-vite build`). Hai điểm còn lại, **không**
được giả lập:
1. **Bơm chuột/phím (Full-Control)** cần module native `@nut-tree-fork/nut-js` — chưa cài trong
   repo; khi thiếu, host tự hạ xuống **View-Only** và báo rõ trên dialog consent.
2. **Kiểm thử end-to-end trên Windows thật** (capture + P2P + TURN nếu NAT đối xứng) chưa thực
   hiện được trong môi trường hiện tại.

---

## 6. Bước triển khai tiếp theo (khi có máy Windows)

1. **Desktop host peer** (Electron renderer, session người dùng):
   - `desktopCapturer.getSources({ types: ['screen'] })` → `getUserMedia` với
     `chromeMediaSource: 'desktop'` để lấy MediaStream màn hình (đa màn hình: chọn source).
   - Tạo `RTCPeerConnection`, add track, nối signaling qua agent/backend.
   - Hiển thị banner "Đang được điều khiển" (BrowserWindow always-on-top) khi `active`.
2. **Input injection** (Full-Control): tích hợp module native (nut.js) trong main process;
   nhận sự kiện chuột/phím từ DataChannel (đã validate, scale theo kích thước màn hình) và
   bơm vào desktop. Nếu module không nạp được → tự động hạ xuống **View-Only** và báo rõ,
   không fail im lặng, không giả "điều khiển được".
3. **Agent passthrough**: thay `NotSupported` bằng cầu nối IPC service→desktop để chuyển
   tín hiệu start/consent/stop, giữ nguyên chính sách `allow('backend')`.
4. **TURN**: dựng coturn, nạp `REMOTE_ICE_SERVERS` cho cả hai peer.
5. **Kiểm thử**: đo FPS/độ trễ, thử NAT, kiểm tra consent/timeout/reconnect, rà soát bảo mật
   (anti-replay, rò rỉ token, dọn phiên).
