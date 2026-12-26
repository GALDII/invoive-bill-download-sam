import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { prisma } from './db.mjs';
import { HttpError } from './errors.mjs';

const scryptAsync = promisify(scrypt);
const COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const COOKIE = 'invoice_session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

export const hashPassword = async (password) => {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 32, COST);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
};

export const verifyPassword = async (password, stored) => {
  const [salt, key] = stored.split(':').map(part => Buffer.from(part, 'hex'));
  return timingSafeEqual(await scryptAsync(password, salt, 32, COST), key);
};

// Checked when the email is unknown, so response time doesn't reveal who has an account
const dummyHash = await hashPassword(randomBytes(16).toString('hex'));

export const checkLogin = async (email, password) => {
  const user = await prisma.user.findUnique({ where: { email } });
  const matches = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  if (!user || !matches) throw new HttpError(401, 'Email or password is incorrect');
  return user;
};

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

const readToken = (req) => {
  const pair = (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1);
};

export const startSession = async (res, userId) => {
  const token = randomBytes(32).toString('hex');
  await prisma.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
  await prisma.session.create({
    data: { id: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_MS) },
  });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
};

export const endSession = async (req, res) => {
  const token = readToken(req);
  if (token) await prisma.session.deleteMany({ where: { id: hashToken(token) } });
  res.clearCookie(COOKIE, cookieOptions);
};

export const requireUser = async (req, res, next) => {
  const token = readToken(req);
  const findSession = () => prisma.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { select: { id: true, email: true } } },
  });
  // P1017: the database dropped the connection. This is a request's first query and only reads, so it can be repeated.
  const session = token && await findSession().catch((error) => {
    if (error.code === 'P1017') return findSession();
    throw error;
  });
  if (!session || session.expiresAt < new Date()) throw new HttpError(401, 'Please log in');
  req.user = session.user;
  next();
};
