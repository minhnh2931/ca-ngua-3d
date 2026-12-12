# Cờ cá ngựa 3D

**Chơi online:** https://minhnh2931.github.io/ca-ngua-3d/

Chọn bản ở góc trên trái (hoặc thêm `?ban=custom` vào link):

- **Nguyên bản** (mặc định): vòng đi 56 ô, chuồng 6 ô. Đường đi vẽ bằng code trên chuồng và hoa văn của ảnh sân.
- **Custom**: theo đúng ảnh sân, vòng đi 60 ô.

Cả hai đi ngược chiều kim đồng hồ.

- 2 xúc xắc, mỗi viên đi riêng.
- Ra quân bằng viên ra 6. Viên nào ra 6 thì lắc lại riêng viên đó.
- Quân đang đứng ở cửa chuồng của mình: ô đó không tính bước, không cản và không bị đá.
- Không nhảy qua quân khác. Đi đúng ô có quân đối phương thì đá về chuồng.
- Đi hết vòng rồi lên chuồng; xếp đủ ô 3-4-5-6 là thắng.
- Mỗi màu chọn Người, Máy hoặc Nghỉ. Nhiều người chơi chung một màn hình.

Chạy trên máy: `python -m http.server 8000` rồi mở `http://localhost:8000/`. Kiểm luật: `node test_rules.mjs`.
