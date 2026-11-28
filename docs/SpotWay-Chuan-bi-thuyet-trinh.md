# SpotWay: chuẩn bị thuyết trình

Cập nhật 28/11/2026, theo nhánh `final` của ba repo. Chi tiết từng tính năng: `docs/SpotWay-Tong-hop-tinh-nang-va-luong-xu-ly.md`. Sơ đồ: `docs/SpotWay-Diagrams.html`.

---

## 1. Giới thiệu trong 1 phút

> SpotWay là nền tảng chỉ đường trong nhà cho trung tâm thương mại, trường học, tòa nhà. Chủ tòa số hóa mặt bằng trên web, khách quét QR bằng điện thoại để biết mình đang ở đâu và được dẫn đường. Khác bản đồ giấy ở chỗ mọi thay đổi của tòa nhà (hỏng thang, đóng lối, cháy) tới điện thoại khách sau vài giây và đường đi tự tính lại.

Ba ý nên nhấn: **chỉ đường từ chỗ đang đứng**, **bản đồ sống theo tình trạng tòa nhà**, **sơ tán chia đều lối thoát**.

---

## 2. Kiến trúc

| Thành phần | Công nghệ | Cổng | Vai trò |
|---|---|---|---|
| Backend | NestJS, Prisma | 3000 | API, phân quyền, dữ liệu, điều hành, sự cố |
| Web | React, Vite, Ant Design, Zustand, react-konva | 5173 | Admin, Owner, Manager, trang khách |
| Mobile | Expo, expo-router | 8081 (Metro) | App khách |
| Dịch vụ phân tích mặt bằng | Python, FastAPI, PyTorch | 8010 | Nhận diện tường từ ảnh sơ đồ (tùy chọn) |
| PostgreSQL (Supabase) | | | Dữ liệu chính |
| MongoDB Atlas | | | Sự kiện hành vi, nhật ký thao tác |
| Supabase Storage | | | Ảnh sơ đồ |

Luồng dữ liệu: Web và Mobile **chỉ nói chuyện với Backend** qua REST. Backend mới truy cập database, storage và dịch vụ phân tích.

---

## 3. Nguyên lý hoạt động từng phần

### 3.1 Phân quyền nhiều tenant
- Mỗi chủ tòa là một tenant, dữ liệu tách theo `tenantId`.
- Đăng nhập trả JWT. Mỗi request đi qua kiểm tra vai trò, trạng thái tài khoản và hợp đồng.
- Manager chỉ thao tác được trên tòa được gán (`StaffAssignment`).

| Vai trò | Việc làm |
|---|---|
| Admin | Tạo tài khoản Owner, khóa mở, quản lý hợp đồng dịch vụ |
| Owner | Tạo tòa, tạo và gán Manager, xem thống kê, xem hợp đồng và gửi yêu cầu gia hạn |
| Manager | Sơ đồ, QR, gian hàng, khuyến mãi, bảo trì, điều hành, báo cháy, nhật ký |
| Khách | App hoặc web, không cần tài khoản |

Hợp đồng: Admin ghi nhận hợp đồng đã ký và tải bản scan. Khi **mọi** hợp đồng của một tenant đều hết hạn hoặc bị kết thúc sớm thì không gian làm việc bị khóa. Tenant chưa có hợp đồng nào vẫn dùng được.

### 3.2 Số hóa mặt bằng
1. Tải ảnh sơ đồ từng tầng.
2. **Hiệu chuẩn tỉ lệ:** chọn hai điểm, nhập khoảng cách thật, hệ thống tính mét trên pixel.
3. Vẽ **node** (ngã rẽ, cửa, thang, lối thoát) và **cạnh** (đoạn đi được). Đây là đồ thị để tìm đường.
4. Đặt **POI** (địa điểm), tự gắn vào node gần nhất.
5. Tạo **connector** nối thang máy, thang bộ, thang cuốn giữa các tầng.
6. **Xuất bản:** hệ thống kiểm tra đồ thị (liền mạng, có lối thoát, thang đã có connector) rồi mới cho publish. Publish xong, POI loại gian hàng tự thành gian hàng.
7. Tạo **QR** tại node và in poster.

### 3.3 Tìm đường
- Thuật toán Dijkstra trên đồ thị, chi phí tính theo thời gian đi (độ dài chia tốc độ đi bộ, cộng thời gian đi thang).
- Chạy **ngay trên điện thoại**, nên mất mạng vẫn tìm được đường từ bản đã lưu.
- Cạnh bị chặn thì bỏ qua. Chế độ dễ tiếp cận chỉ dùng thang máy. Khi cháy thì không dùng thang máy, thang cuốn cũng bị loại (mặc định chỉ đi thang bộ), và ưu tiên tuyến ít nguy hiểm trước, nhanh sau.

### 3.4 Đồng bộ từ web xuống điện thoại
App **hỏi định kỳ 5 giây** (polling): sự cố, điều hành, cạnh bị chặn. Khuyến mãi khoảng 1 phút. Danh sách thang liên tầng khoảng 30 giây. Đổi loại node hoặc thêm connector thì app tự tải lại ngầm.

### 3.5 Bảo trì, điều hành, sơ tán
- **Bảo trì lối đi:** Manager bấm đoạn đường trên bản đồ để chặn.
- **Điều hành:** tắt thang máy, cúp điện, đóng khu vực bán kính 12 m, gửi thông báo.
- **Báo cháy:** app chuyển sang màn sơ tán, dẫn tới lối thoát. Chi phí chọn lối = khoảng cách + 25 m cho mỗi người đang cùng tới lối đó, chỉ đổi lối khi rẻ hơn ít nhất 15 m.

### 3.6 Phân tích và nhật ký
App gửi sự kiện ẩn danh, Backend ghi vào bảng outbox ở PostgreSQL, tiến trình nền đẩy sang MongoDB mỗi 5 giây (mất kết nối thì chờ và thử lại). Owner xem thống kê. Mọi thao tác của nhân sự vào tab Nhật ký.

---

## 4. Cập nhật vị trí người dùng khi di chuyển

### 4.1 Vấn đề
Trong nhà **không có GPS đủ chính xác**, và dự án không lắp thiết bị phát sóng. Vì vậy vị trí là **ước lượng**, được sửa bằng các mốc người dùng xác nhận.

### 4.2 Công thức chung

> Vị trí = mốc đã xác nhận + quãng đường theo bước chân + hướng theo la bàn, ép lên đường đi được.

Kỹ thuật này gọi là **PDR** (pedestrian dead reckoning) kết hợp **map matching**.

### 4.3 Năm bước xử lý

1. **Lấy mốc ban đầu:** quét QR cho biết chính xác node đang đứng.
2. **Đo di chuyển:** cảm biến đếm bước cho số bước, mỗi bước tính 0,7 m, đổi sang pixel theo tỉ lệ tầng.
3. **Xác định hướng:** đọc la bàn, làm mượt để giảm nhiễu. Vài bước đầu tự căn la bàn theo hướng tuyến đường, có nút căn lại bằng tay.
4. **Ép lên đồ thị:** điểm vị trí chỉ chạy dọc các cạnh. Tới ngã rẽ chọn nhánh khớp hướng nhất, ưu tiên nhánh thuộc tuyến đang đi. Gặp ngõ cụt thì dừng. Nhờ vậy vị trí không bao giờ xuyên tường.
5. **So với tuyến đường:**

| Tình huống | Điều kiện | Xử lý |
|---|---|---|
| Đi đúng | Bám tuyến | Cập nhật tiến độ |
| Đi lệch | Cách tuyến hơn 6 m, 2 lần liên tiếp | Tính lại đường |
| Quay ngược | Lùi hơn 6 m | Tính lại đường |
| Gần đích | Còn khoảng 10 m | Hỏi "Bạn đã đến chưa?" |
| Tới đích | Còn 2,5 m hoặc người dùng bấm xác nhận | Lưu đích làm vị trí mới |

Hai lần tính lại cách nhau ít nhất 3 giây để đường không nhảy liên tục.

### 4.4 Chuyển tầng
Điện thoại không tự biết tầng, nên **người dùng bấm chọn tầng** khi tới nơi. Vị trí được đặt vào điểm thang tương ứng. Bấm nhầm rồi bấm lại trong 90 giây thì trở về chỗ cũ.

### 4.5 Sửa sai số
Sai số cộng dồn theo thời gian, nên có các cách đặt lại mốc, xếp theo độ tin cậy:
1. Quét QR.
2. Bấm POI gần mình, chọn **"Tôi đang đứng gần đây"**, đường tính lại ngay.
3. Xác nhận **"Đã đến nơi"**.

Vị trí lưu trên máy 15 phút. Quá hạn thì bỏ vì người dùng có thể đã đi chỗ khác.

### 4.6 Riêng tư
Vị trí được tính và lưu **trên điện thoại**, app không gửi luồng vị trí lên máy chủ. Máy chủ chỉ nhận sự kiện ẩn danh (ví dụ yêu cầu hỗ trợ kèm điểm đang đứng).

### 4.7 Khi trình diễn
- Màn chỉ đường **mặc định chạy mô phỏng**. Muốn đi thật phải bật nút hình người đi bộ.
- Có chế độ trình diễn: người đi giả lập chạy qua đúng cơ chế trên, có nút "đi ngược" để cho thấy app tính lại đường.
- **Nói thật:** cơ chế đã kiểm tra bằng test và mô phỏng. Cảm biến bước chân và la bàn **chưa được đo trong tòa nhà thật**, nên không nêu con số sai số.

### 4.8 Hướng phát triển
Thêm beacon Bluetooth, Wi-Fi RTT hoặc UWB để tự hiệu chỉnh; dùng cảm biến áp suất để đoán tầng; bộ lọc hạt để giảm sai số.

---

## 5. Cài đặt và chạy

### 5.1 Cần chuẩn bị
Node.js 22, Python (cho dịch vụ phân tích), Expo Go trên điện thoại, tài khoản Supabase và MongoDB Atlas. Điện thoại và máy tính **cùng một mạng Wi-Fi**.

### 5.2 Backend
```powershell
cd D:\SpotWay-BE
npm install
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```
Biến trong `.env`:

| Biến | Dùng để |
|---|---|
| `DATABASE_URL` | PostgreSQL. Mạng không có IPv6 thì dùng địa chỉ `pooler.supabase.com` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Ký token |
| `MONGODB_URI`, `MONGODB_DB` | Phân tích và nhật ký |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET` | Ảnh sơ đồ |
| `FLOORPLAN_INTELLIGENCE_URL` | `http://127.0.0.1:8010` |

Sẵn sàng khi thấy `Nest application successfully started` và `MongoDB analytics connected`.

**Không chạy** `prisma db push` hoặc `prisma migrate dev` lên database dùng chung: đã từng làm mất cột dữ liệu.

### 5.3 Web
```powershell
cd D:\SpotWay-FE
npm install
npm run dev
```
Mở `http://localhost:5173`. Đóng tab là đăng xuất.

### 5.4 Mobile
```powershell
cd D:\SpotWay-Mobile-new
npm install
$env:NODE_OPTIONS="--max-old-space-size=3072"
npx expo start --lan --max-workers 2
```
Quét mã bằng Expo Go. App tự suy ra địa chỉ Backend từ máy chạy Metro; khi cần chỉ định thì đặt `EXPO_PUBLIC_API_URL`.

### 5.5 Dịch vụ phân tích mặt bằng (chỉ khi demo phân tích)
```powershell
cd D:\SpotWay-BE\services\floorplan-intelligence
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```
Mỗi tầng mất khoảng 80 giây trên CPU. Chỉ bấm một lần rồi chờ. Nên phân tích sẵn trước buổi trình bày.

### 5.6 Dữ liệu mẫu
```powershell
npm run demo:import -- prisma/samples/spotway-tower.json --dry
```
Bỏ `--dry` để nạp thật, thêm `--replace` nếu tòa đã tồn tại (xóa bản đồ cũ của tòa đó).

Tài khoản demo (mật khẩu `ChangeMe123!`): `admin@spotway.local`, `owner@demo-mall.local`.

Vai trò Chủ gian hàng đã được loại khỏi giao diện quản trị: Manager quản lý gian hàng và đăng khuyến mãi thay cho chủ gian hàng.

---

## 6. Lỗi thường gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `Can't reach database server` | Mạng không tới được địa chỉ kết nối thẳng (IPv6) | Dùng dòng `DATABASE_URL` pooler |
| `EMAXCONNSESSION` | Hết 15 kết nối dùng chung | Tắt BE thừa của mình và của nhóm |
| Metro `out of memory` | Thiếu RAM | Đóng bớt chương trình, không dùng `--clear` |
| Lỗi `10048` cổng 8010 | Dịch vụ phân tích đang chạy rồi | Tắt cửa sổ cũ |
| Thang máy tắt mà không có đường | App đang bật chế độ dễ tiếp cận | Tắt ở tab Trợ năng |
| Sửa web mà điện thoại chưa đổi | Chưa tới chu kỳ hỏi, hoặc tầng chưa publish | Chờ 5 đến 30 giây, kiểm tra publish |
| Đổi tên POI mà gian hàng giữ tên cũ | Đồng bộ chạy khi publish | Publish lại tầng |
| Điều hành hoặc báo cháy tự mất | BE khởi động lại (lưu trong bộ nhớ) | Bật lại |

---

## 7. Kịch bản demo (khoảng 15 phút phần chạy thật)

| Phút | Vai | Thao tác | Điều cần nói |
|---|---|---|---|
| 0–2 | Admin | Tài khoản Owner, hợp đồng | Nhiều tenant, kiểm soát dịch vụ |
| 2–4 | Owner | Tòa nhà, gán Manager, thống kê | Phân quyền theo tòa |
| 4–7 | Manager | Sơ đồ, node, cạnh, POI, connector, publish, QR | Đồ thị là nền của chỉ đường |
| 7–9 | Khách | Quét QR, tìm điểm, chỉ đường liên tầng, chế độ trình diễn, đi ngược | Định vị và tính lại đường |
| 9–11 | Manager và Khách | Chặn một đoạn, tắt thang máy | Đường tự đổi sau vài giây |
| 11–13 | Manager và Khách | Báo cháy, sơ tán | Chia đều lối thoát |
| 13–14 | Manager | Khuyến mãi, hiện trên điện thoại | Giá trị cho chủ gian hàng |
| 14–15 | Owner | Thống kê, nhật ký | Dữ liệu để vận hành |

### Danh sách kiểm trước giờ trình bày
- [ ] Chạy một Backend duy nhất, thấy dòng kết nối database và MongoDB
- [ ] Điện thoại cùng mạng, mở được app, quét được QR đã in
- [ ] Tòa demo đã publish đủ tầng, thang đã có connector
- [ ] Tắt báo cháy, điều hành đưa về bình thường, không còn đoạn bị chặn
- [ ] Chế độ dễ tiếp cận trong app đang tắt
- [ ] Gian hàng và khuyến mãi còn hạn
- [ ] Đã chạy thử trọn kịch bản một lần trên thiết bị thật
- [ ] Quay sẵn video dự phòng

---

## 8. Câu hỏi hội đồng có thể hỏi

**Vì sao không dùng GPS?** Tín hiệu trong nhà yếu và không phân biệt được tầng.

**Vị trí chính xác bao nhiêu?** Đây là ước lượng và chưa đo trong tòa thật. Thiết kế bù bằng cách ép lên đường đi, tự tính lại và cho người dùng đặt lại mốc.

**Vì sao dùng hai database?** PostgreSQL cho dữ liệu có quan hệ chặt. MongoDB cho sự kiện và nhật ký ghi nhiều, tự hết hạn, hỏng cũng không làm dừng chức năng chính.

**Vì sao polling thay vì WebSocket hay thông báo đẩy?** Đơn giản, đủ cho độ trễ vài giây ở quy mô demo. Đẩy thông báo là hướng phát triển.

**Mất mạng thì sao?** App mở bản đã lưu và vẫn tìm đường. Không nhận được thay đổi mới.

**Bảo mật QR?** Token trong QR chỉ được lưu dạng băm trên máy chủ.

**Mở rộng nhiều máy chủ được không?** Chưa: trạng thái sự cố và điều hành đang ở bộ nhớ một tiến trình, cần chuyển sang kho dùng chung như Redis.

---

## 9. Giới hạn nên nói trước

1. Báo cháy chỉ tới khách đang mở app.
2. Sự cố và điều hành mất khi Backend khởi động lại.
3. Độ trễ 5 đến 30 giây.
4. Định vị bằng cảm biến chưa kiểm chứng ngoài thực địa.
5. Chưa có tự đăng ký và thanh toán.
6. Trang giới thiệu còn số liệu mẫu, nên bỏ trước khi trình chiếu.
