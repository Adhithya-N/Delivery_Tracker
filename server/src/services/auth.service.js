import prisma from '../config/db.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signToken } from '../utils/jwt.js';
import { ValidationError, ConflictError, UnauthorizedError } from '../utils/errors.js';

// Basic standard email format validation regex
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Register a new user account.
 * Public registration creates OPERATIONS accounts only.
 *
 * @param {Object} payload
 * @param {string} payload.name - User's full name
 * @param {string} payload.email - User's email address
 * @param {string} payload.password - Plain-text password (min 8 chars)
 * @returns {Promise<{ id: string, name: string, email: string, role: string, isActive: boolean, createdAt: Date, updatedAt: Date }>}
 */
export async function registerUser({ name, email, password }) {
  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    throw new ValidationError("Field 'name' is required.");
  }

  const trimmedName = name.trim();
  if (trimmedName.length > 100) {
    throw new ValidationError("Field 'name' cannot exceed 100 characters.");
  }

  if (!email || typeof email !== 'string' || email.trim().length === 0) {
    throw new ValidationError("Field 'email' is required.");
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new ValidationError("Field 'email' must be a valid email address.");
  }

  if (!password || typeof password !== 'string') {
    throw new ValidationError("Field 'password' is required.");
  }

  if (password.length < 8) {
    throw new ValidationError("Field 'password' must be at least 8 characters in length.");
  }

  if (password.length > 128) {
    throw new ValidationError("Field 'password' cannot exceed 128 characters.");
  }

  // Check for existing account
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (existingUser) {
    throw new ConflictError(`An account with email '${normalizedEmail}' already exists.`);
  }

  const passwordHash = await hashPassword(password);

  // Enforce OPERATIONS role for public registrations (no self-elevation to ADMIN)
  const newUser = await prisma.user.create({
    data: {
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
      role: 'OPERATIONS',
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return newUser;
}

/**
 * Authenticate user credentials and issue a signed JWT.
 *
 * @param {Object} credentials
 * @param {string} credentials.email - Account email
 * @param {string} credentials.password - Plain-text password
 * @returns {Promise<{ token: string, user: Object }>}
 */
export async function loginUser({ email, password }) {
  if (!email || typeof email !== 'string' || email.trim().length === 0) {
    throw new ValidationError("Field 'email' is required.");
  }

  if (!password || typeof password !== 'string' || password.length === 0) {
    throw new ValidationError("Field 'password' is required.");
  }

  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  // Generic rejection message to prevent user enumeration
  if (!user) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  const isPasswordValid = await verifyPassword(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Account is inactive. Please contact an administrator.');
  }

  // Issue JWT access token
  const token = signToken({
    userId: user.id,
    role: user.role,
    email: user.email,
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
  };
}

/**
 * Retrieve database-backed profile for an authenticated user.
 *
 * @param {string} userId - User CUID
 * @returns {Promise<Object>}
 */
export async function getCurrentUser(userId) {
  if (!userId || typeof userId !== 'string') {
    throw new UnauthorizedError('Invalid user authentication token.');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedError('User account not found or is inactive.');
  }

  return user;
}
