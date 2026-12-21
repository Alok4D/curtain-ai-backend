import { Model } from 'mongoose';
import { USER_ROLE } from './user.constant';

export interface TUser {
  _id?: string;
  name: string;
  email: string;
  password?: string;
  authProvider?: 'local' | 'google';
  firebaseUid?: string;
  role: 'admin' | 'user';
  phone?: string;
  avatarUrl?: string;
  location?: string;
  bio?: string;
  status: 'active' | 'blocked';
  isDeleted: boolean;
  passwordChangedAt?: Date;
  resetOtp?: string;
  resetOtpExpires?: Date;
  resetOtpAttempts?: number;
}

export interface UserModel extends Model<TUser> {
  isUserExistsByEmail(email: string): Promise<TUser | null>;
  isPasswordMatched(
    plainTextPassword: string,
    hashedPassword: string,
  ): Promise<boolean>;
  isJWTIssuedBeforePasswordChanged(
    passwordChangedTimestamp: Date,
    jwtIssuedTimestamp: number,
  ): boolean;
}

export type TUserRole = keyof typeof USER_ROLE;
