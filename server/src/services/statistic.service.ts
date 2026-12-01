import prisma from '../config/db';

export const statisticService = {
  // 1. Dashboard cho ADMIN (Toàn hệ thống)
  getAdminStats: async () => {
    const [
      totalUsers,
      totalPosts,
      totalAppointments,
      pendingPosts,
      pendingReports,
      totalRooms,
      occupiedRooms,
      verifiedLandlords,
      totalProperties,
      publicPosts,
      totalPostViews,
      usersByRole,
    ] = await prisma.$transaction([
      prisma.user.count(),
      prisma.post.count(),
      prisma.appointment.count({ where: { status: 'COMPLETED' } }),
      prisma.post.count({ where: { status: 'PENDING' } }),
      prisma.report.count({ where: { status: 'PENDING' } }),
      prisma.room.count(),
      prisma.room.count({ where: { status: 'RENTED' } }),
      prisma.kycSubmission.count({ where: { status: 'APPROVED' } }),
      prisma.property.count(),
      prisma.post.count({ where: { status: 'APPROVED' } }),
      prisma.post.aggregate({ _sum: { viewCount: true } }),
      prisma.user.groupBy({
        by: ['role'],
        orderBy: { role: 'asc' },
        _count: { _all: true },
      }),
    ]);
    const roleCounts = usersByRole.map((row) => {
      if (typeof row._count !== 'object' || row._count === null || row._count._all === undefined) {
        throw new Error('Prisma did not return user counts grouped by role');
      }
      return { role: row.role, count: row._count._all };
    });

    return {
      overview: {
        totalUsers,
        totalPosts,
        totalAppointments,
        pendingPosts,
        pendingReports,
        totalRooms,
        occupiedRooms,
        vacantRooms: totalRooms - occupiedRooms,
        totalProperties,
        verifiedLandlords,
        publicPosts,
        totalPostViews: totalPostViews._sum.viewCount ?? 0,
      },
      usersByRole: roleCounts
    };
  },

  // 2. Dashboard cho LANDLORD (Quản lý nhà trọ của mình)
  getLandlordStats: async (landlordId: string) => {
    // Đếm tổng số phòng
    const totalRooms = await prisma.room.count({
      where: { property: { landlordId } }
    });

    // Đếm phòng theo trạng thái (Trống, Đã thuê, Bảo trì)
    const roomsByStatus = await prisma.room.groupBy({
      by: ['status'],
      where: { property: { landlordId } },
      _count: { _all: true }
    });

    // Tính tổng doanh thu dự kiến (Dựa trên các hợp đồng đang ACTIVE)
    const activeContracts = await prisma.contract.findMany({
      where: { room: { property: { landlordId } }, status: 'ACTIVE' },
      select: { monthlyRent: true }
    });
    
    const expectedMonthlyRevenue = activeContracts.reduce(
      (sum, contract) => sum + Number(contract.monthlyRent), 0
    );

    // Đếm số lịch hẹn đang chờ duyệt
    const pendingAppointments = await prisma.appointment.count({
      where: { landlordId, status: 'PENDING' }
    });

    return {
      totalRooms,
      expectedMonthlyRevenue,
      pendingAppointments,
      roomsByStatus: roomsByStatus.map(r => ({ status: r.status, count: r._count._all }))
    };
  }
};