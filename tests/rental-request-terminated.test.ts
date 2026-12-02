import assert from "node:assert/strict";
import {
  filterRentalRequestCards,
  mapRentalRequestCards,
} from "../client/lib/rental-request-status";
import type { Contract, RentalRequest } from "../client/types/models";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log("Running Terminated Rental Request Card tests...");

test("terminated contract moves request from APPROVED to COMPLETED and finishes step 4", () => {
  const requests = [
    {
      id: "req-1",
      roomId: "room-k05",
      tenantId: "tenant-1",
      landlordId: "landlord-1",
      status: "CONTRACT_READY",
      moveInDate: "2026-12-02T00:00:00.000Z",
      leaseTermMonths: 12,
      occupantsCount: 1,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    },
  ] as RentalRequest[];

  const contracts = [
    {
      id: "contract-1",
      roomId: "room-k05",
      tenantId: "tenant-1",
      startDate: "2026-12-02T00:00:00.000Z",
      depositPaid: 3500000,
      monthlyRent: 3500000,
      status: "TERMINATED",
      tenantSignedAt: "2026-12-01T10:05:00.000Z",
      createdAt: "2026-12-01T10:01:00.000Z",
      updatedAt: "2026-12-02T10:00:00.000Z",
    },
  ] as Contract[];

  const mapped = mapRentalRequestCards(requests, contracts);
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].isContractTerminated, true);
  assert.equal(mapped[0].currentStep, 4);

  assert.equal(filterRentalRequestCards(mapped, "ALL").length, 1);
  assert.equal(filterRentalRequestCards(mapped, "PENDING").length, 0);
  assert.equal(filterRentalRequestCards(mapped, "APPROVED").length, 0);
  assert.equal(filterRentalRequestCards(mapped, "COMPLETED").length, 1);
});

test("terminated contract before tenant signs also moves to COMPLETED", () => {
  const requests = [
    {
      id: "req-unsigned",
      roomId: "room-k05",
      tenantId: "tenant-1",
      landlordId: "landlord-1",
      status: "CONTRACT_READY",
      moveInDate: "2026-12-02T00:00:00.000Z",
      leaseTermMonths: 12,
      occupantsCount: 1,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    },
  ] as RentalRequest[];

  const contracts = [
    {
      id: "contract-unsigned",
      roomId: "room-k05",
      tenantId: "tenant-1",
      startDate: "2026-12-02T00:00:00.000Z",
      depositPaid: 3500000,
      monthlyRent: 3500000,
      status: "TERMINATED",
      tenantSignedAt: null,
      createdAt: "2026-12-01T10:01:00.000Z",
      updatedAt: "2026-12-02T10:00:00.000Z",
    },
  ] as Contract[];

  const mapped = mapRentalRequestCards(requests, contracts);
  assert.equal(mapped[0].isContractTerminated, true);
  assert.equal(mapped[0].contractSigned, false);
  assert.equal(mapped[0].currentStep, 4);
  assert.equal(filterRentalRequestCards(mapped, "APPROVED").length, 0);
  assert.equal(filterRentalRequestCards(mapped, "COMPLETED").length, 1);
});

test("chronological matching pairs multiple rentals of same room/tenant cleanly and ignores SUBMITTED requests", () => {
  const requests = [
    {
      id: "req-old",
      roomId: "room-1",
      tenantId: "tenant-1",
      landlordId: "landlord-1",
      status: "SIGNED",
      moveInDate: "2025-01-01T00:00:00.000Z",
      leaseTermMonths: 12,
      occupantsCount: 1,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-01T00:00:00.000Z",
    },
    {
      id: "req-new-approved",
      roomId: "room-1",
      tenantId: "tenant-1",
      landlordId: "landlord-1",
      status: "CONTRACT_READY",
      moveInDate: "2026-12-01T00:00:00.000Z",
      leaseTermMonths: 12,
      occupantsCount: 1,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "req-new-submitted",
      roomId: "room-1",
      tenantId: "tenant-1",
      landlordId: "landlord-1",
      status: "SUBMITTED",
      moveInDate: "2026-12-05T00:00:00.000Z",
      leaseTermMonths: 6,
      occupantsCount: 1,
      createdAt: "2026-12-02T00:00:00.000Z",
      updatedAt: "2026-12-02T00:00:00.000Z",
    },
  ] as RentalRequest[];

  const contracts = [
    {
      id: "contract-new",
      roomId: "room-1",
      tenantId: "tenant-1",
      startDate: "2026-12-01T00:00:00.000Z",
      depositPaid: 3000000,
      monthlyRent: 3000000,
      status: "ACTIVE",
      tenantSignedAt: "2026-12-01T02:00:00.000Z",
      createdAt: "2026-12-01T01:00:00.000Z",
      updatedAt: "2026-12-01T02:00:00.000Z",
    },
    {
      id: "contract-old",
      roomId: "room-1",
      tenantId: "tenant-1",
      startDate: "2025-01-01T00:00:00.000Z",
      depositPaid: 3000000,
      monthlyRent: 3000000,
      status: "TERMINATED",
      tenantSignedAt: "2025-01-01T02:00:00.000Z",
      createdAt: "2025-01-01T01:00:00.000Z",
      updatedAt: "2025-12-31T00:00:00.000Z",
    },
  ] as Contract[];

  const mapped = mapRentalRequestCards(requests, contracts);
  const oldCard = mapped.find((m) => m.id === "req-old")!;
  const newApprovedCard = mapped.find((m) => m.id === "req-new-approved")!;
  const newSubmittedCard = mapped.find((m) => m.id === "req-new-submitted")!;

  assert.equal(oldCard.contractId, "contract-old");
  assert.equal(oldCard.isContractTerminated, true);

  assert.equal(newApprovedCard.contractId, "contract-new");
  assert.equal(newApprovedCard.isContractTerminated, false);

  assert.equal(newSubmittedCard.contractId, undefined);
  assert.equal(newSubmittedCard.isContractTerminated, false);

  assert.equal(filterRentalRequestCards(mapped, "APPROVED").map((r) => r.id).join(","), "req-new-approved");
  assert.equal(filterRentalRequestCards(mapped, "COMPLETED").map((r) => r.id).join(","), "req-old");
  assert.equal(filterRentalRequestCards(mapped, "PENDING").map((r) => r.id).join(","), "req-new-submitted");
});

console.log(`All ${passed} Terminated Rental Request tests passed!`);
