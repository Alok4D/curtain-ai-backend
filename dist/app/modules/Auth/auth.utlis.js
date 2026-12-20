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
exports.verifyFirebaseIdToken = exports.createToken = void 0;
const https_1 = __importDefault(require("https"));
const http_status_1 = __importDefault(require("http-status"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const config_1 = __importDefault(require("../../config"));
const AppError_1 = __importDefault(require("../../errors/AppError"));
const createToken = (jwtPayload, secret, expiresIn) => {
    return jsonwebtoken_1.default.sign(jwtPayload, secret, {
        expiresIn,
    });
};
exports.createToken = createToken;
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedCerts = {};
let certsExpiresAt = 0;
const fetchGooglePublicCerts = () => {
    return new Promise((resolve, reject) => {
        https_1.default
            .get(GOOGLE_CERTS_URL, (res) => {
            if (res.statusCode && res.statusCode >= 400) {
                res.resume();
                reject(new Error(`Failed to fetch Google certs: HTTP ${res.statusCode}`));
                return;
            }
            let data = '';
            res.on('data', (chunk) => {
                data += chunk;
            });
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    const cacheControl = res.headers['cache-control'] || '';
                    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
                    const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
                    cachedCerts = parsed;
                    certsExpiresAt = Date.now() + maxAgeSeconds * 1000;
                    resolve(parsed);
                }
                catch (err) {
                    reject(err);
                }
            });
        })
            .on('error', reject);
    });
};
const getGooglePublicCert = (kid) => __awaiter(void 0, void 0, void 0, function* () {
    if (Date.now() >= certsExpiresAt || !cachedCerts[kid]) {
        yield fetchGooglePublicCerts();
    }
    return cachedCerts[kid];
});
const verifyFirebaseIdToken = (idToken) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const decodedComplete = jsonwebtoken_1.default.decode(idToken, { complete: true });
    if (!decodedComplete ||
        typeof decodedComplete === 'string' ||
        !((_a = decodedComplete.header) === null || _a === void 0 ? void 0 : _a.kid) ||
        decodedComplete.header.alg !== 'RS256') {
        throw new AppError_1.default(http_status_1.default.UNAUTHORIZED, 'Invalid Google sign-in token.');
    }
    const cert = yield getGooglePublicCert(decodedComplete.header.kid);
    if (!cert) {
        throw new AppError_1.default(http_status_1.default.UNAUTHORIZED, 'Unable to verify Google sign-in certificate.');
    }
    const projectId = config_1.default.firebase_project_id;
    let verified;
    try {
        verified = jsonwebtoken_1.default.verify(idToken, cert, {
            algorithms: ['RS256'],
            audience: projectId,
            issuer: `https://securetoken.google.com/${projectId}`,
        });
    }
    catch (_b) {
        throw new AppError_1.default(http_status_1.default.UNAUTHORIZED, 'Google sign-in token has expired or is invalid. Please try again.');
    }
    const uid = typeof verified.sub === 'string' ? verified.sub.trim() : '';
    const email = typeof verified.email === 'string' ? verified.email.trim().toLowerCase() : '';
    if (!uid || !email) {
        throw new AppError_1.default(http_status_1.default.UNAUTHORIZED, 'Google account email could not be verified.');
    }
    return {
        uid,
        email,
        name: typeof verified.name === 'string' ? verified.name.trim() : '',
        picture: typeof verified.picture === 'string' ? verified.picture : undefined,
        emailVerified: Boolean(verified.email_verified),
    };
});
exports.verifyFirebaseIdToken = verifyFirebaseIdToken;
