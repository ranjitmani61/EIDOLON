/**
 * User GraphQL Resolvers
 * Resolvers for user management, authentication, and profiles
 */

const { GraphQLError } = require('graphql');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Simulated data stores (in production, use actual database)
const users = new Map();
const sessions = new Map();

// JWT secret (in production, use environment variable)
const JWT_SECRET = process.env.JWT_SECRET || 'eidolon-secret-key-change-in-production';

// ===== QUERY RESOLVERS =====

const Query = {
  /**
   * Get current authenticated user
   */
  me: async (_, __, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const user = users.get(context.user.id);
    if (!user) {
      throw new GraphQLError('User not found', {
        extensions: { code: 'NOT_FOUND' }
      });
    }

    return user;
  },

  /**
   * Get user by ID
   */
  user: async (_, { id }, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const user = users.get(id);
    if (!user) {
      throw new GraphQLError('User not found', {
        extensions: { code: 'NOT_FOUND' }
      });
    }

    // Only return public data unless it's the user themselves or admin
    if (context.user.id !== id && !context.user.isAdmin) {
      return {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        bio: user.bio
      };
    }

    return user;
  },

  /**
   * Get user profile
   */
  userProfile: async (_, { userId }, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const user = users.get(userId);
    if (!user) {
      throw new GraphQLError('User not found', {
        extensions: { code: 'NOT_FOUND' }
      });
    }

    // Authorization check
    if (context.user.id !== userId && !context.user.isAdmin) {
      throw new GraphQLError('Not authorized', {
        extensions: { code: 'FORBIDDEN' }
      });
    }

    return user.profile || {
      userId,
      preferences: {},
      settings: {},
      timezone: 'UTC',
      language: 'en'
    };
  },

  /**
   * Search users
   */
  users: async (_, { query, limit = 50 }, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const allUsers = Array.from(users.values())
      .filter(u => u.isActive)
      .filter(u => {
        if (!query) return true;
        const lowerQuery = query.toLowerCase();
        return (
          u.username.toLowerCase().includes(lowerQuery) ||
          u.email.toLowerCase().includes(lowerQuery) ||
          (u.fullName && u.fullName.toLowerCase().includes(lowerQuery))
        );
      })
      .slice(0, limit);

    return allUsers.map(u => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      bio: u.bio
    }));
  }
};

// ===== MUTATION RESOLVERS =====

const Mutation = {
  /**
   * Register new user
   */
  register: async (_, { input }) => {
    const { username, email, password, fullName } = input;

    // Validate input
    if (password.length < 8) {
      throw new GraphQLError('Password must be at least 8 characters', {
        extensions: { code: 'BAD_USER_INPUT' }
      });
    }

    // Check if user exists
    const existingUser = Array.from(users.values()).find(
      u => u.email === email || u.username === username
    );

    if (existingUser) {
      throw new GraphQLError('User already exists', {
        extensions: { code: 'BAD_USER_INPUT' }
      });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const user = {
      id: `user-${Date.now()}`,
      username,
      email,
      passwordHash,
      fullName: fullName || username,
      avatarUrl: null,
      bio: null,
      isActive: true,
      isVerified: false,
      isAdmin: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
      profile: {
        preferences: {},
        settings: {},
        timezone: 'UTC',
        language: 'en'
      }
    };

    users.set(user.id, user);

    // Generate token
    const token = jwt.sign(
      { id: user.id, username: user.username, isAdmin: user.isAdmin },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName
      }
    };
  },

  /**
   * Login user
   */
  login: async (_, { email, password }) => {
    // Find user
    const user = Array.from(users.values()).find(u => u.email === email);

    if (!user) {
      throw new GraphQLError('Invalid credentials', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    if (!user.isActive) {
      throw new GraphQLError('Account is deactivated', {
        extensions: { code: 'FORBIDDEN' }
      });
    }

    // Verify password
    const valid = await bcrypt.compare(password, user.passwordHash);

    if (!valid) {
      throw new GraphQLError('Invalid credentials', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    // Update last login
    user.lastLoginAt = new Date().toISOString();
    users.set(user.id, user);

    // Generate token
    const token = jwt.sign(
      { id: user.id, username: user.username, isAdmin: user.isAdmin },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName
      }
    };
  },

  /**
   * Update user profile
   */
  updateProfile: async (_, { input }, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const user = users.get(context.user.id);
    if (!user) {
      throw new GraphQLError('User not found', {
        extensions: { code: 'NOT_FOUND' }
      });
    }

    // Update fields
    if (input.fullName !== undefined) user.fullName = input.fullName;
    if (input.bio !== undefined) user.bio = input.bio;
    if (input.avatarUrl !== undefined) user.avatarUrl = input.avatarUrl;

    users.set(user.id, user);

    return user;
  },

  /**
   * Update user preferences
   */
  updatePreferences: async (_, { preferences }, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const user = users.get(context.user.id);
    if (!user) {
      throw new GraphQLError('User not found', {
        extensions: { code: 'NOT_FOUND' }
      });
    }

    // Update preferences
    user.profile.preferences = {
      ...user.profile.preferences,
      ...preferences
    };

    users.set(user.id, user);

    return user.profile;
  },

  /**
   * Change password
   */
  changePassword: async (_, { currentPassword, newPassword }, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const user = users.get(context.user.id);
    if (!user) {
      throw new GraphQLError('User not found', {
        extensions: { code: 'NOT_FOUND' }
      });
    }

    // Verify current password
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw new GraphQLError('Current password is incorrect', {
        extensions: { code: 'BAD_USER_INPUT' }
      });
    }

    // Validate new password
    if (newPassword.length < 8) {
      throw new GraphQLError('Password must be at least 8 characters', {
        extensions: { code: 'BAD_USER_INPUT' }
      });
    }

    // Hash and update
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    users.set(user.id, user);

    return true;
  },

  /**
   * Delete account
   */
  deleteAccount: async (_, __, context) => {
    if (!context.user) {
      throw new GraphQLError('Not authenticated', {
        extensions: { code: 'UNAUTHENTICATED' }
      });
    }

    const user = users.get(context.user.id);
    if (!user) {
      throw new GraphQLError('User not found', {
        extensions: { code: 'NOT_FOUND' }
      });
    }

    // Soft delete
    user.isActive = false;
    users.set(user.id, user);

    return true;
  }
};

module.exports = {
  Query,
  Mutation
};
