import type { User } from './model';

/** Internal account lookup for server services. The result carries no session or access grant. */
export interface IdentityReader {
  user(id: string): Promise<User | undefined>;
  findByEmail(email: string): Promise<User | undefined>;
}
