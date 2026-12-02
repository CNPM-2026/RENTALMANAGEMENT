import type {
  Contract,
  ContractStatus,
  RentalRequest as ApiRentalRequest,
} from "@/types/models";

export interface MappedRentalRequestCard {
  id: string;
  contractId?: string;
  contractStatus?: ContractStatus;
  isContractTerminated: boolean;
  roomTitle: string;
  roomNumber: string;
  roomAddress: string;
  roomImage: string;
  monthlyRent: number;
  depositAmount: number;
  contractSigned: boolean;
  moveInDate: string;
  leaseTermMonths: number;
  occupantsCount: number;
  landlordName: string;
  landlordPhone: string;
  landlordId: string;
  status: "SUBMITTED" | "APPROVED" | "CONTRACT_READY" | "SIGNED" | "REJECTED";
  currentStep: number;
  createdAt: string;
}

export type RentalRequestTab = "ALL" | "PENDING" | "APPROVED" | "COMPLETED";

export function isContractTerminatedStatus(status?: ContractStatus | string | null): boolean {
  return status === "TERMINATED" || status === "CANCELLED";
}

export function buildContractMapByRequestId(
  items: ApiRentalRequest[],
  contracts: Contract[],
): Map<string, Contract> {
  const result = new Map<string, Contract>();
  const eligible = items.filter(
    (item) =>
      item.status !== "SUBMITTED" &&
      item.status !== "REJECTED" &&
      item.status !== "CANCELLED",
  );

  const groupedRequests = new Map<string, ApiRentalRequest[]>();
  for (const item of eligible) {
    const key = `${item.roomId}:${item.tenantId}`;
    const list = groupedRequests.get(key) ?? [];
    list.push(item);
    groupedRequests.set(key, list);
  }

  for (const [key, reqList] of groupedRequests.entries()) {
    const [roomId, tenantId] = key.split(":");
    const sortedReqs = [...reqList].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    const matchingContracts = contracts
      .filter((c) => c.roomId === roomId && c.tenantId === tenantId)
      .sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );

    if (matchingContracts.length === 0) continue;

    sortedReqs.forEach((req, idx) => {
      const matched =
        matchingContracts[idx] ??
        matchingContracts[matchingContracts.length - 1];
      if (matched) {
        result.set(req.id, matched);
      }
    });
  }

  return result;
}

export function mapRentalRequestCards(
  items: ApiRentalRequest[],
  contracts: Contract[],
): MappedRentalRequestCard[] {
  const contractByRequestId = buildContractMapByRequestId(items, contracts);
  return items.map((item) => {
    const contract = contractByRequestId.get(item.id);
    const contractSigned = Boolean(contract?.tenantSignedAt);
    const isContractTerminated = Boolean(
      contract && isContractTerminatedStatus(contract.status),
    );
    return {
      id: item.id,
      contractId: contract?.id,
      contractStatus: contract?.status,
      isContractTerminated,
      roomTitle: item.room?.property?.name ?? "Phòng thuê",
      roomNumber: item.room?.roomNumber ?? "---",
      roomAddress: item.room?.property?.address ?? "Chưa cập nhật địa chỉ",
      roomImage:
        item.room?.property?.images?.[0]?.imageUrl ?? "/images/default-room.svg",
      monthlyRent: item.room?.priceMonthly ?? 0,
      depositAmount: item.room?.priceMonthly ?? 0,
      moveInDate: item.moveInDate,
      leaseTermMonths: item.leaseTermMonths,
      occupantsCount: item.occupantsCount,
      landlordName:
        contract?.room?.property?.landlord?.fullName ??
        item.tenant?.fullName ??
        "Chủ trọ",
      landlordPhone: item.tenant?.phone ?? "",
      landlordId: item.landlordId,
      status: item.status === "CANCELLED" ? "REJECTED" : item.status,
      contractSigned,
      currentStep:
        item.status === "SIGNED" || contractSigned || isContractTerminated
          ? 4
          : item.status === "APPROVED" || item.status === "CONTRACT_READY"
            ? 3
            : 1,
      createdAt: item.createdAt,
    };
  });
}

export function filterRentalRequestCards(
  requests: MappedRentalRequestCard[],
  activeTab: RentalRequestTab,
): MappedRentalRequestCard[] {
  return requests.filter((r) => {
    if (activeTab === "PENDING") return r.status === "SUBMITTED";
    if (activeTab === "APPROVED") {
      return (
        !r.isContractTerminated &&
        (r.status === "APPROVED" || r.status === "CONTRACT_READY")
      );
    }
    if (activeTab === "COMPLETED") {
      return r.status === "SIGNED" || r.isContractTerminated;
    }
    return true;
  });
}
