import httpStatus from 'http-status';
import catchAsync from '../../utlis/catchAsync';
import sendResponse from '../../utlis/sendResponse';
import { DashboardService } from './dashboard.service';

const getOverviewStats = catchAsync(async (req, res) => {
  const result = await DashboardService.getDashboardOverviewStats();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Dashboard overview stats retrieved successfully!',
    data: result,
  });
});

const getAllUsers = catchAsync(async (req, res) => {
  const result = await DashboardService.getAllUsersWithStats(req.query);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Users retrieved successfully!',
    data: result,
  });
});

const getAllVisualizations = catchAsync(async (req, res) => {
  const result = await DashboardService.getAllVisualizations(req.query);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User generated visualizations retrieved successfully!',
    data: result,
  });
});

const updateUserStatus = catchAsync(async (req, res) => {
  const result = await DashboardService.updateUserStatus(
    req.params.id as string,
    req.body.status,
    req.user?._id,
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: `User status updated to ${req.body.status}!`,
    data: result,
  });
});

const deleteUser = catchAsync(async (req, res) => {
  const result = await DashboardService.deleteUser(
    req.params.id as string,
    req.user?._id,
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User deleted successfully!',
    data: result,
  });
});

const deleteVisualization = catchAsync(async (req, res) => {
  const result = await DashboardService.deleteVisualization(
    req.params.id as string,
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Visualization deleted successfully!',
    data: result,
  });
});

export const DashboardController = {
  getOverviewStats,
  getAllUsers,
  getAllVisualizations,
  updateUserStatus,
  deleteUser,
  deleteVisualization,
};
