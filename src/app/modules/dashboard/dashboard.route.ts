import express from 'express';
import auth from '../../middlwares/auth';
import { DashboardController } from './dashboard.controller';

const router = express.Router();

router.get('/stats', auth('admin'), DashboardController.getOverviewStats);
router.get('/users', auth('admin'), DashboardController.getAllUsers);
router.patch(
  '/users/:id/status',
  auth('admin'),
  DashboardController.updateUserStatus,
);
router.delete(
  '/users/:id',
  auth('admin'),
  DashboardController.deleteUser,
);
router.get(
  '/visualizations',
  auth('admin'),
  DashboardController.getAllVisualizations,
);
router.delete(
  '/visualizations/:id',
  auth('admin'),
  DashboardController.deleteVisualization,
);

export const DashboardRoutes = router;
