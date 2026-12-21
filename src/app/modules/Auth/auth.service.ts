import bcrypt from 'bcrypt';
import crypto from 'crypto';
import httpStatus from 'http-status';
import jwt, { JwtPayload } from 'jsonwebtoken';
import config from '../../config';
import AppError from '../../errors/AppError';
import { sendEmail } from '../../utlis/sendEmail';
import { TUser } from '../user/user.interface';
import { User } from '../user/user.model';
import { TLoginUser } from './auth.interface';
import { createToken, verifyFirebaseIdToken } from './auth.utlis';

const buildAuthSession = (user: TUser) => {
  const jwtPayload = {
    userEmail: user.email,
    role: user.role,
    name: user.name,
  };

  const accessToken = createToken(
    jwtPayload,
    config.jwt_access_secret as string,
    config.jwt_access_expires_in as string,
  );

  const refreshToken = createToken(
    jwtPayload,
    config.jwt_refresh_secret as string,
    config.jwt_refresh_expires_in as string,
  );

  return {
    accessToken,
    refreshToken,
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
    },
  };
};

const loginUser = async (payload: TLoginUser) => {
  const email = (payload.email || payload.id || '').trim().toLowerCase();

  const user = await User.isUserExistsByEmail(email);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User with this email does not exist!');
  }

  if (user.isDeleted) {
    throw new AppError(httpStatus.FORBIDDEN, 'This account has been deleted!');
  }

  if (user.status === 'blocked') {
    throw new AppError(httpStatus.FORBIDDEN, 'This account is blocked!');
  }

  if (!user.password) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'This account uses Google Sign-In. Please continue with Google or reset your password.',
    );
  }

  const isPasswordMatch = await User.isPasswordMatched(
    payload.password,
    user.password,
  );

  if (!isPasswordMatch) {
    throw new AppError(httpStatus.FORBIDDEN, 'Incorrect password!');
  }

  return buildAuthSession(user);
};

const googleLogin = async (payload: { idToken: string }) => {
  const firebaseUser = await verifyFirebaseIdToken(payload.idToken);

  let user = await User.findOne({ email: firebaseUser.email });

  if (user) {
    if (user.isDeleted) {
      throw new AppError(httpStatus.FORBIDDEN, 'This account has been deleted!');
    }

    if (user.status === 'blocked') {
      throw new AppError(httpStatus.FORBIDDEN, 'This account is blocked!');
    }

    let shouldSave = false;
    if (!user.firebaseUid) {
      user.firebaseUid = firebaseUser.uid;
      shouldSave = true;
    }
    if (
      firebaseUser.picture &&
      (!user.avatarUrl || user.avatarUrl.includes('images.unsplash.com'))
    ) {
      user.avatarUrl = firebaseUser.picture;
      shouldSave = true;
    }
    if (!user.name && firebaseUser.name) {
      user.name = firebaseUser.name;
      shouldSave = true;
    }
    if (shouldSave) {
      await user.save();
    }
  } else {
    user = await User.create({
      name: firebaseUser.name || firebaseUser.email.split('@')[0],
      email: firebaseUser.email,
      authProvider: 'google',
      firebaseUid: firebaseUser.uid,
      ...(firebaseUser.picture ? { avatarUrl: firebaseUser.picture } : {}),
      role: 'user',
      status: 'active',
    });
  }

  return buildAuthSession(user);
};

const changePassword = async (
  userData: JwtPayload,
  payload: { oldPassword: string; newPassword: string },
) => {
  const email = userData.userEmail || userData.email;
  const user = await User.isUserExistsByEmail(email);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  if (user.isDeleted) {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is deleted!');
  }

  if (user.status === 'blocked') {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is blocked!');
  }

  if (!user.password) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'This account uses Google Sign-In. Use Forgot Password to set a local password first.',
    );
  }

  const isMatch = await User.isPasswordMatched(payload.oldPassword, user.password);
  if (!isMatch) {
    throw new AppError(httpStatus.FORBIDDEN, 'Current password is incorrect!');
  }

  const newHashedPassword = await bcrypt.hash(
    payload.newPassword,
    Number(config.bcrypt_salt_rounds),
  );

  await User.findOneAndUpdate(
    { email },
    {
      password: newHashedPassword,
      passwordChangedAt: new Date(),
    },
  );

  return null;
};

const refreshToken = async (token: string) => {
  if (!token) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Refresh token is missing!');
  }

  const decoded = jwt.verify(
    token,
    config.jwt_refresh_secret as string,
  ) as JwtPayload;

  const email = decoded.userEmail || decoded.email;
  const user = await User.isUserExistsByEmail(email);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  if (user.isDeleted) {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is deleted!');
  }

  if (user.status === 'blocked') {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is blocked!');
  }

  if (
    user.passwordChangedAt &&
    User.isJWTIssuedBeforePasswordChanged(user.passwordChangedAt, decoded.iat as number)
  ) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Session expired. Please log in again.');
  }

  const jwtPayload = {
    userEmail: user.email,
    role: user.role,
    name: user.name,
  };

  const accessToken = createToken(
    jwtPayload,
    config.jwt_access_secret as string,
    config.jwt_access_expires_in as string,
  );

  return {
    accessToken,
  };
};

const forgotPassword = async (email: string) => {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.isUserExistsByEmail(normalizedEmail);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'Wrong email address');
  }

  if (user.isDeleted) {
    throw new AppError(httpStatus.FORBIDDEN, 'This account is deleted!');
  }

  if (user.status === 'blocked') {
    throw new AppError(httpStatus.FORBIDDEN, 'This account is blocked!');
  }

  // Generate 6-digit numeric OTP and store SHA-256 hash
  const otp = crypto.randomInt(100000, 1000000).toString();
  const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');
  const otpExpires = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes validity

  await User.findOneAndUpdate(
    { email: normalizedEmail, isDeleted: false },
    {
      resetOtp: hashedOtp,
      resetOtpExpires: otpExpires,
      resetOtpAttempts: 0,
    },
  );

  const safeName = (user.name || 'there')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const digitCells = otp
    .split('')
    .map(
      (digit) => `
        <td align="center" style="padding:0 4px;">
          <div style="width:44px;height:52px;line-height:52px;border-radius:10px;border:1.5px solid #6C8CFF;background-color:#FFFFFF;color:#1F2937;font-size:24px;font-weight:700;font-family:'Segoe UI',Arial,sans-serif;text-align:center;">
            ${digit}
          </div>
        </td>`,
    )
    .join('');

  const currentYear = new Date().getFullYear();

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Curtain AI - Password Reset Code</title>
      </head>
      <body style="margin:0;padding:0;background-color:#F4F5FB;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4F5FB;padding:32px 16px;">
          <tr>
            <td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5E7EB;">
                <!-- Branded Header -->
                <tr>
                  <td align="center" style="background:linear-gradient(108.36deg,#6C8CFF 12%,#CE6FFF 92%);padding:30px 24px;">
                    <h1 style="margin:0;color:#FFFFFF;font-size:26px;font-weight:700;letter-spacing:-0.4px;line-height:1.2;">
                      Curtain AI
                    </h1>
                    <p style="margin:8px 0 0 0;color:rgba(255,255,255,0.92);font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;">
                      Password Reset Verification
                    </p>
                  </td>
                </tr>

                <!-- Main Body -->
                <tr>
                  <td style="padding:32px 28px 26px 28px;color:#1F2937;">
                    <p style="margin:0 0 12px 0;font-size:17px;font-weight:700;color:#1F2937;">
                      Hello ${safeName},
                    </p>
                    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#4B5563;">
                      We received a request to reset the password for your Curtain AI account
                      (<span style="color:#1F2937;font-weight:600;">${user.email}</span>).
                      Enter the 6-digit verification code below to continue:
                    </p>

                    <!-- Highlighted OTP Box Card -->
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F7F8FF;border:1px solid #E2E6FF;border-radius:14px;">
                      <tr>
                        <td align="center" style="padding:22px 16px;">
                          <p style="margin:0 0 14px 0;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#6C8CFF;">
                            Your 6-Digit Verification Code
                          </p>
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;">
                            <tr>
                              ${digitCells}
                            </tr>
                          </table>
                          <p style="margin:14px 0 0 0;font-size:12px;color:#6B7280;">
                            Valid for <strong style="color:#1F2937;">5 minutes</strong> &bull; Single-use code
                          </p>
                        </td>
                      </tr>
                    </table>

                    <!-- Security Notice -->
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;border-top:1px solid #ECEEF5;">
                      <tr>
                        <td style="padding-top:18px;">
                          <p style="margin:0;font-size:12px;line-height:1.6;color:#6B7280;">
                            If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Footer -->
                <tr>
                  <td align="center" style="background-color:#FAFAFC;padding:16px 24px;border-top:1px solid #ECEEF5;">
                    <p style="margin:0;font-size:12px;color:#9CA3AF;">
                      &copy; ${currentYear} Curtain AI &bull; Dhaka, Bangladesh
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  let emailSent = true;
  try {
    await sendEmail(
      user.email,
      htmlContent,
      'Curtain AI - Your 6-Digit Password Reset Code',
      `Your Curtain AI 6-digit password reset verification code is: ${otp}. It expires in 5 minutes.`,
    );
  } catch (emailErr) {
    emailSent = false;
    console.error('Email sending failed (check Gmail App Password credentials):', emailErr);
    if (config.NODE_ENV === 'production') {
      throw new AppError(
        httpStatus.INTERNAL_SERVER_ERROR,
        'Unable to send verification email right now. Please try again later.',
      );
    }
  }

  return config.NODE_ENV === 'production'
    ? { emailSent }
    : { emailSent, ...(!emailSent ? { devOtp: otp } : {}) };
};

const verifyOtp = async (payload: { email: string; otp: string }) => {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail, isDeleted: false }).select(
    '+resetOtp +resetOtpExpires +resetOtpAttempts',
  );

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User with this email was not found!');
  }

  if (user.status === 'blocked') {
    throw new AppError(httpStatus.FORBIDDEN, 'This account is blocked!');
  }

  if (!user.resetOtp || !user.resetOtpExpires) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'No active verification code found. Please request a new OTP.',
    );
  }

  if (user.resetOtpExpires.getTime() < Date.now()) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Verification code has expired. Please request a new OTP.',
    );
  }

  if ((user.resetOtpAttempts || 0) >= 5) {
    await User.findOneAndUpdate(
      { email: normalizedEmail, isDeleted: false },
      { resetOtp: '', resetOtpExpires: null, resetOtpAttempts: 0 },
    );
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      'Too many failed attempts. Please request a new OTP.',
    );
  }

  const hashedProvidedOtp = crypto
    .createHash('sha256')
    .update(payload.otp.trim())
    .digest('hex');

  if (hashedProvidedOtp !== user.resetOtp) {
    await User.findOneAndUpdate(
      { email: normalizedEmail, isDeleted: false },
      { $inc: { resetOtpAttempts: 1 } },
    );
    throw new AppError(httpStatus.BAD_REQUEST, 'Wrong verification code');
  }

  // Clear OTP once verified and issue short-lived reset token
  await User.findOneAndUpdate(
    { email: normalizedEmail, isDeleted: false },
    { resetOtp: '', resetOtpExpires: null, resetOtpAttempts: 0 },
  );

  const resetToken = jwt.sign(
    { userEmail: user.email, role: user.role, purpose: 'password-reset' },
    config.jwt_access_secret as string,
    { expiresIn: '10m' },
  );

  return { resetToken };
};

const resetPassword = async (payload: { token: string; password: string }) => {
  const { token, password } = payload;

  if (!token) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Reset token is missing or expired!');
  }

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(
      token,
      config.jwt_access_secret as string,
    ) as JwtPayload;
  } catch {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Reset token is invalid or has expired. Please request a new link.');
  }

  const email = decoded.userEmail || decoded.email;
  const user = await User.isUserExistsByEmail(email);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  if (user.isDeleted) {
    throw new AppError(httpStatus.FORBIDDEN, 'This account has been deleted!');
  }

  if (user.status === 'blocked') {
    throw new AppError(httpStatus.FORBIDDEN, 'This account is blocked!');
  }

  const newHashedPassword = await bcrypt.hash(
    password,
    Number(config.bcrypt_salt_rounds),
  );

  await User.findOneAndUpdate(
    { email },
    {
      password: newHashedPassword,
      passwordChangedAt: new Date(),
    },
  );

  return null;
};

export const AuthServices = {
  loginUser,
  googleLogin,
  changePassword,
  refreshToken,
  forgotPassword,
  verifyOtp,
  resetPassword,
};
