import https from 'https';
import httpStatus from 'http-status';
import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import config from '../../config';
import AppError from '../../errors/AppError';

export const createToken = (
  jwtPayload: Record<string, unknown>,
  secret: string,
  expiresIn: string,
) => {
  return jwt.sign(jwtPayload, secret, {
    expiresIn,
  } as SignOptions);
};

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

const fetchGooglePublicCerts = (): Promise<Record<string, string>> => {
  return new Promise((resolve, reject) => {
    https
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
            const parsed = JSON.parse(data) as Record<string, string>;
            const cacheControl = res.headers['cache-control'] || '';
            const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
            const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
            cachedCerts = parsed;
            certsExpiresAt = Date.now() + maxAgeSeconds * 1000;
            resolve(parsed);
          } catch (err) {
            reject(err);
          }
        });
      })
      .on('error', reject);
  });
};

const getGooglePublicCert = async (kid: string): Promise<string | undefined> => {
  if (Date.now() >= certsExpiresAt || !cachedCerts[kid]) {
    await fetchGooglePublicCerts();
  }
  return cachedCerts[kid];
};

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name: string;
  picture?: string;
  emailVerified: boolean;
}

export const verifyFirebaseIdToken = async (
  idToken: string,
): Promise<VerifiedFirebaseUser> => {
  const decodedComplete = jwt.decode(idToken, { complete: true });

  if (
    !decodedComplete ||
    typeof decodedComplete === 'string' ||
    !decodedComplete.header?.kid ||
    decodedComplete.header.alg !== 'RS256'
  ) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid Google sign-in token.');
  }

  const cert = await getGooglePublicCert(decodedComplete.header.kid);
  if (!cert) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'Unable to verify Google sign-in certificate.',
    );
  }

  const projectId = config.firebase_project_id;

  let verified: JwtPayload;
  try {
    verified = jwt.verify(idToken, cert, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
    }) as JwtPayload;
  } catch {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'Google sign-in token has expired or is invalid. Please try again.',
    );
  }

  const uid = typeof verified.sub === 'string' ? verified.sub.trim() : '';
  const email =
    typeof verified.email === 'string' ? verified.email.trim().toLowerCase() : '';

  if (!uid || !email) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'Google account email could not be verified.',
    );
  }

  return {
    uid,
    email,
    name: typeof verified.name === 'string' ? verified.name.trim() : '',
    picture: typeof verified.picture === 'string' ? verified.picture : undefined,
    emailVerified: Boolean(verified.email_verified),
  };
};
