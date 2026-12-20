import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import { TUser } from './user.interface';
import { User } from './user.model';
import { uploadToCloudinary } from '../../utlis/cloudinary';

const createUserIntoDB = async (payload: Partial<TUser>) => {
  const normalizedEmail = (payload.email || '').trim().toLowerCase();
  const isExisting = await User.isUserExistsByEmail(normalizedEmail);
  if (isExisting) {
    throw new AppError(httpStatus.CONFLICT, 'User with this email already exists!');
  }

  const result = await User.create({
    ...payload,
    email: normalizedEmail,
    authProvider: 'local',
  });
  return result;
};

const getMeFromDB = async (email: string) => {
  const result = await User.findOne({ email, isDeleted: false });
  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }
  return result;
};

const updateProfileInDB = async (email: string, payload: Partial<TUser>) => {
  const user = await User.findOne({ email, isDeleted: false });
  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  // Prevent email or role escalation via general update
  delete payload.email;
  delete payload.role;

  // Handle avatar upload to Cloudinary if provided as data URL
  if (payload.avatarUrl && payload.avatarUrl.startsWith('data:image')) {
    try {
      const uploadRes = await uploadToCloudinary(payload.avatarUrl, 'avatars');
      payload.avatarUrl = uploadRes.secure_url;
    } catch (uploadErr) {
      console.warn('Avatar upload to Cloudinary failed, saving raw URL:', uploadErr);
    }
  }

  const result = await User.findOneAndUpdate({ email }, payload, {
    new: true,
    runValidators: true,
  });

  return result;
};

export const UserService = {
  createUserIntoDB,
  getMeFromDB,
  updateProfileInDB,
};
