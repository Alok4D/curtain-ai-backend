import express from 'express';
import auth from '../../middlwares/auth';
import validateRequest from '../../middlwares/validateRequest';
import { USER_ROLE } from '../user/user.constant';
import { VisualizerController } from './visualizer.controller';
import { VisualizerValidation } from './visualizer.validation';

const router = express.Router();

router.post(
  '/generate',
  auth(USER_ROLE.admin, USER_ROLE.user),
  validateRequest(VisualizerValidation.generateVisualizationValidationSchema),
  VisualizerController.generateImage,
);

router.get(
  '/my-quota',
  auth(USER_ROLE.admin, USER_ROLE.user),
  VisualizerController.getMyQuota,
);

router.get('/recent', VisualizerController.getRecentVisualizations);

export const VisualizerRoutes = router;

