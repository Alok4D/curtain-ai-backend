import { z } from 'zod';

const loginValidationSchema = z.object({
  body: z.object({
    email: z.string().email().optional(),
    id: z.string().optional(),
    password: z.string({ message: 'Password is required' }),
  }),
});

const googleLoginValidationSchema = z.object({
  body: z.object({
    idToken: z.string({ message: 'Firebase ID token is required' }).min(1),
  }),
});

const changePasswordValidationSchema = z.object({
  body: z.object({
    oldPassword: z.string({
      message: 'Old password is required',
    }),
    newPassword: z.string({ message: 'New password is required' }).min(6),
  }),
});

const refreshTokenValidationSchema = z.object({
  cookies: z.object({
    refreshToken: z.string({
      message: 'Refresh token is required!',
    }),
  }).optional(),
});

const forgotPasswordValidationSchema = z.object({
  body: z.object({
    email: z.string({ message: 'Valid email is required' }).email(),
  }),
});

const verifyOtpValidationSchema = z.object({
  body: z.object({
    email: z.string({ message: 'Valid email is required' }).email(),
    otp: z
      .string({ message: 'Verification code is required' })
      .regex(/^\d{6}$/, 'Verification code must be 6 digits'),
  }),
});

const resetPasswordValidationSchema = z.object({
  body: z.object({
    password: z
      .string({ message: 'Password is required' })
      .min(6, 'Password must be at least 6 characters'),
    token: z.string().optional(),
  }),
});

export const AuthValidation = {
  loginValidationSchema,
  googleLoginValidationSchema,
  changePasswordValidationSchema,
  refreshTokenValidationSchema,
  forgotPasswordValidationSchema,
  verifyOtpValidationSchema,
  resetPasswordValidationSchema,
};
