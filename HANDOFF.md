# HANDOFF: đọc file này trước khi làm tiếp

Cập nhật: 25/12/2026. Bản đang chạy: `main`, code app dừng ở commit `1a22a14`.
Chi tiết kỹ thuật nằm trong [README.md](README.md); file này chỉ ghi đang tới đâu và còn gì phải làm.

> Repo đang **public**. Không ghi khoá, PIN, email hay tên khách hàng vào repo.

## Dự án là gì

Web cho sự kiện khoảng 150 khách. Khách quét QR, gửi lời chúc ở `/sign`; lời chúc hiện trên màn LED `/wall` (3584×896); ban tổ chức điều khiển ở `/admin`.
Next.js 16 + Supabase, deploy bằng Vercel. Push lên `main` là production tự deploy lại.

## Đã xong

- Flow LED 4 bước: QR → nạp năng lượng → bung lời chúc → +100 S-REWARD.
- Sao đầy khi đủ 150 lời, rồi tự hút vào và bung ra, không cần bấm nút. Admin vẫn có nút *Bung sớm*.
- 75 lời chúc backup, bấm nút là bù vừa đủ số còn thiếu.
- Vầng sáng lớn dần theo năng lượng; nền có ánh sáng vàng chuyển động (WebGL).
- 3 kiểu chuyển sang +100. **Khách đã chốt kiểu B, hố đen (`vortex`)**, đang là mặc định.
- Video full flow màn LED 60 fps (xem mục Video).

Lần kiểm tra cuối (22/12/2026): 83 test đạt, lint, typecheck và build đạt; chạy thử cả flow qua `/admin` ở local với 120 lời + 30 backup không lỗi.

## Yêu cầu đã chốt, đừng làm khác

- Màn LED 3584×896. Phần thiết kế chỉ làm cho màn LED, không vẽ lại admin và điện thoại.
- Lời chúc luôn hiện đủ, không cắt "…"; chữ nằm gọn trong khung, cỡ chữ đồng đều.
- Ô nhập chặn ở 50 ký tự.
- Bước nạp năng lượng hiện tối đa 20 lời; từ lời thứ 21, lời cũ nhất bay vào sao.
- Lúc bung thì rải tự nhiên, không xếp theo lưới.
- Font tiêu đề là Montserrat vì chưa có font trong PSD; font lưu trong dự án, không tải từ Google lúc build.

## Còn phải làm

Trên Supabase và Vercel (chưa xác nhận được đã làm chưa, kiểm tra trước khi làm):

- [ ] Chạy `006_wish_wall_stage.sql` và `007_wish_burst.sql` trong Supabase SQL Editor.
- [ ] Đặt `ADMIN_PIN` và `ADMIN_SESSION_SECRET` trên Vercel, rồi redeploy.
- [ ] Đặt `SUPABASE_SERVICE_ROLE_KEY` trên Vercel. Phải có khoá này **trước** khi chạy `004_lock_admin_writes.sql`.
- [ ] Không chạy `002_signatures_delete.sql`.

Tên miền:

- [ ] Khách muốn tên riêng nhưng không muốn mua `.com`. Đã chọn tên phụ miễn phí dạng `<tên>.vercel.app` (tên cụ thể: hỏi chủ dự án). **Chưa gắn được**, vì project nằm ở tài khoản Vercel `dongnnh2112work`, còn Vercel kết nối với Claude là tài khoản khác.
- [ ] Cách gắn: đăng nhập đúng tài khoản, vào project `signature-demo` → Settings → Domains → Add. Sau đó đổi `NEXT_PUBLIC_APP_URL` (Production) sang link mới và redeploy để QR trỏ đúng.

Trước sự kiện:

- [ ] Khách duyệt 75 lời backup trong `lib/led/backupWishes.ts`.
- [ ] Chạy thử `/wall` trên máy LED thật. Chưa thử trên máy thật; trình duyệt cần bật tăng tốc phần cứng.
- [ ] Bấm thử đủ các nút `/admin` trên bản production. Mới thử ở local.
- [ ] Quét thử QR bằng điện thoại, rồi xoá hết lời chúc thử.

## Mở dự án trên máy mới

Cần Node.js 22 trở lên.

```bash
git clone https://github.com/dongnnh2112work/signature-demo.git
cd signature-demo
npm ci
npm run dev        # http://localhost:3000
```

Không có `.env.local` thì app lưu tạm vào thư mục `.data/`, đủ để xem và thử giao diện.
Muốn nối dữ liệu thật thì copy `.env.example` thành `.env.local` và điền khoá lấy từ Supabase/Vercel.

Kiểm tra trước khi push: `npm test && npm run lint && npm run typecheck && npm run build`

## Chỉnh nhanh ở đâu

| Muốn đổi | File |
| --- | --- |
| Số lời để sao đầy (150) | `lib/led/energy.ts` |
| Lời chúc backup | `lib/led/backupWishes.ts` |
| Kiểu chuyển sang +100 | `lib/led/reward.ts` (xem thử: `/wall?reward=vortex`, `beams`, `gold`) |
| Các bước của màn LED | `lib/led/show.ts`, `components/SignatureWall.tsx` |
| Nền chuyển động | `components/LedBackdrop.tsx` |
| Hiệu ứng +100 | `components/LedRewardFx.tsx` |
| Toạ độ theo PSD | `lib/led/stage.ts` |
| Trang điều khiển | `components/AdminDesk.tsx` |
| Ảnh màn LED | `public/led/` |

## Video và công cụ

Để `main` nhẹ, video và script nằm ở nhánh **`handoff-assets`**, thư mục `handoff/`. Lấy về mà không cần đổi nhánh:

```bash
git fetch origin handoff-assets
git restore --source=origin/handoff-assets -- handoff
```

- `handoff/videos/`: bản ngắn 34 giây, bản đầy đủ 85 giây, 3 kiểu +100 (A, B, C) và đoạn nạp năng lượng.
- `handoff/tools/`: script quay video, chạy thử flow và tạo ảnh viền sao. Đọc `handoff/README.md` trước khi chạy.

Trong bản 34 giây, đoạn nạp năng lượng được tua còn 11 giây. Web thật không tua: sao đầy theo số lời chúc gửi vào.

## Không có trong repo

- File PSD gốc của designer và font "1FTV HF Gesco".
- `.env.local` và các khoá: lấy lại từ Supabase và Vercel.
- Lời chúc khách đã gửi: nằm trong Supabase, đổi máy không mất.
