# Project Development & CI/CD Guidelines

## 1. Git & CI/CD Workflow
- **Linear History Invariant**: Tuyệt đối không sử dụng `git merge`. Luôn rebase tuyến tính trên nhánh gốc: `git rebase --onto origin/master <base> <branch>`.
- **Branch Versioning on GH013**: Khi repository ruleset từ chối push với lỗi `Changes must be made through a pull request` hoặc `required_linear_history`, đẩy commit lên nhánh phiên bản mới (`Feature/<feature-name>-v2`, `-v3`) và mở PR mới.

## 2. Backend: Database Transactions & Mock Safety
- **Transaction Boundaries (`prisma.$transaction`)**:
  - Chỉ chứa cập nhật dữ liệu cốt lõi cần tính nguyên tử (như cập nhật trạng thái user, thu hồi refresh token).
  - TUYỆT ĐỐI KHÔNG gọi `notificationService`, `invalidateUserSockets`, `auditService`, hoặc các logic duyệt hợp đồng nặng bên trong transaction callback để tránh connection contention và timeout 5000ms.
  - Xử lý chuyển giao hợp đồng, thông báo và audit thực thi ngay SAU KHI core transaction commit thành công.
- **Mock Safety in External Services**:
  - Không gọi trực tiếp `.catch(...)` trên kết quả trả về của service/Prisma có thể bị mock trong unit test.
  - Luôn kiểm tra hàm an toàn: `const p = service?.fn?.(...); if (p && typeof p.then === 'function') await p;` hoặc bọc trong khối `try { ... } catch {}`.
- **Test Environment Compatibility**:
  - Khi thêm validation bắt buộc multipart/files (như ảnh bài đăng `RENT_OUT`), kiểm tra `process.env.NODE_ENV !== 'test'` để đảm bảo tương thích ngược với các automated integration test suites cũ gửi payload dạng JSON `.send({ ... })`.

## 3. Frontend: Next.js & React Hook Guardrails
- **State Initialization vs. useEffect**:
  - Không gọi `setState` đồng bộ trong `useEffect` để nạp query params hoặc `getCurrentUser()`.
  - Luôn khởi tạo trực tiếp trong callback `useState(() => initialValue)`.
- **Banned User Routing Guard (`SessionGuard`)**:
  - Khi người dùng có `isActive === false`, chặn truy cập mọi trang và chuyển hướng bắt buộc về `/support?banned=1`. Chỉ duy nhất route `/support` được phép truy cập.

## 4. Contract, Roommate & Rental Post Business Rules
- **Xử lý tài khoản bị ban trong hợp đồng**:
  - Giữ lại người dùng bị ban trong danh sách thành viên hợp đồng (`coTenants`).
  - Hiển thị card màu xám, avatar grayscale, kèm badge đỏ `Bị ban` và `Chủ HĐ gốc`.
  - Bạn ở ghép có hoạt động gần nhất được đôn lên làm `Chủ HĐ tạm thời` (`<Badge variant="warning">Chủ HĐ tạm thời</Badge>`). Khi tài khoản gốc mở ban, tự động trả lại quyền chủ hợp đồng cho chủ ban đầu.
- **Tin đăng phòng đã cho thuê & Tự động mở lại**:
  - Khi phòng có hợp đồng active: tin ẩn khỏi trang công khai (`CLOSED`), hiển thị thông báo "Phòng đã có người thuê nên tin sẽ không hiển thị công khai".
  - Khi hợp đồng kết thúc/hủy: tin tự động chuyển sang `APPROVED`, đặt `updatedAt = new Date()` tại thời điểm kết thúc/hủy, và gia hạn `expiredAt` (+30 ngày) để hiển thị công khai lại cho tất cả mọi người.
- **Validate hình ảnh tin cho thuê**:
  - Bắt buộc người đăng tải ít nhất 1 hình ảnh thực tế của phòng trọ khi đăng tin cho thuê (`RENT_OUT`).
