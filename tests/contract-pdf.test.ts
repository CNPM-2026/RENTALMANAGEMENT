import assert from "node:assert/strict";
import {
  buildPdfFromJpegPages,
  contractStatusLabel,
} from "../client/lib/contract-pdf";
import type { Contract } from "../client/types/models";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log("Running 2-party Contract PDF unit tests...");

test("buildPdfFromJpegPages produces valid multi-page PDF 1.4 with accurate xref offsets", () => {
  const page1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const page2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x12, 0xaa, 0xbb, 0xff, 0xd9]);

  const pdfBytes = buildPdfFromJpegPages([
    { width: 1240, height: 1754, jpegBytes: page1 },
    { width: 1240, height: 1754, jpegBytes: page2 },
  ]);

  const text = new TextDecoder("latin1").decode(pdfBytes);
  assert.ok(text.startsWith("%PDF-1.4\n"), "Must start with %PDF-1.4 header");
  assert.ok(text.includes("/Type /Catalog /Pages 2 0 R"), "Must include Catalog");
  assert.ok(text.includes("/Type /Pages /Kids [3 0 R 6 0 R] /Count 2"), "Must index both pages");
  assert.ok(text.includes("/Filter /DCTDecode /Length 8 >>"), "Page 1 JPEG stream length");
  assert.ok(text.includes("/Filter /DCTDecode /Length 10 >>"), "Page 2 JPEG stream length");
  assert.ok(text.trimEnd().endsWith("%%EOF"), "Must end with %%EOF");

  // Verify xref table byte offsets point exactly to "N 0 obj"
  const xrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(xrefMatch, "startxref must exist");
  const xrefPos = Number(xrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 4), "xref", "startxref must point to xref");

  const xrefSection = text.slice(xrefPos);
  const entryMatches = [...xrefSection.matchAll(/(\d{10}) 00000 n /g)];
  // 2 metadata objects + 2 * 3 page objects = 8 objects
  assert.equal(entryMatches.length, 8, "Should have 8 active object xref entries");
  entryMatches.forEach((match, idx) => {
    const objId = idx + 1;
    const offset = Number(match[1]);
    assert.ok(
      text.slice(offset).startsWith(`${objId} 0 obj\n`),
      `Object ${objId} offset ${offset} must point to '${objId} 0 obj'`,
    );
  });
});

test("buildPdfFromJpegPages throws when pages list is empty", () => {
  assert.throws(() => buildPdfFromJpegPages([]), /Không có trang nội dung/);
});

test("contractStatusLabel returns accurate Vietnamese status labels", () => {
  const base = {
    id: "c1",
    roomId: "r1",
    tenantId: "t1",
    startDate: "2026-01-01",
    depositPaid: 3500000,
    monthlyRent: 3500000,
    status: "PENDING",
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  } as Contract;

  assert.equal(contractStatusLabel(base), "CHỜ KHÁCH THUÊ KÝ SỐ");
  assert.equal(contractStatusLabel({ ...base, status: "ACTIVE" }), "ĐANG CÓ HIỆU LỰC");
  assert.equal(contractStatusLabel({ ...base, status: "TERMINATED" }), "ĐÃ CHẤM DỨT");
  assert.equal(contractStatusLabel({ ...base, status: "EXPIRED" }), "ĐÃ HẾT HẠN");
  assert.equal(contractStatusLabel({ ...base, status: "SUSPENDED" }), "TẠM ĐÌNH CHỈ");
});

console.log(`All ${passed} Contract PDF tests passed!`);
