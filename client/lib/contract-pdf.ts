import type { Contract } from "@/types/models";

function formatVnd(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(
    Math.round(num),
  );
}

export interface PdfJpegPage {
  width: number;
  height: number;
  jpegBytes: Uint8Array;
}

const A4_PT_WIDTH = 595.28;
const A4_PT_HEIGHT = 841.89;
const CANVAS_WIDTH = 1240;
const CANVAS_HEIGHT = 1754;
const MARGIN_X = 88;
const MARGIN_TOP = 84;
const MARGIN_BOTTOM = 96;
const CONTENT_WIDTH = CANVAS_WIDTH - MARGIN_X * 2;
const SERIF_FONT = '"Times New Roman", "Liberation Serif", Georgia, serif';

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

/**
 * Đóng gói các trang ảnh JPEG thành file PDF 1.4 chuẩn (khổ A4 dọc),
 * không phụ thuộc thư viện ngoài và hiển thị chính xác tiếng Việt có dấu.
 */
export function buildPdfFromJpegPages(pages: PdfJpegPage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error("Không có trang nội dung nào để tạo PDF.");
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteOffset += bytes.length;
  };
  const pushText = (text: string) => {
    pushBytes(encoder.encode(text));
  };

  // Header + binary marker
  pushBytes(
    new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, // %PDF-1.4\n
      0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a, // % binary comment
    ]),
  );

  const objectOffsets: number[] = [0]; // index 0 unused (xref free entry)
  const pageIds = pages.map((_, idx) => 3 + idx * 3);

  // 1: Catalog
  objectOffsets.push(byteOffset);
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages root
  objectOffsets.push(byteOffset);
  pushText(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`,
  );

  // Each page = 3 objects: Page, Content stream, Image XObject
  pages.forEach((page, idx) => {
    const pageId = 3 + idx * 3;
    const contentId = pageId + 1;
    const imgId = pageId + 2;

    objectOffsets.push(byteOffset);
    pushText(
      `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_PT_WIDTH} ${A4_PT_HEIGHT}] ` +
        `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\n` +
        `endobj\n`,
    );

    const streamContent = `q\n${A4_PT_WIDTH} 0 0 ${A4_PT_HEIGHT} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = encoder.encode(streamContent);
    objectOffsets.push(byteOffset);
    pushText(
      `${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`,
    );
    pushBytes(streamBytes);
    pushText("endstream\nendobj\n");

    objectOffsets.push(byteOffset);
    pushText(
      `${imgId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\n` +
        `stream\n`,
    );
    pushBytes(page.jpegBytes);
    pushText("\nendstream\nendobj\n");
  });

  const xrefOffset = byteOffset;
  const totalObjects = objectOffsets.length;
  pushText(`xref\n0 ${totalObjects}\n`);
  pushText("0000000000 65535 f \n");
  for (let i = 1; i < totalObjects; i += 1) {
    pushText(`${String(objectOffsets[i]).padStart(10, "0")} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  return concatUint8Arrays(chunks);
}

export function contractStatusLabel(contract: Contract): string {
  if (
    contract.status === "TERMINATED" ||
    (contract.status as string) === "CANCELLED"
  ) {
    return "ĐÃ CHẤM DỨT";
  }
  if (contract.status === "EXPIRED") return "ĐÃ HẾT HẠN";
  if (contract.status === "SUSPENDED") return "TẠM ĐÌNH CHỈ";
  if (contract.tenantSignedAt || contract.status === "ACTIVE") {
    return "ĐANG CÓ HIỆU LỰC";
  }
  return "CHỜ KHÁCH THUÊ KÝ SỐ";
}

function formatVnDate(value?: string | null, fallback = "—"): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString("vi-VN");
}

function formatVnDateTime(value?: string | null, fallback = "—"): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString("vi-VN");
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Nếu một từ đơn quá dài thì cắt theo ký tự để không tràn khung
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.5,
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error("Không thể xuất trang PDF."));
          return;
        }
        const buffer = await blob.arrayBuffer();
        resolve(new Uint8Array(buffer));
      },
      "image/jpeg",
      0.92,
    );
  });
}

class ContractCanvasRenderer {
  private canvases: HTMLCanvasElement[] = [];
  private ctx!: CanvasRenderingContext2D;
  private y = MARGIN_TOP;

  constructor() {
    this.newPage();
  }

  private newPage() {
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Trình duyệt không hỗ trợ Canvas 2D để tạo PDF.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.textBaseline = "top";
    this.canvases.push(canvas);
    this.ctx = ctx;
    this.y = MARGIN_TOP;
  }

  ensureSpace(requiredHeight: number) {
    if (this.y + requiredHeight > CANVAS_HEIGHT - MARGIN_BOTTOM) {
      this.newPage();
    }
  }

  getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }

  getY(): number {
    return this.y;
  }

  advanceY(delta: number) {
    this.y += delta;
  }

  drawCenteredText(
    text: string,
    font: string,
    color: string,
    lineHeight: number,
  ) {
    this.ensureSpace(lineHeight);
    this.ctx.save();
    this.ctx.font = font;
    this.ctx.fillStyle = color;
    this.ctx.textAlign = "center";
    this.ctx.fillText(text, CANVAS_WIDTH / 2, this.y);
    this.ctx.restore();
    this.y += lineHeight;
  }

  drawDivider(color = "#d8e2dc", marginTop = 10, marginBottom = 18) {
    this.y += marginTop;
    this.ensureSpace(marginBottom + 4);
    this.ctx.save();
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.moveTo(MARGIN_X, this.y);
    this.ctx.lineTo(CANVAS_WIDTH - MARGIN_X, this.y);
    this.ctx.stroke();
    this.ctx.restore();
    this.y += marginBottom;
  }

  drawParagraph(
    text: string,
    options: {
      font?: string;
      color?: string;
      lineHeight?: number;
      indentX?: number;
      gapAfter?: number;
    } = {},
  ) {
    const font = options.font ?? `21px ${SERIF_FONT}`;
    const color = options.color ?? "#203c37";
    const lineHeight = options.lineHeight ?? 31;
    const indentX = options.indentX ?? 0;
    const gapAfter = options.gapAfter ?? 8;

    this.ctx.save();
    this.ctx.font = font;
    const lines = wrapLines(this.ctx, text, CONTENT_WIDTH - indentX);
    this.ctx.restore();

    for (const line of lines) {
      if (!line) {
        this.y += Math.round(lineHeight * 0.55);
        continue;
      }
      this.ensureSpace(lineHeight);
      this.ctx.save();
      this.ctx.font = font;
      this.ctx.fillStyle = color;
      this.ctx.textAlign = "left";
      this.ctx.fillText(line, MARGIN_X + indentX, this.y);
      this.ctx.restore();
      this.y += lineHeight;
    }
    this.y += gapAfter;
  }

  drawSectionTitle(title: string) {
    this.ensureSpace(46);
    this.y += 8;
    this.ctx.save();
    this.ctx.font = `bold 23px ${SERIF_FONT}`;
    this.ctx.fillStyle = "#15594f";
    this.ctx.textAlign = "left";
    this.ctx.fillText(title, MARGIN_X, this.y);
    this.ctx.restore();
    this.y += 34;
  }

  async finalize(contractId: string): Promise<PdfJpegPage[]> {
    const total = this.canvases.length;
    const pages: PdfJpegPage[] = [];

    for (let i = 0; i < total; i += 1) {
      const canvas = this.canvases[i];
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.save();
        ctx.strokeStyle = "#e2e7e1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, CANVAS_HEIGHT - 64);
        ctx.lineTo(CANVAS_WIDTH - MARGIN_X, CANVAS_HEIGHT - 64);
        ctx.stroke();

        ctx.font = `italic 17px ${SERIF_FONT}`;
        ctx.fillStyle = "#74817b";
        ctx.textAlign = "left";
        ctx.fillText(
          `5K-Rental Manager · Văn bản điện tử hai bên (Mã HĐ: ${contractId})`,
          MARGIN_X,
          CANVAS_HEIGHT - 50,
        );
        ctx.textAlign = "right";
        ctx.fillText(
          `Trang ${i + 1} / ${total}`,
          CANVAS_WIDTH - MARGIN_X,
          CANVAS_HEIGHT - 50,
        );
        ctx.restore();
      }
      const jpegBytes = await canvasToJpegBytes(canvas);
      pages.push({
        width: canvas.width,
        height: canvas.height,
        jpegBytes,
      });
    }

    return pages;
  }
}

function drawCardLines(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  header: string,
  badge: string,
  rows: string[],
): number {
  const padX = 22;
  const padY = 18;
  const innerWidth = width - padX * 2;
  ctx.save();
  ctx.font = `20px ${SERIF_FONT}`;
  const wrappedRows = rows.flatMap((row) => wrapLines(ctx, row, innerWidth));
  ctx.restore();

  const height = padY * 2 + 34 + wrappedRows.length * 28 + 6;
  drawRoundedRect(ctx, x, y, width, height, 12, "#f7f6f2", "#d8e2dc", 1.5);

  ctx.save();
  ctx.font = `bold 21px ${SERIF_FONT}`;
  ctx.fillStyle = "#15594f";
  ctx.textAlign = "left";
  ctx.fillText(header, x + padX, y + padY);

  ctx.font = `bold 16px ${SERIF_FONT}`;
  ctx.fillStyle = "#15594f";
  ctx.textAlign = "right";
  ctx.fillText(badge, x + width - padX, y + padY + 3);

  let rowY = y + padY + 36;
  ctx.font = `20px ${SERIF_FONT}`;
  ctx.fillStyle = "#203c37";
  ctx.textAlign = "left";
  for (const line of wrappedRows) {
    ctx.fillText(line, x + padX, rowY);
    rowY += 28;
  }
  ctx.restore();

  return height;
}

/**
 * Tạo và tải xuống file PDF hợp đồng thuê phòng điện tử đầy đủ cho cả Bên A và Bên B.
 */
export async function downloadContractPdf(contract: Contract): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("Chỉ hỗ trợ tải PDF trên trình duyệt.");
  }

  const landlord = contract.room?.property?.landlord;
  const tenant = contract.tenant;
  const property = contract.room?.property;
  const room = contract.room;
  const landlordName = landlord?.fullName ?? "Chủ trọ";
  const tenantName = tenant?.fullName ?? "Khách thuê";
  const isTerminated =
    contract.status === "TERMINATED" ||
    (contract.status as string) === "CANCELLED";
  const isSignedByTenant = Boolean(contract.tenantSignedAt);

  const renderer = new ContractCanvasRenderer();

  // Quốc hiệu & Tiêu ngữ
  renderer.drawCenteredText(
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    `bold 22px ${SERIF_FONT}`,
    "#203c37",
    30,
  );
  renderer.drawCenteredText(
    "Độc lập — Tự do — Hạnh phúc",
    `bold 19px ${SERIF_FONT}`,
    "#74817b",
    28,
  );
  {
    const ctx = renderer.getContext();
    ctx.save();
    ctx.strokeStyle = "#203c37";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CANVAS_WIDTH / 2 - 90, renderer.getY() + 4);
    ctx.lineTo(CANVAS_WIDTH / 2 + 90, renderer.getY() + 4);
    ctx.stroke();
    ctx.restore();
    renderer.advanceY(28);
  }

  // Tiêu đề hợp đồng
  renderer.drawCenteredText(
    "HỢP ĐỒNG THUÊ PHÒNG TRỌ & CĂN HỘ",
    `bold 32px ${SERIF_FONT}`,
    "#15594f",
    42,
  );
  renderer.drawCenteredText(
    `Số: ${contract.id}  •  Lập ngày: ${formatVnDate(contract.createdAt)}  •  Trạng thái: ${contractStatusLabel(contract)}`,
    `italic 19px ${SERIF_FONT}`,
    "#5d6b65",
    28,
  );
  renderer.drawDivider("#d8e2dc", 8, 22);

  // Thông tin 2 bên ký kết (2 cột song song)
  renderer.drawSectionTitle("THÔNG TIN CÁC BÊN KÝ KẾT");
  const colGap = 24;
  const colWidth = (CONTENT_WIDTH - colGap) / 2;

  const partyARows = [
    `Họ và tên: ${landlordName}`,
    `Số điện thoại: ${landlord?.phone ?? "Chưa cập nhật"}`,
    ...(landlord?.email ? [`Email: ${landlord.email}`] : []),
    `Cơ sở: ${property?.name ?? "Chưa cập nhật"}`,
    `Địa chỉ: ${property?.address ?? "Chưa cập nhật"}`,
  ];
  const partyBRows = [
    `Họ và tên: ${tenantName}`,
    `Số điện thoại: ${tenant?.phone ?? "Chưa cập nhật"}`,
    ...(tenant?.email ? [`Email: ${tenant.email}`] : []),
    `Vai trò: Người thuê chính (Chủ hợp đồng)`,
    `Phòng thuê: Phòng ${room?.roomNumber ?? contract.roomId}`,
  ];

  // Đo chiều cao 2 thẻ để tránh cắt ngang trang
  const ctxMeasure = renderer.getContext();
  ctxMeasure.save();
  ctxMeasure.font = `20px ${SERIF_FONT}`;
  const partyACount = partyARows.flatMap((r) =>
    wrapLines(ctxMeasure, r, colWidth - 44),
  ).length;
  const partyBCount = partyBRows.flatMap((r) =>
    wrapLines(ctxMeasure, r, colWidth - 44),
  ).length;
  ctxMeasure.restore();
  const estCardHeight = 76 + Math.max(partyACount, partyBCount) * 28;
  renderer.ensureSpace(estCardHeight + 16);

  const partyY = renderer.getY();
  const hA = drawCardLines(
    renderer.getContext(),
    MARGIN_X,
    partyY,
    colWidth,
    "BÊN A (BÊN CHO THUÊ)",
    "Chủ trọ",
    partyARows,
  );
  const hB = drawCardLines(
    renderer.getContext(),
    MARGIN_X + colWidth + colGap,
    partyY,
    colWidth,
    "BÊN B (BÊN THUÊ CHÍNH)",
    "Chủ HĐ",
    partyBRows,
  );
  renderer.advanceY(Math.max(hA, hB) + 22);

  // Danh sách thành viên ở cùng phòng
  if (contract.coTenants && contract.coTenants.length > 0) {
    renderer.drawSectionTitle(
      `DANH SÁCH THÀNH VIÊN CƯ TRÚ (${contract.coTenants.length} người)`,
    );
    for (const member of contract.coTenants) {
      const roleTag = member.isOriginalPrimary
        ? "Chủ HĐ gốc"
        : member.isTemporaryPrimary
          ? "Chủ HĐ tạm thời"
          : member.isPrimary
            ? "Người thuê chính"
            : "Bạn ở ghép";
      const statusTag = member.isActive === false ? " · Đã khóa TK" : "";
      renderer.drawParagraph(
        `• ${member.fullName} (${roleTag}${statusTag}) — SĐT: ${member.phone || "Chưa có"}` +
          `${member.email ? ` · Email: ${member.email}` : ""}` +
          `${member.joinedAt ? ` · Vào ở: ${formatVnDate(member.joinedAt)}` : ""}`,
        { indentX: 10, gapAfter: 6 },
      );
    }
    renderer.advanceY(8);
  }

  // Các điều khoản hợp đồng
  renderer.drawSectionTitle("ĐIỀU 1: ĐỐI TƯỢNG VÀ MỤC ĐÍCH THUÊ");
  renderer.drawParagraph(
    `1.1. Bên A đồng ý cho Bên B thuê căn phòng số ${room?.roomNumber ?? contract.roomId} thuộc cơ sở ${property?.name ?? "Chưa cập nhật"} tại địa chỉ: ${property?.address ?? "Chưa cập nhật"}.`,
  );
  renderer.drawParagraph(
    `1.2. Diện tích sử dụng riêng: ${room?.area ?? "Chưa cập nhật"} m². Hiện trạng bàn giao theo biên bản bàn giao thực tế giữa hai bên.`,
  );
  renderer.drawParagraph(
    `1.3. Mục đích thuê: Dùng làm nơi ở sinh hoạt văn minh, hợp pháp. Số lượng người ở tối đa là ${String(room?.maxOccupants ?? 2).padStart(2, "0")} người.`,
  );

  renderer.drawSectionTitle("ĐIỀU 2: THỜI HẠN THUÊ, GIÁ THUÊ & CHI PHÍ DỊCH VỤ");
  renderer.drawParagraph(
    `2.1. Thời hạn thuê bắt đầu từ ngày ${formatVnDate(contract.startDate)} ` +
      (contract.endDate
        ? `đến hết ngày ${formatVnDate(contract.endDate)}.`
        : "(Hợp đồng Vô thời hạn)."),
  );
  renderer.drawParagraph(
    `2.2. Giá thuê phòng theo hợp đồng: ${formatVnd(contract.monthlyRent)} VNĐ / tháng.`,
  );
  const elecRate =
    room?.electricityRate != null
      ? `${formatVnd(Number(room.electricityRate))} VNĐ/kWh`
      : "3.500 VNĐ/kWh (mặc định)";
  const waterUnit =
    room?.waterBillingType === "BY_METER" ? "m³" : "người/tháng";
  const waterRate =
    room?.waterRate != null
      ? `${formatVnd(Number(room.waterRate))} VNĐ/${waterUnit}`
      : `15.000 VNĐ/${waterUnit} (mặc định)`;
  renderer.drawParagraph("2.3. Chi phí dịch vụ sinh hoạt:", { gapAfter: 4 });
  renderer.drawParagraph(
    `• Tiền điện: ${elecRate} (theo chỉ số công tơ riêng).`,
    { indentX: 18, gapAfter: 4 },
  );
  renderer.drawParagraph(
    `• Tiền nước: ${waterRate} (${room?.waterBillingType === "BY_METER" ? "theo đồng hồ nước" : "theo số người ở đã xác minh"}).`,
    { indentX: 18, gapAfter: 4 },
  );
  renderer.drawParagraph(
    `• Phí dịch vụ chung: ${formatVnd(Number(room?.serviceFee ?? 0))} VNĐ/phòng/tháng  ·  Internet: ${formatVnd(Number(room?.internetFee ?? 0))} VNĐ/phòng/tháng  ·  Giữ xe: ${formatVnd(Number(room?.parkingFee ?? 0))} VNĐ/phòng/tháng.`,
    { indentX: 18, gapAfter: 8 },
  );
  if (contract.terms?.trim()) {
    renderer.drawParagraph(`2.4. Thỏa thuận / Điều khoản bổ sung: ${contract.terms.trim()}`);
  }
  renderer.drawParagraph(
    "2.5. Phương thức thanh toán: Thanh toán định kỳ hàng tháng từ ngày 01 đến ngày 05 qua mã QR VietQR hoặc chuyển khoản ngân hàng trên nền tảng 5K-Rental Manager.",
  );

  renderer.drawSectionTitle("ĐIỀU 3: TIỀN ĐẶT CỌC GIỮ PHÒNG VÀ HOÀN CỌC");
  renderer.drawParagraph(
    `3.1. Bên B đặt cọc cho Bên A số tiền: ${formatVnd(contract.depositPaid)} VNĐ để bảo đảm thực hiện đúng các điều khoản hợp đồng.`,
  );
  renderer.drawParagraph(
    "3.2. Tiền đặt cọc được giữ an toàn trên hệ thống đối soát của 5K-Rental Manager. Khi hợp đồng kết thúc đúng hạn, Bên A có trách nhiệm hoàn trả 100% tiền cọc cho Bên B sau khi trừ các khoản chi phí điện, nước hoặc hư hại tài sản (nếu có do lỗi của Bên B).",
  );

  renderer.drawSectionTitle("ĐIỀU 4: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN CHO THUÊ (BÊN A)");
  renderer.drawParagraph(
    `4.1. Bàn giao phòng và trang thiết bị theo hiện trạng cam kết vào ngày ${formatVnDate(contract.startDate)}.`,
  );
  renderer.drawParagraph(
    "4.2. Bảo đảm quyền sử dụng riêng tư, an toàn cho Bên B. Chịu trách nhiệm bảo trì, sửa chữa các hư hỏng kết cấu lớn và hệ thống cấp thoát nước, nguồn điện chung của tòa nhà.",
  );

  renderer.drawSectionTitle("ĐIỀU 5: QUYỀN VÀ TRÁCH NHIỆM CỦA BÊN THUÊ (BÊN B)");
  renderer.drawParagraph(
    "5.1. Sử dụng phòng đúng mục đích cư trú văn minh; tuân thủ nghiêm ngặt các quy định về Phòng cháy chữa cháy (PCCC) và an ninh trật tự khu phố.",
  );
  renderer.drawParagraph(
    "5.2. Giữ gìn vệ sinh chung, không gây ồn ào sau 23h00 đêm; không tự ý thay đổi kết cấu xây dựng của căn phòng khi chưa có sự đồng ý bằng văn bản của Bên A.",
  );

  renderer.drawSectionTitle("ĐIỀU 6: ĐIỀU KHOẢN CHUNG & HIỆU LỰC");
  renderer.drawParagraph(
    "6.1. Hợp đồng điện tử này có giá trị pháp lý ràng buộc kể từ thời điểm cả hai bên hoàn tất việc ký số xác thực theo Luật Giao dịch điện tử số 20/2023/QH15.",
  );
  renderer.drawParagraph(
    "6.2. Mọi tranh chấp phát sinh trong quá trình thực hiện hợp đồng sẽ được ưu tiên hòa giải qua Trung tâm hỗ trợ 5K-Rental Manager. Nếu không hòa giải được, vụ việc sẽ được đưa ra Tòa án nhân dân có thẩm quyền giải quyết.",
  );

  // Khối Chữ ký số 2 bên — luôn giữ nguyên khối trên cùng một trang
  renderer.drawDivider("#d8e2dc", 8, 18);
  const sigBoxHeight = 205;
  renderer.ensureSpace(sigBoxHeight + 10);
  const sigY = renderer.getY();
  const sigCtx = renderer.getContext();

  const drawSignatureBox = (
    x: number,
    title: string,
    signerName: string,
    signed: boolean,
    signedAtText: string,
    unsignedText: string,
  ) => {
    drawRoundedRect(
      sigCtx,
      x,
      sigY,
      colWidth,
      sigBoxHeight,
      12,
      "#f7f6f2",
      "#d8e2dc",
      1.5,
    );
    sigCtx.save();
    sigCtx.font = `bold 19px ${SERIF_FONT}`;
    sigCtx.fillStyle = "#5d6b65";
    sigCtx.textAlign = "center";
    sigCtx.fillText(title, x + colWidth / 2, sigY + 18);

    if (signed) {
      drawRoundedRect(
        sigCtx,
        x + 36,
        sigY + 54,
        colWidth - 72,
        92,
        8,
        "#eaf2ed",
        "#15594f",
        1.5,
      );
      sigCtx.font = `bold 19px ${SERIF_FONT}`;
      sigCtx.fillStyle = "#15594f";
      sigCtx.textAlign = "center";
      sigCtx.fillText("✓ ĐÃ KÝ SỐ ĐIỆN TỬ", x + colWidth / 2, sigY + 68);
      sigCtx.font = `17px ${SERIF_FONT}`;
      sigCtx.fillStyle = "#203c37";
      sigCtx.fillText(signerName, x + colWidth / 2, sigY + 95);
      sigCtx.font = `15px ${SERIF_FONT}`;
      sigCtx.fillStyle = "#5d6b65";
      sigCtx.fillText(
        `Thời gian: ${signedAtText}`,
        x + colWidth / 2,
        sigY + 119,
      );
    } else {
      drawRoundedRect(
        sigCtx,
        x + 36,
        sigY + 66,
        colWidth - 72,
        66,
        8,
        "#ffffff",
        "#d8e2dc",
        1.2,
      );
      sigCtx.font = `italic 18px ${SERIF_FONT}`;
      sigCtx.fillStyle = "#74817b";
      sigCtx.textAlign = "center";
      sigCtx.fillText(unsignedText, x + colWidth / 2, sigY + 89);
    }

    sigCtx.font = `bold 21px ${SERIF_FONT}`;
    sigCtx.fillStyle = "#203c37";
    sigCtx.textAlign = "center";
    sigCtx.fillText(signerName, x + colWidth / 2, sigY + 164);
    sigCtx.restore();
  };

  drawSignatureBox(
    MARGIN_X,
    "ĐẠI DIỆN BÊN CHO THUÊ (BÊN A)",
    landlordName,
    true,
    formatVnDateTime(contract.landlordSignedAt ?? contract.createdAt),
    "",
  );
  drawSignatureBox(
    MARGIN_X + colWidth + colGap,
    "ĐẠI DIỆN BÊN THUÊ (BÊN B)",
    tenantName,
    isSignedByTenant,
    formatVnDateTime(contract.tenantSignedAt),
    isTerminated ? "Hợp đồng đã chấm dứt" : "Chờ khách thuê ký số",
  );
  renderer.advanceY(sigBoxHeight + 16);

  const pages = await renderer.finalize(contract.id);
  const pdfBytes = buildPdfFromJpegPages(pages);
  const pdfBuffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([pdfBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);

  const safeRoom = (room?.roomNumber ?? contract.id)
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .replace(/-+/g, "-");
  const filename = `hop-dong-thue-phong-${safeRoom}-${contract.id.slice(0, 8)}.pdf`;

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
