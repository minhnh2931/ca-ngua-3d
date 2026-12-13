# Cờ cá ngựa 3D

**Chơi online:** https://minhnh2931.github.io/ca-ngua-3d/

Chọn bản ở góc trên trái (hoặc thêm `?ban=custom` vào link):

- **Nguyên bản** (mặc định): vòng đi 56 ô, chuồng 6 ô. Đường đi vẽ bằng code trên chuồng và hoa văn của ảnh sân.
- **Custom**: theo đúng ảnh sân, vòng đi 60 ô.

Cả hai đi ngược chiều kim đồng hồ.

## Chế độ Thẻ bài

Ở **Sảnh**, bật **Chế độ thẻ bài** → **Bắt đầu chơi** (hoặc thêm `?the=1` vào link). Bấm vào một lá để xem to; nút **Thẻ đã bốc** xem mọi lá theo từng màu, đang hiệu lực hay đã hết. Trong phòng online, chủ phòng quyết định.

- Đầu mỗi lượt, đổ xúc xắc xong thì bốc 1 lá (30 Thưởng, 30 Phạt) và áp dụng trước, rồi mới đi quân. Lắc lại viên 6 không bốc thêm; lượt được thưởng thêm thì có bốc.
- Lá cần chọn: bấm quân có vòng vàng hoặc nút dưới xúc xắc. Lá không có quân phù hợp thì vỡ luôn.
- Lá còn hiệu lực nằm bên phải, hết hiệu lực thì vỡ. Quân đang chịu hiệu ứng có khiên, băng, xích, đầm lầy… hoặc biểu tượng trên đầu.
- "1 vòng đấu" là tới lượt sau của người bốc. Quân trong chuồng đích an toàn, trừ lá "Kẹt Hố Sâu". "Người kế bên phải" là người đi kế tiếp.
- Đi do thẻ vẫn theo luật chặn quân và đúng số bước về chuồng.

## Chơi online

Ở **Sảnh** → **Tạo phòng online**, gửi mã 4 ký tự hoặc link mời cho bạn bè, mỗi người chọn một màu rồi chủ phòng bấm **Bắt đầu**. Ghế trống để Máy chơi hoặc cho nghỉ.

- Các máy nối thẳng với nhau bằng PeerJS, không cần đăng ký. Một số mạng (nhất là 4G) có thể không nối được.
- Chủ phòng giữ ván: chủ phòng đóng trang là hết ván.
- Người chơi thoát giữa chừng thì máy chơi thay.

## Máy

Hai mức: **Trung bình** (thỉnh thoảng đi ngẫu hứng) và **Khó** (luôn chọn nước tốt nhất và né đá). Khó thắng Trung bình khoảng 2/3 số ván.

- 2 xúc xắc, mỗi viên đi riêng.
- Ra quân bằng viên ra 6. Viên nào ra 6 thì lắc lại riêng viên đó.
- Ô xuất quân (➤) của mọi màu không tính bước: chỉ để ra quân, đi ngang thì nhảy qua, không cản và không đá được.
- Không nhảy qua quân khác. Đi đúng ô có quân đối phương thì đá về chuồng.
- Về chuồng: phải đổ đúng số bước để tới ô cuối vòng ngay dưới chuồng (dư thì không đi được).
- Từ ô đó, đổ ra số nào lên thẳng ô số đó. Đã ở trong chuồng thì chỉ lên từng nấc: đang ở 3 phải đổ 4, rồi 5, rồi 6.
- Không vượt qua quân ở trên. Xếp đủ ô 3-4-5-6 là thắng.
- Mỗi màu chọn Người, Máy hoặc Nghỉ. Nhiều người chơi chung một màn hình.

Chạy trên máy: `python -m http.server 8000` rồi mở `http://localhost:8000/`. Kiểm luật: `node test_rules.mjs` và `node test_cards.mjs`. Cắt lại ảnh thẻ: `make_cards.py`.
