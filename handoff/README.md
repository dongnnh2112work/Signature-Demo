# Video và công cụ (đi kèm HANDOFF.md ở nhánh main)

## videos/

| File | Nội dung |
| --- | --- |
| `LED-ngan-34s-ban-nhe.mp4` | Bản ngắn, 1920×480, 60 fps, để gửi xem |
| `LED-ngan-34s-3584x896-60fps.mp4` | Bản ngắn, đúng cỡ LED |
| `LED-day-du-85s-3584x896-60fps.mp4` | Full flow, tốc độ thật, đúng cỡ LED |
| `0-nap-nang-luong-tu-bung.mp4` | Đoạn nạp năng lượng rồi tự bung |
| `A-`, `B-`, `C-*.mp4` | 3 kiểu chuyển sang +100. Khách chọn **B, hố đen** |

Hai bản 3584×896 đã nén lại cho dưới 100 MB, là giới hạn mỗi file của GitHub. Lời chúc trong video là lời mẫu.

## tools/

Cần Node.js, Playwright (kèm Chromium), ffmpeg; `cut.py` cần numpy, `star-outline.py` cần numpy, scipy, Pillow.
Chạy app ở cổng 3123 trước: `npm run build && npx next start -p 3123`

| Script | Việc |
| --- | --- |
| `led-video/make.sh` | Quay từng khung hình cả flow 60 fps, rồi dựng bản ngắn. Lâu: khoảng 20 phút trên máy 4 nhân. API được giả lập, không đụng dữ liệu thật |
| `reveal-video/make.sh` | Quay 3 kiểu +100 và đoạn nạp năng lượng |
| `check/text-fit.js <thư mục ảnh>` | Kiểm tra chữ có nằm gọn trong khung với 24 đến 300 lời |
| `check/default-reveal.js <thư mục ảnh>` | Kiểm tra kiểu +100 mặc định |
| `check/full-flow.js <thư mục ảnh>` | Chạy cả flow qua `/admin` |
| `check/energy-look.js <thư mục ảnh>` | Chụp từng mức năng lượng |
| `art/star-outline.py` | Tạo `public/led/star-s-outline.webp` từ `star-s.webp`, chạy ở thư mục gốc của repo |

**Cẩn thận:** `full-flow.js` và `energy-look.js` **xoá hết lời chúc** trên server đang chạy. Chỉ dùng khi server không có `.env.local` (dữ liệu tạm trong `.data/`), và phải đặt `LOCAL_STORE_OK=1`.
