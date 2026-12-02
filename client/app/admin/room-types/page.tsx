"use client";

import * as React from "react";
import { Building, Plus } from "lucide-react";
import { apiClient } from "@/lib/api";
import { RoomType } from "@/types/models";

export default function AdminRoomTypesPage() {
  const [roomTypes, setRoomTypes] = React.useState<RoomType[]>([]);
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    void apiClient.admin.getRoomTypes()
      .then((data) => {
        if (active) setRoomTypes(data ?? []);
      })
      .catch((loadError) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Không thể tải loại phòng.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    setError("");
    setIsSaving(true);
    try {
      const created = await apiClient.admin.createRoomType({ name });
      setRoomTypes((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name, "vi")));
      setName("");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Không thể tạo loại phòng.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <p className="text-[12px] text-[#74817b]">Quản trị hệ thống</p>
        <h1 className="mt-0.5 text-[26px] font-semibold text-[#203c37]">Loại phòng / loại hình trọ</h1>
        <p className="mt-0.5 text-[14px] text-[#74817b]">
          Quản lý các lựa chọn loại hình để chủ trọ gắn vào phòng khi tạo hoặc chỉnh sửa.
        </p>
      </div>

      <form onSubmit={handleCreate} className="flex flex-col gap-2 rounded-[12px] border border-[#e2e7e1] bg-white p-4 shadow-xs sm:flex-row">
        <input
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ví dụ: Căn hộ dịch vụ"
          className="min-h-11 min-w-0 flex-1 rounded border border-[#e2e7e1] px-3 text-sm text-[#203c37]"
        />
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex min-h-11 items-center justify-center gap-1 rounded bg-[#15594f] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="size-4" /> {isSaving ? "Đang thêm..." : "Thêm loại"}
        </button>
      </form>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="divide-y rounded-[12px] border border-[#e2e7e1] bg-white shadow-xs">
        {isLoading ? (
          <p className="p-4 text-sm text-[#74817b]">Đang tải loại phòng...</p>
        ) : roomTypes.map((roomType) => (
          <div key={roomType.id} className="flex items-center gap-3 p-4 text-sm text-[#203c37]">
            <Building className="size-4 shrink-0 text-[#15594f]" />
            <span>{roomType.name}</span>
            {roomType.name === "Nhà trọ" && (
              <span className="ml-auto rounded-full bg-[#eaf2ed] px-2 py-0.5 text-[11px] font-medium text-[#15594f]">
                Mặc định
              </span>
            )}
          </div>
        ))}
        {!isLoading && roomTypes.length === 0 && (
          <p className="p-4 text-sm text-[#74817b]">Chưa có loại phòng nào.</p>
        )}
      </div>
    </div>
  );
}
