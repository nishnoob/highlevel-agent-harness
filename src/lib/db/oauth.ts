import { and, desc, eq } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { oauthTokens } from "@/lib/db/schema";

export type OAuthTokenKind = "Location" | "Company";

export type StoredOAuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
};

export async function getOAuthTokens(kind: OAuthTokenKind, entityId: string): Promise<StoredOAuthTokens | null> {
  const [row] = await getDb()
    .select({
      accessToken: oauthTokens.accessToken,
      refreshToken: oauthTokens.refreshToken,
      expiresAt: oauthTokens.expiresAt,
    })
    .from(oauthTokens)
    .where(and(eq(oauthTokens.kind, kind), eq(oauthTokens.entityId, entityId)))
    .limit(1);
  return row ?? null;
}

export async function upsertOAuthTokens(
  kind: OAuthTokenKind,
  entityId: string,
  tokens: StoredOAuthTokens,
): Promise<void> {
  await getDb()
    .insert(oauthTokens)
    .values({
      kind,
      entityId,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [oauthTokens.kind, oauthTokens.entityId],
      set: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: tokens.expiresAt,
        updatedAt: new Date(),
      },
    });
}

export async function deleteOAuthTokensByKind(kind: OAuthTokenKind): Promise<void> {
  await getDb().delete(oauthTokens).where(eq(oauthTokens.kind, kind));
}

export async function getFirstCompanyTokens(): Promise<{ companyId: string; tokens: StoredOAuthTokens } | null> {
  const [row] = await getDb()
    .select({
      companyId: oauthTokens.entityId,
      accessToken: oauthTokens.accessToken,
      refreshToken: oauthTokens.refreshToken,
      expiresAt: oauthTokens.expiresAt,
    })
    .from(oauthTokens)
    .where(eq(oauthTokens.kind, "Company"))
    .orderBy(desc(oauthTokens.updatedAt))
    .limit(1);
  if (!row) return null;
  return {
    companyId: row.companyId,
    tokens: { accessToken: row.accessToken, refreshToken: row.refreshToken, expiresAt: row.expiresAt },
  };
}
