"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthValidation = void 0;
const zod_1 = require("zod");
const loginValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string().email().optional(),
        id: zod_1.z.string().optional(),
        password: zod_1.z.string({ message: 'Password is required' }),
    }),
});
const googleLoginValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        idToken: zod_1.z.string({ message: 'Firebase ID token is required' }).min(1),
    }),
});
const changePasswordValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        oldPassword: zod_1.z.string({
            message: 'Old password is required',
        }),
        newPassword: zod_1.z.string({ message: 'New password is required' }).min(6),
    }),
});
const refreshTokenValidationSchema = zod_1.z.object({
    cookies: zod_1.z.object({
        refreshToken: zod_1.z.string({
            message: 'Refresh token is required!',
        }),
    }).optional(),
});
const forgotPasswordValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string({ message: 'Valid email is required' }).email(),
    }),
});
const verifyOtpValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        email: zod_1.z.string({ message: 'Valid email is required' }).email(),
        otp: zod_1.z
            .string({ message: 'Verification code is required' })
            .regex(/^\d{6}$/, 'Verification code must be 6 digits'),
    }),
});
const resetPasswordValidationSchema = zod_1.z.object({
    body: zod_1.z.object({
        password: zod_1.z
            .string({ message: 'Password is required' })
            .min(6, 'Password must be at least 6 characters'),
        token: zod_1.z.string().optional(),
    }),
});
exports.AuthValidation = {
    loginValidationSchema,
    googleLoginValidationSchema,
    changePasswordValidationSchema,
    refreshTokenValidationSchema,
    forgotPasswordValidationSchema,
    verifyOtpValidationSchema,
    resetPasswordValidationSchema,
};
