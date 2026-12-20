"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DashboardRoutes = void 0;
const express_1 = __importDefault(require("express"));
const auth_1 = __importDefault(require("../../middlwares/auth"));
const dashboard_controller_1 = require("./dashboard.controller");
const router = express_1.default.Router();
router.get('/stats', (0, auth_1.default)('admin'), dashboard_controller_1.DashboardController.getOverviewStats);
router.get('/users', (0, auth_1.default)('admin'), dashboard_controller_1.DashboardController.getAllUsers);
router.patch('/users/:id/status', (0, auth_1.default)('admin'), dashboard_controller_1.DashboardController.updateUserStatus);
router.delete('/users/:id', (0, auth_1.default)('admin'), dashboard_controller_1.DashboardController.deleteUser);
router.get('/visualizations', (0, auth_1.default)('admin'), dashboard_controller_1.DashboardController.getAllVisualizations);
router.delete('/visualizations/:id', (0, auth_1.default)('admin'), dashboard_controller_1.DashboardController.deleteVisualization);
exports.DashboardRoutes = router;
