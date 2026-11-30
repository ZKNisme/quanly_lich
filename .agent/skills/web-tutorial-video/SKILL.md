---
name: web-tutorial-video
description: Tự động quay màn hình hướng dẫn sử dụng website bằng Playwright với hiệu ứng con trỏ chuột, vòng lan click, cuộn mượt, hỗ trợ gắn phụ đề tiếng Việt và xuất file MP4 chất lượng cao bằng FFmpeg.
---

# Quy trình thực thi Skill: Web Tutorial Video

Khi người dùng yêu cầu tạo video hướng dẫn, demo hoặc giới thiệu website, thực hiện đầy đủ 5 bước sau:

## 1. Xác nhận đầu vào & Khảo sát giao diện
- Xác nhận **URL trang web** (ví dụ `http://localhost:3000` hoặc link deploy). Nếu là localhost, kiểm tra xem dev server đã chạy chưa; nếu chưa, hỏi người dùng hoặc tự khởi chạy ở chế độ nền trước khi quay.
- Xác nhận **kịch bản các bước thao tác**, **tỷ lệ khung hình** (mặc định ngang `1920x1080`, hoặc dọc `1080x1920` cho mobile/TikTok/Shorts), và xem người dùng có muốn **gắn phụ đề tiếng Việt** không.
- Đọc source code dự án (hoặc inspect DOM trang web) để xác định chính xác selector (`getByRole`, `getByText`, `locator`) cho từng nút bấm và khu vực cần thao tác, tránh đoán mò gây timeout.

## 2. Tạo script quay tự động (`scripts/record-tutorial.mjs`)
- Tạo thư mục `scripts/` và `videos/raw/` nếu chưa tồn tại.
- Viết file `scripts/record-tutorial.mjs` sử dụng ES Modules (`.mjs`) với các tiêu chuẩn sau:
  - **Cấu hình độ phân giải**: Đặt đồng bộ `viewport` và `recordVideo.size` (mặc định `{ width: 1920, height: 1080 }`).
  - **Con trỏ chuột ảo & hiệu ứng click**: Tiêm đoạn script dưới đây thông qua `context.addInitScript(...)` để người xem dễ dàng theo dõi vị trí chuột:
    ```javascript
    await context.addInitScript(() => {
      window.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = `
          #ag-cursor {
            position: fixed;
            top: -50px; left: -50px;
            width: 24px; height: 24px;
            border-radius: 50%;
            background: rgba(255, 87, 34, 0.45);
            border: 2.5px solid #ff5722;
            box-shadow: 0 0 12px rgba(255, 87, 34, 0.6);
            pointer-events: none;
            z-index: 2147483647;
            transform: translate(-50%, -50%);
            transition: transform 0.08s ease-out;
          }
          .ag-ripple {
            position: fixed;
            width: 24px; height: 24px;
            border-radius: 50%;
            border: 3px solid #ff5722;
            pointer-events: none;
            z-index: 2147483646;
            transform: translate(-50%, -50%) scale(1);
            opacity: 0.9;
            animation: agRippleAnim 0.55s ease-out forwards;
          }
          @keyframes agRippleAnim {
            to {
              transform: translate(-50%, -50%) scale(3.2);
              opacity: 0;
            }
          }
        `;
        document.head.appendChild(style);

        const cursor = document.createElement('div');
        cursor.id = 'ag-cursor';
        document.body.appendChild(cursor);

        document.addEventListener('mousemove', (e) => {
          cursor.style.left = `${e.clientX}px`;
          cursor.style.top = `${e.clientY}px`;
        }, true);

        document.addEventListener('mousedown', (e) => {
          cursor.style.transform = 'translate(-50%, -50%) scale(0.75)';
          const ripple = document.createElement('div');
          ripple.className = 'ag-ripple';
          ripple.style.left = `${e.clientX}px`;
          ripple.style.top = `${e.clientY}px`;
          document.body.appendChild(ripple);
          setTimeout(() => ripple.remove(), 600);
        }, true);

        document.addEventListener('mouseup', () => {
          cursor.style.transform = 'translate(-50%, -50%) scale(1)';
        }, true);
      });
    });
    ```
  - **Di chuyển chuột tự nhiên**: Viết hàm helper `smoothClick(page, locator)` di chuyển chuột từ từ đến tâm phần tử bằng `page.mouse.move(x, y, { steps: 25 })`, dừng `300ms`, sau đó mới click để con trỏ ảo di chuyển mượt mà.
  - **Cuộn trang mượt**: Dùng `window.scrollBy({ top: delta, behavior: 'smooth' })` kết hợp `waitForTimeout(1000)` đến `1500` sau mỗi bước để người xem kịp đọc nội dung.
  - **Ghi log thời gian (nếu cần phụ đề)**: Ghi lại mốc thời gian `Date.now() - startTime` của từng bước để tự động xuất file `videos/subtitles.srt` chuẩn khớp với hình ảnh.
  - **Đóng context đúng chuẩn**: Luôn gọi `await context.close()` trước `await browser.close()` để Playwright hoàn tất ghi file `.webm`, sau đó lấy đường dẫn file video bằng `await page.video().path()`.

## 3. Thực thi quay video
- Chạy `node scripts/record-tutorial.mjs`.
- Nếu gặp lỗi timeout do trang tải chậm, bổ sung `await page.waitForLoadState('networkidle')` hoặc tự động đóng popup/banner che khuất trước khi chạy lại.

## 4. Xuất file MP4 bằng FFmpeg
- Chuyển đổi file `.webm` vừa tạo sang `.mp4` sắc nét, tương thích mọi nền tảng:
  ```bash
  ffmpeg -y -i "<duong_dan_file_webm>" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p "videos/tutorial.mp4"
  ```
- **Nếu người dùng yêu cầu gắn phụ đề tiếng Việt**:
  Tạo file `videos/subtitles.srt` (mã hóa UTF-8) khớp mốc thời gian từng thao tác và chạy FFmpeg với đường dẫn tương đối để tránh lỗi ký tự trên Windows:
  ```bash
  ffmpeg -y -i "<duong_dan_file_webm>" -vf "subtitles=videos/subtitles.srt:force_style='FontName=Arial,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=4,Outline=1,MarginV=30'" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p "videos/tutorial.mp4"
  ```

## 5. Dọn dẹp & Báo cáo
- Xóa các file tạm trong `videos/raw/` nếu không cần giữ lại.
- Thông báo cho người dùng:
  - Đường dẫn file `.mp4` cuối cùng.
  - Độ phân giải và thời lượng video.
  - Gợi ý tùy chỉnh nhanh (tăng/giảm tốc độ, thêm phụ đề, quay bản dọc cho mobile).
