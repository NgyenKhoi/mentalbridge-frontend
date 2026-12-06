# Hoàn thiện USER / SPECIALIST theo web

Yêu cầu trực tiếp của chủ sản phẩm, không mở rộng Admin sang mobile. Mốc đối chiếu web: `e29fd675` trên `origin/dev`. Các thay đổi mobile đã có trước yêu cầu này được giữ lại.

## Luồng và trạng thái

| Khu vực             | Lối vào trên app                                             | Hành vi                                                                                                           | Khi nguồn chưa sẵn sàng                                                                 |
| ------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Gói dịch vụ         | Cá nhân → Gói dịch vụ của bạn; Tất cả tiện ích → Gói dịch vụ | Danh mục, quyền lợi, xác nhận tạo thanh toán, QR, lịch sử và hủy gói                                              | Chặn lệnh khi chưa có dữ liệu hợp lệ; đọc lại trạng thái giao dịch từ chủ sở hữu API    |
| Nhìn lại            | Cá nhân / Tất cả tiện ích → Nhìn lại hành trình              | Chọn chặng, xem cảm xúc, hoạt động, sàng lọc và cuộc trò chuyện                                                   | Nguồn thiếu giữ trạng thái thiếu, không thay bằng số 0                                  |
| Gợi ý đã lưu        | Cá nhân / Tất cả tiện ích → Gợi ý hỗ trợ đã lưu              | Phân trang, mở lại, so sánh với gợi ý gần nhất, mở tài nguyên theo luồng sẵn có                                   | Tải lại; không thay đổi kết quả sàng lọc                                                |
| Thu nhập chuyên gia | Tổng quan chuyên gia / Tài khoản → Thu nhập và thanh toán    | Số dư, ngân hàng, nơi nhận tiền, xác nhận rút và lịch sử                                                          | Tuân theo trạng thái mở rút, số dư tối thiểu và nơi nhận hiện hành đã xác nhận          |
| Chứng chỉ           | Tài khoản chuyên gia → Văn bằng và chứng chỉ                 | Chọn PDF/JPEG/PNG ≤ 10 MiB, tải lên, mở bản gốc, hiển thị huy hiệu được xác minh                                  | Không báo thành công trước phản hồi máy chủ; kiểm tra lại danh sách sau kết quả chưa rõ |
| Hồ sơ đã duyệt      | Tài khoản chuyên gia → Cập nhật hồ sơ đã duyệt               | Tạo/sửa nháp, gửi/gửi lại, hủy yêu cầu                                                                            | Giữ hồ sơ công khai, dùng phiên bản để tránh ghi đè; tải lại khi xung đột               |
| Gọi AI              | Nút điện thoại trong AI Companion                            | Đọc quyền gói, đồng ý xử lý giọng nói, micro, gọi/kết thúc/kết nối lại, lựa chọn chuyển bối cảnh hai cặp tin nhắn | Tắt âm thanh khi rời app; dùng thời hạn máy chủ; giữ mã yêu cầu khi chưa rõ kết quả     |
| Cài đặt AI          | Nút điều chỉnh trong cuộc trò chuyện                         | Đổi tên với phiên bản tên riêng; đồng ý L2; chọn kế hoạch/nhật ký/sàng lọc/tài nguyên                             | Mọi nguồn vẫn được máy chủ kiểm tra quyền mỗi lần; có thể bỏ chọn toàn bộ nguồn         |
| Phản hồi hoạt động  | Kế hoạch → hoạt động đã hoàn thành / bỏ qua                  | Hữu ích, trở ngại, ghi chú riêng, cho phép dùng trong lần nhìn lại; mở lại tài nguyên/thói quen                   | Không thay trạng thái hoàn thành của cảm xúc/nhật ký bằng xác nhận phía giao diện       |

Giữ thanh điều hướng chính, các màn hình thông báo dạng sheet và giao diện hiện tại. Màn hình chi tiết dùng các thẻ, cỡ chữ, khoảng cách và điều khiển chạm của app. Mặc định luồng mới dùng tiếng Việt và giờ Việt Nam; không chuyển đổi dữ liệu lịch sử đã lưu.

## Nguồn hợp đồng và mô hình

- `scripts/sync-parity-contracts.cjs` lấy các schema cần thiết từ OpenAPI chính thức của backend, sinh `src/parity/contracts.generated.json`. `src/parity/contracts.ts` kiểm tra dữ liệu lúc chạy và nhập kiểu từ hợp đồng web đã sinh.
- `scripts/sync-web-look-back.cjs` đồng bộ các hàm thuần tính hành trình từ web. Chỉ thay đường dẫn nhập kiểu và điều chỉnh kiểm tra chỉ số cho cấu hình TypeScript mobile; không sửa cách tính.
- Chạy lại cả hai script sau khi nguồn thay đổi, rồi chạy Prettier trên các tệp được sinh. Không sửa trực tiếp các tệp `.generated.*`.

## Chạy thử

1. Dùng development build mới sau khi thêm `expo-document-picker` và `react-native-svg`; bản cài cũ có thể thiếu module native. Không cần gỡ bản cài cũ nếu chữ ký và mã ứng dụng khớp.
2. Kết nối app với Metro của dự án, đăng nhập USER, kiểm tra ba mục mới trong Cá nhân và phần AI. Lưu cảm xúc rồi trở lại kế hoạch để kiểm tra trạng thái từ máy chủ.
3. Với SPECIALIST, kiểm tra nơi nhận tiền, chứng chỉ và yêu cầu sửa hồ sơ. Phần Admin duyệt chứng chỉ, duyệt hồ sơ và xác nhận nơi nhận tiền vẫn chạy trên web.
4. Với môi trường thử nghiệm, kiểm tra lỗi mất mạng và tải lại trước khi thử lệnh tiếp. Thanh toán/chi trả thật và gọi AI phụ thuộc cấu hình, quyền lợi và nhà cung cấp của môi trường đang kết nối; kiểm thử tự động không phát sinh giao dịch tiền thật.

Các kiểm thử API và UI nằm cạnh từng tính năng; log xác minh và APK local được lưu trong `D:/ĐỒ ÁN/code/artifacts/mb-tab/`.

## Luồng hoạt động cảm xúc trên Trang chủ — 2026-12-04

Yêu cầu trực tiếp của chủ sản phẩm; đối chiếu `HomeNextStepCard`,
`home-destination`, `PlanEmotionCheckIn` trên web và hai ảnh toàn màn hình
`codex-clipboard-1ee7f25c-452c-4b74-8aee-6b0473d74790.png`,
`codex-clipboard-b1181fd4-0161-4bc1-890f-06ec9f84199a.png`.

Trang chủ → Bắt đầu hoạt động cảm xúc → mở và cuộn đến khối cảm xúc ngay trên
Trang chủ. Kế hoạch → Ghi nhận cảm xúc cũng đến khối này, giữ cặp mã hoạt động
để có thể quay lại đúng mục. Trang xem tiến độ cảm xúc riêng và các hoạt động
nhật ký/tài nguyên vẫn giữ lối vào hiện có. Tái sử dụng biểu mẫu, phông chữ và
khoảng cách của Trang chủ; không thêm tab hoặc màn hình mới.

| Trạng thái                                           | Hành vi                                                                                         |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Đang tải hoạt động                                   | Hiện trạng thái tải trong khối Trang chủ; chưa mở biểu mẫu của hoạt động                        |
| Hoạt động hôm nay hợp lệ                             | Mở biểu mẫu tại chỗ, dùng ngày/múi giờ từ kế hoạch đã xác minh                                  |
| Đã ghi cảm xúc                                       | Hiển thị ghi nhận thật; không tự tạo thêm bản ghi khi mở hoạt động                              |
| Đường dẫn thiếu/sai hoặc hoạt động không còn phù hợp | Giữ lỗi trong khối; cho quay lại kế hoạch; không ghi dữ liệu                                    |
| Hoạt động thuộc ngày khác                            | Không cho tạo cảm xúc bù ngày; quay lại đúng hoạt động                                          |
| Mất mạng                                             | Cho tải lại hoạt động trong khối; giữ dữ liệu đã lưu                                            |
| Lưu/sửa/xóa thành công                               | Làm mới cảm xúc, tiến độ và thẻ bước tiếp theo; không tự suy ra hoàn thành kế hoạch ở giao diện |

Kiểm tra hồi quy tập trung: Home model và Home screen, đường dẫn từ Kế hoạch,
ngữ cảnh hoạt động, biểu mẫu cảm xúc. Không thay đổi hợp đồng API, dữ liệu staging
hoặc luồng hoàn thành của các loại hoạt động khác.

## Tải Bước tiếp theo từ staging — 2026-12-04

`GuidedJourney` hiện có `latestScreening` theo OpenAPI và bộ đọc web. App giữ
schema chặt nhưng bổ sung đúng đối tượng này (hoặc null); vẫn cho phép backend
local cũ chưa gửi trường đó. Xác thực đủ mã tham chiếu, loại sàng lọc và thời
điểm RFC 3339; không chấp nhận trường lạ hoặc câu trả lời riêng tư.

Trước sửa: cả 7 ví dụ Home chính thức bị từ chối vì `latestScreening` chưa được
nhận diện. Sau sửa: cả 7 ví dụ và 33 kiểm thử Home đều qua; người dùng xác nhận
đã hiện lại bước tiếp theo sau khi bấm tải lại trên app kết nối staging.

## Danh tính Cộng đồng — 2026-12-04

Theo lựa chọn trực tiếp của chủ sản phẩm: giữ danh tính cộng đồng đã tự đặt;
cho chọn dùng tên tài khoản hoặc tự đặt tên/ảnh trong “Sửa danh tính”. Chọn
tên tài khoản chỉ điền bản nháp, không ghi dữ liệu trước khi bấm lưu. Ảnh dùng
chung với tài khoản theo hợp đồng hiện có và bộ chỉnh ảnh của web; giao diện
nêu rõ điều này. Không thêm trường đồng bộ tên hoặc kho ảnh riêng ngoài API.
Ảnh mới vẫn cần chọn, xem trước và bấm lưu ảnh riêng.

Đối chiếu ảnh toàn màn hình `codex-clipboard-04bf5616-ea67-4881-a8d5-11947bf63362.png`
và các thành phần Community hiện có; giữ nguyên điều hướng Cộng đồng.

| Trạng thái                           | Hành vi                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| Đang tải                             | Hiển thị khung tải; không giả lập tên hoặc ảnh                                     |
| Tải lỗi                              | Báo lỗi và cho tải lại; không suy diễn là chưa có hồ sơ                            |
| Chưa có hồ sơ theo mã lỗi chính thức | Cho thiết lập danh tính, chưa ghi tự động                                          |
| Có hồ sơ                             | Hiện tên/ảnh thật; tải lại khi mở Trang của tôi                                    |
| Tên mặc định                         | Giải thích tên mặc định, cho chọn sửa danh tính                                    |
| Danh tính đã xóa                     | Không mở chỉnh sửa                                                                 |
| Ảnh cũ tải lỗi                       | Cho tải ảnh khi URL mới được trả về                                                |
| Đang lưu ảnh                         | Chặn lưu tên song song; dùng phiên bản chủ sở hữu trả về cho lần lưu tên tiếp theo |
| Tải tên tài khoản lỗi                | Giữ tên cộng đồng và cho nhập tên thủ công hoặc tải lại                            |

Kiểm tra tập trung: lựa chọn tên, không ghi trước xác nhận, phiên bản khi lưu
ảnh rồi tên, trạng thái hồ sơ, làm mới tab, URL ảnh, API hồ sơ và hồi quy bài
đã lưu/Moments. Không ghi tên hoặc ảnh vào tài khoản staging để thử tự động.
