"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardService = void 0;
const http_status_1 = __importDefault(require("http-status"));
const AppError_1 = __importDefault(require("../../errors/AppError"));
const curtain_model_1 = require("../curtain/curtain.model");
const visualizer_model_1 = require("../visualizer/visualizer.model");
const user_model_1 = require("../user/user.model");
const getDashboardOverviewStats = () => __awaiter(void 0, void 0, void 0, function* () {
    const [totalPreviews, activeFabrics, curtainsCount, sheersCount, rollersCount, totalUsers, recentUsers, recentPreviews,] = yield Promise.all([
        visualizer_model_1.Visualization.countDocuments(),
        curtain_model_1.Curtain.countDocuments({ isDeleted: false }),
        curtain_model_1.Curtain.countDocuments({ category: 'curtains', isDeleted: false }),
        curtain_model_1.Curtain.countDocuments({ category: 'sheers', isDeleted: false }),
        curtain_model_1.Curtain.countDocuments({ category: 'rollers', isDeleted: false }),
        user_model_1.User.countDocuments({ isDeleted: false }),
        user_model_1.User.find({ isDeleted: false })
            .select('name email role status phone location authProvider avatarUrl createdAt')
            .sort({ createdAt: -1 })
            .limit(10),
        visualizer_model_1.Visualization.find()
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
});
const getAllUsersWithStats = (query) => __awaiter(void 0, void 0, void 0, function* () {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
    const skip = (page - 1) * limit;
    const filter = { isDeleted: false };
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
    const [users, total, usageAgg] = yield Promise.all([
        user_model_1.User.find(filter)
            .select('name email role status phone location authProvider avatarUrl createdAt')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        user_model_1.User.countDocuments(filter),
        visualizer_model_1.Visualization.aggregate([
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
    const usageMap = new Map();
    for (const row of usageAgg) {
        usageMap.set(String(row._id), {
            generatedCount: row.generatedCount,
            lastGeneratedAt: row.lastGeneratedAt,
        });
    }
    const enrichedUsers = users.map((u) => {
        const stats = usageMap.get(String(u._id));
        return Object.assign(Object.assign({}, u), { generatedCount: (stats === null || stats === void 0 ? void 0 : stats.generatedCount) || 0, lastGeneratedAt: (stats === null || stats === void 0 ? void 0 : stats.lastGeneratedAt) || null });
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
});
const getAllVisualizations = (query) => __awaiter(void 0, void 0, void 0, function* () {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(query.limit) || 12));
    const skip = (page - 1) * limit;
    const filter = {};
    if (query.userId && query.userId.trim()) {
        filter.userId = query.userId.trim();
    }
    if (query.searchTerm && query.searchTerm.trim()) {
        const regex = new RegExp(query.searchTerm.trim(), 'i');
        const matchingUsers = yield user_model_1.User.find({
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
    const [visualizations, total] = yield Promise.all([
        visualizer_model_1.Visualization.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('userId', 'name email avatarUrl authProvider role status')
            .lean(),
        visualizer_model_1.Visualization.countDocuments(filter),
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
});
const updateUserStatus = (targetUserId, status, requestingUserId) => __awaiter(void 0, void 0, void 0, function* () {
    if (!['active', 'blocked'].includes(status)) {
        throw new AppError_1.default(http_status_1.default.BAD_REQUEST, 'Invalid user status value.');
    }
    if (requestingUserId && String(requestingUserId) === String(targetUserId)) {
        throw new AppError_1.default(http_status_1.default.BAD_REQUEST, 'You cannot change the status of your own admin account.');
    }
    const updated = yield user_model_1.User.findOneAndUpdate({ _id: targetUserId, isDeleted: false }, { status }, { new: true }).select('name email role status phone location authProvider avatarUrl createdAt');
    if (!updated) {
        throw new AppError_1.default(http_status_1.default.NOT_FOUND, 'User not found!');
    }
    return updated;
});
const deleteUser = (targetUserId, requestingUserId) => __awaiter(void 0, void 0, void 0, function* () {
    if (requestingUserId && String(requestingUserId) === String(targetUserId)) {
        throw new AppError_1.default(http_status_1.default.BAD_REQUEST, 'You cannot delete your own admin account.');
    }
    const deleted = yield user_model_1.User.findOneAndUpdate({ _id: targetUserId, isDeleted: false }, { isDeleted: true }, { new: true });
    if (!deleted) {
        throw new AppError_1.default(http_status_1.default.NOT_FOUND, 'User not found!');
    }
    return deleted;
});
const deleteVisualization = (visualizationId) => __awaiter(void 0, void 0, void 0, function* () {
    const deleted = yield visualizer_model_1.Visualization.findByIdAndDelete(visualizationId);
    if (!deleted) {
        throw new AppError_1.default(http_status_1.default.NOT_FOUND, 'Visualization record not found!');
    }
    return deleted;
});
exports.DashboardService = {
    getDashboardOverviewStats,
    getAllUsersWithStats,
    getAllVisualizations,
    updateUserStatus,
    deleteUser,
    deleteVisualization,
};
