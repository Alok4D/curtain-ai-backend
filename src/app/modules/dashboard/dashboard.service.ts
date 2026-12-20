import httpStatus from 'http-status';
import AppError from '../../errors/AppError';
import { Curtain } from '../curtain/curtain.model';
import { Visualization } from '../visualizer/visualizer.model';
import { User } from '../user/user.model';

const getDashboardOverviewStats = async () => {
  const [
    totalPreviews,
    activeFabrics,
    curtainsCount,
    sheersCount,
    rollersCount,
    totalUsers,
    recentUsers,
    recentPreviews,
  ] = await Promise.all([
    Visualization.countDocuments(),
    Curtain.countDocuments({ isDeleted: false }),
    Curtain.countDocuments({ category: 'curtains', isDeleted: false }),
    Curtain.countDocuments({ category: 'sheers', isDeleted: false }),
    Curtain.countDocuments({ category: 'rollers', isDeleted: false }),
    User.countDocuments({ isDeleted: false }),
    User.find({ isDeleted: false })
      .select('name email role status phone location authProvider avatarUrl createdAt')
      .sort({ createdAt: -1 })
      .limit(10),
    Visualization.find()
      .sort({ createdAt: -1 })
      .limit(8)
      .populate('userId', 'name email avatarUrl'),
  ]);

  return {
    metrics: {
      aiPreviews: {
        total: totalPreviews,
        change: 'Live count',
        label: 'AI Room Previews',
        subtitle: 'Rooms transformed with AI',
      },
      activeCatalog: {
        total: activeFabrics,
        change: `${curtainsCount + sheersCount + rollersCount} Styles`,
        categories: {
          curtains: curtainsCount,
          sheers: sheersCount,
          rollers: rollersCount,
        },
        label: 'Active Fabric Catalog',
        subtitle: 'Curtains, Sheers, Rollers',
      },
      totalUsers: {
        total: totalUsers,
        change: 'Registered',
        label: 'Studio Clients & Users',
        subtitle: 'Registered accounts & designers',
      },
      consultationPipeline: {
        value: 'AED 94,500',
        change: '+14.0%',
        label: 'Consultation Pipeline',
        subtitle: 'Estimated custom drape orders',
      },
    },
    recentUsers,
    recentPreviews,
  };
};

interface AdminUsersQuery {
  page?: number | string;
  limit?: number | string;
  searchTerm?: string;
  role?: string;
  status?: string;
}

const getAllUsersWithStats = async (query: AdminUsersQuery) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { isDeleted: false };

  if (query.role && ['admin', 'user'].includes(query.role)) {
    filter.role = query.role;
  }

  if (query.status && ['active', 'blocked'].includes(query.status)) {
    filter.status = query.status;
  }

  if (query.searchTerm && query.searchTerm.trim()) {
    const regex = new RegExp(query.searchTerm.trim(), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const [users, total, usageAgg] = await Promise.all([
    User.find(filter)
      .select('name email role status phone location authProvider avatarUrl createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
    Visualization.aggregate<{
      _id: string;
      generatedCount: number;
      lastGeneratedAt: Date;
    }>([
      { $match: { userId: { $ne: null } } },
      {
        $group: {
          _id: '$userId',
          generatedCount: { $sum: 1 },
          lastGeneratedAt: { $max: '$createdAt' },
        },
      },
    ]),
  ]);

  const usageMap = new Map<
    string,
    { generatedCount: number; lastGeneratedAt: Date }
  >();
  for (const row of usageAgg) {
    usageMap.set(String(row._id), {
      generatedCount: row.generatedCount,
      lastGeneratedAt: row.lastGeneratedAt,
    });
  }

  const enrichedUsers = users.map((u) => {
    const stats = usageMap.get(String(u._id));
    return {
      ...u,
      generatedCount: stats?.generatedCount || 0,
      lastGeneratedAt: stats?.lastGeneratedAt || null,
    };
  });

  return {
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    users: enrichedUsers,
  };
};

interface AdminVisualizationsQuery {
  page?: number | string;
  limit?: number | string;
  userId?: string;
  searchTerm?: string;
}

const getAllVisualizations = async (query: AdminVisualizationsQuery) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(query.limit) || 12));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};

  if (query.userId && query.userId.trim()) {
    filter.userId = query.userId.trim();
  }

  if (query.searchTerm && query.searchTerm.trim()) {
    const regex = new RegExp(query.searchTerm.trim(), 'i');
    const matchingUsers = await User.find({
      isDeleted: false,
      $or: [{ name: regex }, { email: regex }],
    })
      .select('_id')
      .lean();

    const matchingUserIds = matchingUsers.map((u) => u._id);

    filter.$or = [
      { curtainName: regex },
      { headerStyle: regex },
      ...(matchingUserIds.length > 0 ? [{ userId: { $in: matchingUserIds } }] : []),
    ];
  }

  const [visualizations, total] = await Promise.all([
    Visualization.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'name email avatarUrl authProvider role status')
      .lean(),
    Visualization.countDocuments(filter),
  ]);

  return {
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
    visualizations,
  };
};

const updateUserStatus = async (
  targetUserId: string,
  status: 'active' | 'blocked',
  requestingUserId?: string,
) => {
  if (!['active', 'blocked'].includes(status)) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid user status value.');
  }

  if (requestingUserId && String(requestingUserId) === String(targetUserId)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'You cannot change the status of your own admin account.',
    );
  }

  const updated = await User.findOneAndUpdate(
    { _id: targetUserId, isDeleted: false },
    { status },
    { new: true },
  ).select('name email role status phone location authProvider avatarUrl createdAt');

  if (!updated) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  return updated;
};

const deleteUser = async (targetUserId: string, requestingUserId?: string) => {
  if (requestingUserId && String(requestingUserId) === String(targetUserId)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'You cannot delete your own admin account.',
    );
  }

  const deleted = await User.findOneAndUpdate(
    { _id: targetUserId, isDeleted: false },
    { isDeleted: true },
    { new: true },
  );

  if (!deleted) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  return deleted;
};

const deleteVisualization = async (visualizationId: string) => {
  const deleted = await Visualization.findByIdAndDelete(visualizationId);
  if (!deleted) {
    throw new AppError(httpStatus.NOT_FOUND, 'Visualization record not found!');
  }
  return deleted;
};

export const DashboardService = {
  getDashboardOverviewStats,
  getAllUsersWithStats,
  getAllVisualizations,
  updateUserStatus,
  deleteUser,
  deleteVisualization,
};
