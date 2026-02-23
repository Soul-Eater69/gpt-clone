/**
 * services/userService.ts
 *
 * All database operations related to users.
 * Passwords are hashed with bcrypt (cost factor 12 by default).
 */

import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { db } from "../config/database";
import type { UserRow } from "../types";
import { createError } from "../middleware/errorHandler";

const BCRYPT_ROUNDS = 12;

// Prepared statements are compiled once and reused — faster and prevents SQL injection.
const stmtFindByEmail = db.prepare<[string]>(
  "SELECT * FROM users WHERE email = ?"
);
const stmtFindByUsername = db.prepare<[string]>(
  "SELECT * FROM users WHERE username = ?"
);
const stmtFindById = db.prepare<[string]>(
  "SELECT * FROM users WHERE id = ?"
);
const stmtInsert = db.prepare<[string, string, string, string]>(`
  INSERT INTO users (id, username, email, password_hash)
  VALUES (?, ?, ?, ?)
`);

export const userService = {
  async register(username: string, email: string, password: string): Promise<UserRow> {
    // Validate uniqueness
    if (stmtFindByEmail.get(email)) {
      throw createError("An account with this email already exists.", 409, "EMAIL_TAKEN");
    }
    if (stmtFindByUsername.get(username)) {
      throw createError("Username is already taken.", 409, "USERNAME_TAKEN");
    }

    const id = uuidv4();
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    stmtInsert.run(id, username, email, hash);

    return stmtFindById.get(id) as UserRow;
  },

  async login(email: string, password: string): Promise<UserRow> {
    const user = stmtFindByEmail.get(email) as UserRow | undefined;

    // Use a constant-time comparison so timing attacks don't reveal whether
    // the email exists.  We always call bcrypt.compare even if no user found.
    const hash = user?.password_hash ?? "$2b$12$invalidhashplaceholder000000000000000000000000";
    const valid = await bcrypt.compare(password, hash);

    if (!user || !valid) {
      throw createError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
    }

    return user;
  },

  findById(id: string): UserRow | undefined {
    return stmtFindById.get(id) as UserRow | undefined;
  },
};
